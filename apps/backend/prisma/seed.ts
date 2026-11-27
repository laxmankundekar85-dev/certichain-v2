import { PrismaClient, UserRole, ApprovalStatus } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

/**
 * Database Seed Script
 *
 * Creates initial data for development:
 * 1. Super Admin user
 * 2. Demo institution + admin user
 * 3. Demo student
 *
 * Run with: npm run db:seed
 * Safe to run multiple times (uses upsert where possible).
 */
async function main() {
  console.log('🌱 Starting database seed...');

  // ── 1. Super Admin ──────────────────────────────────────────────
  const superAdminPassword = await argon2.hash('SuperAdmin@123');
  const superAdmin = await prisma.user.upsert({
    where: { email: 'superadmin@certichain.dev' },
    update: {},
    create: {
      name: 'CertiChain Super Admin',
      email: 'superadmin@certichain.dev',
      passwordHash: superAdminPassword,
      role: UserRole.SUPER_ADMIN,
      isActive: true,
    },
  });
  console.log(`✅ Super Admin created: ${superAdmin.email}`);

  // ── 2. Demo Institution ─────────────────────────────────────────
  let demoInstitution = await prisma.institution.findUnique({
    where: { registrationNo: 'DEMO-INST-2024' },
  });

  if (!demoInstitution) {
    demoInstitution = await prisma.institution.create({
      data: {
        name: 'Demo Engineering College',
        registrationNo: 'DEMO-INST-2024',
        officialEmail: 'admin@demo-college.edu',
        address: '123 College Road, Tech City, TC 400001',
        phone: '+91-9876543210',
        website: 'https://demo-college.edu',
        // Hardhat account #0 public key — safe for development
        walletAddress: '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266',
        approvalStatus: ApprovalStatus.APPROVED,
        approvedAt: new Date(),
        approvedById: superAdmin.id,
      },
    });
    console.log(`✅ Demo Institution created: ${demoInstitution.name}`);
  }

  // ── 3. Institution Admin ────────────────────────────────────────
  const adminPassword = await argon2.hash('InstAdmin@123');
  const institutionAdmin = await prisma.user.upsert({
    where: { email: 'admin@demo-college.edu' },
    update: {},
    create: {
      name: 'Demo College Admin',
      email: 'admin@demo-college.edu',
      passwordHash: adminPassword,
      role: UserRole.INSTITUTION_ADMIN,
      isActive: true,
    },
  });

  // Map admin to institution
  await prisma.institutionAdminMapping.upsert({
    where: { userId: institutionAdmin.id },
    update: {},
    create: {
      userId: institutionAdmin.id,
      institutionId: demoInstitution.id,
    },
  });
  console.log(`✅ Institution Admin created: ${institutionAdmin.email}`);

  // ── 4. Demo Student ─────────────────────────────────────────────
  const studentPassword = await argon2.hash('Student@123');
  const studentUser = await prisma.user.upsert({
    where: { email: 'student@demo-college.edu' },
    update: {},
    create: {
      name: 'John Doe',
      email: 'student@demo-college.edu',
      passwordHash: studentPassword,
      role: UserRole.STUDENT,
      isActive: true,
    },
  });

  await prisma.student.upsert({
    where: { userId: studentUser.id },
    update: {},
    create: {
      userId: studentUser.id,
      institutionId: demoInstitution.id,
      studentNumber: 'DEMO-2024-001',
      department: 'Computer Science Engineering',
      course: 'Bachelor of Engineering',
      yearOfPassing: 2024,
    },
  });
  console.log(`✅ Demo Student created: ${studentUser.email}`);

  // ── 5. Seed audit log ───────────────────────────────────────────
  await prisma.auditLog.create({
    data: {
      actorUserId: superAdmin.id,
      action: 'SYSTEM_INITIALIZED',
      entityType: 'System',
      metadata: { seedVersion: '1.0.0', timestamp: new Date().toISOString() },
    },
  });

  console.log('\n🎉 Seed completed successfully!');
  console.log('\n📋 Demo Credentials:');
  console.log('  Super Admin:        superadmin@certichain.dev / SuperAdmin@123');
  console.log('  Institution Admin:  admin@demo-college.edu   / InstAdmin@123');
  console.log('  Student:            student@demo-college.edu / Student@123');
}

main()
  .catch(e => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

