import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import helmet from 'helmet';
import * as cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { requestIdMiddleware } from './common/middleware/request-id.middleware';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    logger: ['log', 'error', 'warn', 'debug'],
  });

  const configService = app.get(ConfigService);
  const port = configService.get<number>('PORT', 3000);
  const frontendUrl = configService.get<string>('FRONTEND_URL', 'http://localhost:5173');

  // ── Security & Correlation Middleware ───────────────────────────
  app.use(requestIdMiddleware);
  app.use(helmet());
  app.use(cookieParser());

  // ── CORS ────────────────────────────────────────────────────────
  const extraCorsOrigins = (configService.get<string>('CORS_ORIGIN') || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
  app.enableCors({
    origin: Array.from(
      new Set([
        frontendUrl,
        ...extraCorsOrigins,
        'https://certichain-v2.vercel.app',
        'https://frontend-lyart-beta-25.vercel.app',
        'http://localhost:5173',
      ]),
    ),
    credentials: true, // Required for cookies (refresh token)
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });

  // ── API Prefix ──────────────────────────────────────────────────
  const apiPrefix = configService.get<string>('API_PREFIX', 'api');
  app.setGlobalPrefix(apiPrefix);

  // ── Global Validation Pipe ───────────────────────────────────────
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,         // Strip unknown properties
      forbidNonWhitelisted: true, // Throw on unknown properties
      transform: true,         // Auto-transform payloads to DTO classes
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  // ── Global Exception Filter ──────────────────────────────────────
  app.useGlobalFilters(new GlobalExceptionFilter());

  // ── Global Interceptors ──────────────────────────────────────────
  app.useGlobalInterceptors(
    new LoggingInterceptor(),
    new TransformInterceptor(),
  );

  // ── Swagger / OpenAPI ────────────────────────────────────────────
  if (configService.get<string>('NODE_ENV') !== 'production') {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('CertiChain V2 API')
      .setDescription(
        'REST API for Blockchain-Based Academic Certificate Verification and Management System',
      )
      .setVersion('2.0.0')
      .addBearerAuth(
        { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        'access-token',
      )
      .addTag('auth', 'Authentication endpoints')
      .addTag('institutions', 'Institution management')
      .addTag('students', 'Student management')
      .addTag('certificates', 'Certificate issuance and management')
      .addTag('verification', 'Certificate verification')
      .addTag('analytics', 'Platform analytics')
      .addTag('audit', 'Audit logs')
      .addTag('health', 'Health check')
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup(`${apiPrefix}/docs`, app, document, {
      swaggerOptions: {
        persistAuthorization: true,
        tagsSorter: 'alpha',
        operationsSorter: 'alpha',
      },
    });
  }

  await app.listen(port);

  console.log(`
╔═══════════════════════════════════════════════════════════╗
║           CertiChain V2 Backend Started                   ║
╠═══════════════════════════════════════════════════════════╣
║  API:        http://localhost:${port}/${apiPrefix}                 ║
║  Swagger:    http://localhost:${port}/${apiPrefix}/docs            ║
║  Health:     http://localhost:${port}/${apiPrefix}/health          ║
║  Environment: ${configService.get('NODE_ENV')}                         ║
╚═══════════════════════════════════════════════════════════╝
  `);
}

bootstrap();

