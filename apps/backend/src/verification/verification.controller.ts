import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { VerificationMethod } from '@prisma/client';
import { Request } from 'express';
import * as multer from 'multer';
import { Public } from '../common/decorators/public.decorator';
import { VerificationService } from './verification.service';

@ApiTags('verification')
@Controller('verify')
export class VerificationController {
  constructor(private readonly verificationService: VerificationService) {}

  @Public()
  @Post('file')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: multer.memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiOperation({ summary: 'Verify an uploaded certificate PDF against blockchain hash' })
  verifyFile(@UploadedFile() file: Express.Multer.File, @Req() req: Request) {
    return this.verificationService.verifyByFile(file, req.ip);
  }

  @Public()
  @Get(':certificateId')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiOperation({ summary: 'Verify a certificate by Certificate ID or QR scan' })
  @ApiQuery({ name: 'method', required: false, enum: VerificationMethod })
  verifyById(
    @Param('certificateId') certificateId: string,
    @Query('method') method: VerificationMethod = VerificationMethod.MANUAL_ID,
    @Req() req: Request,
  ) {
    return this.verificationService.verifyById(certificateId, method, req.ip);
  }

  @Public()
  @Get(':certificateId/history')
  @ApiOperation({ summary: 'Get public verification history for a certificate' })
  getHistory(@Param('certificateId') certificateId: string) {
    return this.verificationService.getHistory(certificateId);
  }
}

