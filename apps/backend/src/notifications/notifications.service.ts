import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { PrismaService } from '../prisma/prisma.service';

export interface NotificationPayload {
  recipientEmail: string;
  subject: string;
  message: string;
  html?: string;
  metadata?: Record<string, unknown>;
}

export interface InAppNotificationInput {
  userId: string;
  title: string;
  message: string;
  category?: 'INFO' | 'SUCCESS' | 'WARNING' | 'ERROR';
  link?: string;
  dedupeKey?: string;
  email?: string;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private transporter: nodemailer.Transporter | null = null;
  private readonly fromAddress: string;

  constructor(
    private readonly config: ConfigService,
    @Optional() private readonly prisma?: PrismaService,
  ) {
    this.fromAddress = this.config.get<string>('SMTP_FROM', 'noreply@certichain.edu');
    const smtpHost = this.config.get<string>('SMTP_HOST');
    if (smtpHost) {
      const port = this.config.get<number>('SMTP_PORT', 587);
      const user = this.config.get<string>('SMTP_USER');
      const pass =
        this.config.get<string>('SMTP_PASSWORD') || this.config.get<string>('SMTP_PASS');
      this.transporter = nodemailer.createTransport({
        host: smtpHost,
        port,
        secure: port === 465,
        auth: user && pass ? { user, pass } : undefined,
      });
      this.logger.log(`SMTP email provider configured (${smtpHost}:${port})`);
    } else {
      this.logger.log('SMTP_HOST not set — using structured notification log fallback');
    }
  }

  isSmtpConfigured(): boolean {
    return this.transporter !== null;
  }

  async send(payload: NotificationPayload): Promise<{ delivered: boolean; provider: 'smtp' | 'log' }> {
    if (this.transporter) {
      try {
        await this.transporter.sendMail({
          from: this.fromAddress,
          to: payload.recipientEmail,
          subject: payload.subject,
          text: payload.message,
          html: payload.html,
        });
        return { delivered: true, provider: 'smtp' };
      } catch (err) {
        this.logger.error(
          `SMTP delivery failed for ${payload.recipientEmail}: ${(err as Error).message}`,
        );
      }
    }

    this.logger.log(
      `[Notification] To=${payload.recipientEmail} | Subject="${payload.subject}" | ${payload.message}`,
    );
    return { delivered: true, provider: 'log' };
  }

  /**
   * Persist an in-app notification with optional deduplication and optional email delivery.
   */
  async notifyUser(input: InAppNotificationInput) {
    if (!this.prisma) return null;

    if (input.dedupeKey) {
      const existing = await this.prisma.notification.findFirst({
        where: { userId: input.userId, dedupeKey: input.dedupeKey },
      });
      if (existing) {
        return existing;
      }
    }

    const created = await this.prisma.notification.create({
      data: {
        userId: input.userId,
        title: input.title,
        message: input.message,
        category: input.category ?? 'INFO',
        link: input.link,
        dedupeKey: input.dedupeKey,
      },
    });

    if (input.email) {
      await this.send({
        recipientEmail: input.email,
        subject: input.title,
        message: input.message,
      }).catch(() => undefined);
    }

    return created;
  }

  async notifyRole(
    role: 'SUPER_ADMIN' | 'INSTITUTION_ADMIN',
    input: Omit<InAppNotificationInput, 'userId' | 'email'>,
    institutionId?: string,
  ) {
    if (!this.prisma) return;

    const users =
      role === 'SUPER_ADMIN'
        ? await this.prisma.user.findMany({
            where: { role: 'SUPER_ADMIN', isActive: true },
            select: { id: true, email: true },
          })
        : institutionId
          ? await this.prisma.user.findMany({
              where: {
                role: 'INSTITUTION_ADMIN',
                isActive: true,
                adminMapping: { institutionId },
              },
              select: { id: true, email: true },
            })
          : [];

    await Promise.all(
      users.map(u =>
        this.notifyUser({
          ...input,
          userId: u.id,
          dedupeKey: input.dedupeKey ? `${input.dedupeKey}:${u.id}` : undefined,
        }),
      ),
    );
  }

  async listForUser(userId: string, unreadOnly = false) {
    if (!this.prisma) return { items: [], unreadCount: 0 };
    const [items, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where: { userId, ...(unreadOnly ? { readAt: null } : {}) },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
      this.prisma.notification.count({
        where: { userId, readAt: null },
      }),
    ]);
    return { items, unreadCount };
  }

  async markRead(userId: string, id: string) {
    if (!this.prisma) return null;
    await this.prisma.notification.updateMany({
      where: { id, userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { read: true };
  }

  async markAllRead(userId: string) {
    if (!this.prisma) return { updated: 0 };
    const res = await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { updated: res.count };
  }
}
