import { Injectable, Logger } from '@nestjs/common';

export interface NotificationPayload {
  recipientEmail: string;
  subject: string;
  message: string;
  metadata?: Record<string, unknown>;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  async send(payload: NotificationPayload): Promise<void> {
    // Structured notification log (plug in SMTP / Nodemailer / SES for production)
    this.logger.log(
      `[Notification] To=${payload.recipientEmail} | Subject="${payload.subject}" | ${payload.message}`,
    );
  }
}

