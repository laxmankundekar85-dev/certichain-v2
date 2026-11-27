import { NotificationsService } from './notifications.service';

describe('NotificationsService', () => {
  it('falls back to structured logging when SMTP_HOST is not configured', async () => {
    const config: any = {
      get: jest.fn((key: string, defaultVal?: unknown) => {
        if (key === 'SMTP_HOST') return undefined;
        return defaultVal;
      }),
    };
    const service = new NotificationsService(config);
    expect(service.isSmtpConfigured()).toBe(false);

    const res = await service.send({
      recipientEmail: 'user@example.edu',
      subject: 'Test Subject',
      message: 'Hello',
    });
    expect(res).toEqual({ delivered: true, provider: 'log' });
  });
});

