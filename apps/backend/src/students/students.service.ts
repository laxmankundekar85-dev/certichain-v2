import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import * as argon2 from 'argon2';
import { AuthUser } from '@certichain/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateStudentDto } from './dto/create-student.dto';
import { UpdateStudentDto } from './dto/update-student.dto';

@Injectable()
export class StudentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  private requireInstitutionId(user: AuthUser): string {
    if (!user.institutionId) {
      throw new ForbiddenException('Your account is not linked to an institution');
    }
    return user.institutionId;
  }

  async create(dto: CreateStudentDto, admin: AuthUser) {
    const institutionId = this.requireInstitutionId(admin);

    const [existingEmail, existingNumber] = await Promise.all([
      this.prisma.user.findUnique({ where: { email: dto.email.toLowerCase() } }),
      this.prisma.student.findUnique({ where: { studentNumber: dto.studentNumber } }),
    ]);

    if (existingEmail) {
      throw new ConflictException('A user with this email already exists');
    }
    if (existingNumber) {
      throw new ConflictException('A student with this student number already exists');
    }

    const passwordHash = await argon2.hash(dto.password);

    const student = await this.prisma.$transaction(async tx => {
      const user = await tx.user.create({
        data: {
          name: dto.name,
          email: dto.email.toLowerCase(),
          passwordHash,
          role: UserRole.STUDENT,
          isActive: true,
        },
      });

      return tx.student.create({
        data: {
          userId: user.id,
          institutionId,
          studentNumber: dto.studentNumber,
          department: dto.department,
          course: dto.course,
          yearOfPassing: dto.yearOfPassing,
        },
        include: {
          user: { select: { id: true, name: true, email: true, isActive: true } },
        },
      });
    });

    await this.auditService.log({
      actorUserId: admin.id,
      action: 'STUDENT_REGISTERED',
      entityType: 'Student',
      entityId: student.id,
      metadata: { studentNumber: student.studentNumber, institutionId },
    });

    return student;
  }

  async findAll(admin: AuthUser, search?: string) {
    const institutionId = this.requireInstitutionId(admin);

    return this.prisma.student.findMany({
      where: {
        institutionId,
        ...(search
          ? {
              OR: [
                { studentNumber: { contains: search, mode: 'insensitive' } },
                { department: { contains: search, mode: 'insensitive' } },
                { user: { name: { contains: search, mode: 'insensitive' } } },
                { user: { email: { contains: search, mode: 'insensitive' } } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, name: true, email: true, isActive: true } },
        _count: { select: { certificates: true } },
      },
    });
  }

  async findOne(id: string, requester: AuthUser) {
    const student = await this.prisma.student.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, name: true, email: true, isActive: true } },
        institution: { select: { id: true, name: true, officialEmail: true } },
        certificates: { orderBy: { createdAt: 'desc' } },
      },
    });

    if (!student) throw new NotFoundException('Student not found');

    if (requester.role === UserRole.INSTITUTION_ADMIN) {
      if (student.institutionId !== requester.institutionId) {
        throw new ForbiddenException('Access denied to another institution student');
      }
    } else if (requester.role === UserRole.STUDENT) {
      if (student.userId !== requester.id) {
        throw new ForbiddenException('You can only view your own profile');
      }
    }

    return student;
  }

  async update(id: string, dto: UpdateStudentDto, admin: AuthUser) {
    const institutionId = this.requireInstitutionId(admin);
    const existing = await this.prisma.student.findUnique({ where: { id } });

    if (!existing) throw new NotFoundException('Student not found');
    if (existing.institutionId !== institutionId) {
      throw new ForbiddenException('Cannot modify another institution student');
    }

    const updated = await this.prisma.$transaction(async tx => {
      if (dto.name) {
        await tx.user.update({
          where: { id: existing.userId },
          data: { name: dto.name },
        });
      }

      return tx.student.update({
        where: { id },
        data: {
          department: dto.department,
          course: dto.course,
          yearOfPassing: dto.yearOfPassing,
        },
        include: {
          user: { select: { id: true, name: true, email: true, isActive: true } },
        },
      });
    });

    await this.auditService.log({
      actorUserId: admin.id,
      action: 'STUDENT_UPDATED',
      entityType: 'Student',
      entityId: id,
    });

    return updated;
  }

  async remove(id: string, admin: AuthUser) {
    const institutionId = this.requireInstitutionId(admin);
    const existing = await this.prisma.student.findUnique({
      where: { id },
      include: { _count: { select: { certificates: true } } },
    });

    if (!existing) throw new NotFoundException('Student not found');
    if (existing.institutionId !== institutionId) {
      throw new ForbiddenException('Cannot delete another institution student');
    }
    if (existing._count.certificates > 0) {
      throw new BadRequestException(
        'Cannot delete a student who already has issued certificates',
      );
    }

    await this.prisma.user.delete({ where: { id: existing.userId } });

    await this.auditService.log({
      actorUserId: admin.id,
      action: 'STUDENT_DELETED',
      entityType: 'Student',
      entityId: id,
    });

    return { message: 'Student deleted successfully' };
  }
}

