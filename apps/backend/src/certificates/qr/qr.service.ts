import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as QRCode from 'qrcode';

@Injectable()
export class QrService {
  constructor(private readonly config: ConfigService) {}

  getVerificationUrl(certificateId: string): string {
    const frontendUrl = this.config.get<string>('FRONTEND_URL', 'http://localhost:5173');
    return `${frontendUrl.replace(/\/$/, '')}/verify/${certificateId}`;
  }

  async generateQrBuffer(certificateId: string): Promise<Buffer> {
    const url = this.getVerificationUrl(certificateId);
    return QRCode.toBuffer(url, {
      type: 'png',
      width: 300,
      margin: 2,
      color: {
        dark: '#1e1b4b',
        light: '#ffffff',
      },
    });
  }
}

