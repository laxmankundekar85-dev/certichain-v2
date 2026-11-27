import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

export interface NotificationPayload {
  recipientEmail: string;
  subject: string;
  message: string;
  html?: string;
  metadata?: Record<string, unknown>;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private transporter: nodemailer.Transporter | null = null;
  private readonly fromAddress: string;

  constructor(private readonly config: ConfigService) {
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
}
