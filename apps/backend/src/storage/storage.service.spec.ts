import { ConfigService } from '@nestjs/config';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import { StorageService } from './storage.service';

describe('StorageService', () => {
  let tempDir: string;
  let service: StorageService;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'certichain-storage-'));
    const configMock = {
      get: jest.fn((key: string, def?: unknown) => {
        if (key === 'STORAGE_PROVIDER') return 'local';
        if (key === 'STORAGE_LOCAL_PATH') return tempDir;
        return def;
      }),
    } as unknown as ConfigService;

    service = new StorageService(configMock);
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('should save, read, and delete a file in local storage', async () => {
    const key = 'pdfs/CERT-TEST-1.pdf';
    const content = Buffer.from('%PDF-1.4 test');
    await service.saveFile(key, content, 'application/pdf');

    const loaded = await service.getFile(key);
    expect(loaded.equals(content)).toBe(true);

    await service.deleteFile(key);
    await expect(service.getFile(key)).rejects.toThrow();
  });

  it('should fall back to local storage if S3 credentials are incomplete', () => {
    const configMock = {
      get: jest.fn((key: string, def?: unknown) => {
        if (key === 'STORAGE_PROVIDER') return 's3';
        if (key === 'STORAGE_LOCAL_PATH') return tempDir;
        return def;
      }),
    } as unknown as ConfigService;

    const s3Fallback = new StorageService(configMock);
    expect(s3Fallback.getActiveProvider()).toBe('local');
  });

  it('should throw instead of falling back to local in production when S3 credentials are incomplete', () => {
    const configMock = {
      get: jest.fn((key: string, def?: unknown) => {
        if (key === 'STORAGE_PROVIDER') return 's3';
        if (key === 'NODE_ENV') return 'production';
        if (key === 'STORAGE_LOCAL_PATH') return tempDir;
        return def;
      }),
    } as unknown as ConfigService;

    expect(() => new StorageService(configMock)).toThrow('STORAGE_PROVIDER=s3 requires');
  });
});

