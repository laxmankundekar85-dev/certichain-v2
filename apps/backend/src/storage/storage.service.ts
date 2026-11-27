import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs/promises';
import * as path from 'path';

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly basePath: string;

  constructor(private readonly config: ConfigService) {
    const configured = this.config.get<string>('STORAGE_LOCAL_PATH', './uploads');
    this.basePath = path.resolve(process.cwd(), configured);
  }

  private resolveSafePath(storageKey: string): string {
    const normalized = path.normalize(storageKey).replace(/^(\.\.(\/|\\|$))+/, '');
    const fullPath = path.resolve(this.basePath, normalized);
    if (!fullPath.startsWith(this.basePath)) {
      throw new Error('Invalid storage key path');
    }
    return fullPath;
  }

  async saveFile(storageKey: string, data: Buffer): Promise<string> {
    const targetPath = this.resolveSafePath(storageKey);
    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.writeFile(targetPath, data);
    this.logger.debug(`Saved file to ${storageKey}`);
    return storageKey;
  }

  async getFile(storageKey: string): Promise<Buffer> {
    const targetPath = this.resolveSafePath(storageKey);
    try {
      return await fs.readFile(targetPath);
    } catch {
      throw new NotFoundException('Stored certificate file not found');
    }
  }

  async deleteFile(storageKey: string): Promise<void> {
    const targetPath = this.resolveSafePath(storageKey);
    await fs.rm(targetPath, { force: true });
  }
}

