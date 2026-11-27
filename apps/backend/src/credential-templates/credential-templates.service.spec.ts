import { ForbiddenException } from '@nestjs/common';
import { TemplateLayout, TemplateStatus, UserRole } from '@prisma/client';
import { CredentialTemplatesService } from './credential-templates.service';

describe('CredentialTemplatesService', () => {
  const instAdmin = {
    id: 'user-admin-1',
    email: 'admin@inst1.edu',
    name: 'Admin 1',
    role: UserRole.INSTITUTION_ADMIN,
    institutionId: 'inst-1',
  };

  const otherAdmin = {
    id: 'user-admin-2',
    email: 'admin@inst2.edu',
    name: 'Admin 2',
    role: UserRole.INSTITUTION_ADMIN,
    institutionId: 'inst-2',
  };

  const makeService = () => {
    const prisma: any = {
      credentialTypeDefinition: { findUnique: jest.fn() },
      credentialTemplate: {
        findUnique: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
        create: jest.fn(),
      },
      credentialTemplateVersion: {
        create: jest.fn(),
        update: jest.fn(),
      },
      certificate: { count: jest.fn() },
      $transaction: jest.fn(async (cb: any) => cb(prisma)),
    };
    const storage: any = { saveFile: jest.fn(), getFile: jest.fn() };
    const audit: any = { log: jest.fn() };
    const pdfService: any = { generateTemplatedPdf: jest.fn() };
    const qrService: any = { generateQrDataUrl: jest.fn() };

    const service = new CredentialTemplatesService(prisma, storage, audit, pdfService, qrService);
    return { service, prisma, audit };
  };

  it('forks a new template version when updating a published template', async () => {
    const { service, prisma } = makeService();
    prisma.credentialTemplate.findUnique.mockResolvedValue({
      id: 'tpl-1',
      name: 'B.Tech Degree',
      description: 'Official degree',
      institutionId: 'inst-1',
      schemaId: null,
      currentVersion: 1,
      publishedVersion: 1,
      status: TemplateStatus.PUBLISHED,
      versions: [
        {
          id: 'tpl-v1',
          version: 1,
          layout: TemplateLayout.LANDSCAPE,
          primaryColor: '#0F172A',
          accentColor: '#2563EB',
          logoKey: null,
          signatureKey: null,
          footerText: null,
          dynamicFields: [],
          isPublished: true,
        },
      ],
    });
    prisma.certificate.count.mockResolvedValue(0);
    prisma.credentialTemplate.update.mockResolvedValue({
      id: 'tpl-1',
      currentVersion: 2,
      status: TemplateStatus.DRAFT,
      versions: [{ id: 'tpl-v2', version: 2, isPublished: false }],
    });

    const result = await service.update('tpl-1', { name: 'B.Tech Degree v2' }, instAdmin as any);

    expect(prisma.credentialTemplateVersion.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          templateId: 'tpl-1',
          version: 2,
          isPublished: false,
        }),
      }),
    );
    expect(result.currentVersion).toBe(2);
  });

  it('archives a template instead of deleting when certificates were issued with it', async () => {
    const { service, prisma } = makeService();
    prisma.credentialTemplate.findUnique.mockResolvedValue({
      id: 'tpl-1',
      institutionId: 'inst-1',
      publishedVersion: 1,
      versions: [{ id: 'tpl-v1', version: 1 }],
    });
    prisma.certificate.count.mockResolvedValue(3);
    prisma.credentialTemplate.update.mockResolvedValue({
      id: 'tpl-1',
      status: TemplateStatus.ARCHIVED,
    });

    const res = await service.removeOrArchive('tpl-1', instAdmin as any);

    expect(res.action).toBe('ARCHIVED');
    expect(prisma.credentialTemplate.delete).not.toHaveBeenCalled();
  });

  it('enforces institution isolation on template reads', async () => {
    const { service, prisma } = makeService();
    prisma.credentialTemplate.findUnique.mockResolvedValue({
      id: 'tpl-1',
      institutionId: 'inst-1',
      versions: [],
    });

    await expect(service.findOne('tpl-1', otherAdmin as any)).rejects.toThrow(ForbiddenException);
  });
});

