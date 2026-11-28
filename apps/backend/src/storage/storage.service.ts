import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import * as fs from 'fs/promises';
import * as path from 'path';

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly provider: 'local' | 's3';
  private readonly basePath: string;
  private readonly s3Bucket?: string;
  private readonly s3Client?: S3Client;

  constructor(private readonly config: ConfigService) {
    this.provider = this.config.get<'local' | 's3'>('STORAGE_PROVIDER', 'local');
    const configured = this.config.get<string>('STORAGE_LOCAL_PATH', './uploads');
    this.basePath = path.resolve(process.cwd(), configured);

    if (this.provider === 's3') {
      const region = this.config.get<string>('S3_REGION', 'ap-south-1');
      const endpoint = this.config.get<string>('S3_ENDPOINT');
      const accessKeyId = this.config.get<string>('S3_ACCESS_KEY_ID');
      const secretAccessKey = this.config.get<string>('S3_SECRET_ACCESS_KEY');
      this.s3Bucket = this.config.get<string>('S3_BUCKET');

      if (!this.s3Bucket || !accessKeyId || !secretAccessKey) {
        if (this.config.get<string>('NODE_ENV') === 'production') {
          throw new Error(
            'STORAGE_PROVIDER=s3 requires S3_BUCKET, S3_ACCESS_KEY_ID, and S3_SECRET_ACCESS_KEY in production',
          );
        }
        this.logger.warn(
          'STORAGE_PROVIDER=s3 set without full S3 credentials/bucket; falling back to local storage.',
        );
        this.provider = 'local';
      } else {
        this.s3Client = new S3Client({
          region,
          ...(endpoint ? { endpoint, forcePathStyle: true } : {}),
          credentials: { accessKeyId, secretAccessKey },
        });
      }
    }
  }

  getActiveProvider(): 'local' | 's3' {
    return this.provider;
  }

  private resolveSafePath(storageKey: string): string {
    const normalized = path.normalize(storageKey).replace(/^(\.\.(\/|\\|$))+/, '');
    const fullPath = path.resolve(this.basePath, normalized);
    if (!fullPath.startsWith(this.basePath)) {
      throw new Error('Invalid storage key path');
    }
    return fullPath;
  }

  async saveFile(storageKey: string, data: Buffer, contentType = 'application/octet-stream'): Promise<string> {
    if (this.provider === 's3' && this.s3Client && this.s3Bucket) {
      await this.s3Client.send(
        new PutObjectCommand({
          Bucket: this.s3Bucket,
          Key: storageKey,
          Body: data,
          ContentType: contentType,
          ServerSideEncryption: 'AES256',
        }),
      );
      this.logger.debug(`Saved file to S3: ${storageKey}`);
      return storageKey;
    }

    const targetPath = this.resolveSafePath(storageKey);
    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.writeFile(targetPath, data);
    this.logger.debug(`Saved file locally: ${storageKey}`);
    return storageKey;
  }

  async getFile(storageKey: string): Promise<Buffer> {
    if (this.provider === 's3' && this.s3Client && this.s3Bucket) {
      try {
        const res = await this.s3Client.send(
          new GetObjectCommand({ Bucket: this.s3Bucket, Key: storageKey }),
        );
        if (!res.Body) throw new NotFoundException('Stored file body is empty');
        const bytes = await res.Body.transformToByteArray();
        return Buffer.from(bytes);
      } catch {
        throw new NotFoundException('Stored certificate file not found in object storage');
      }
    }

    const targetPath = this.resolveSafePath(storageKey);
    try {
      return await fs.readFile(targetPath);
    } catch {
      throw new NotFoundException('Stored certificate file not found');
    }
  }

  async getSignedDownloadUrl(storageKey: string, expiresInSeconds = 300): Promise<string | null> {
    if (this.provider === 's3' && this.s3Client && this.s3Bucket) {
      const command = new GetObjectCommand({ Bucket: this.s3Bucket, Key: storageKey });
      return getSignedUrl(this.s3Client, command, { expiresIn: expiresInSeconds });
    }
    return null;
  }

  async deleteFile(storageKey: string): Promise<void> {
    if (this.provider === 's3' && this.s3Client && this.s3Bucket) {
      await this.s3Client.send(
        new DeleteObjectCommand({ Bucket: this.s3Bucket, Key: storageKey }),
      );
      return;
    }

    const targetPath = this.resolveSafePath(storageKey);
    await fs.rm(targetPath, { force: true });
  }
}
