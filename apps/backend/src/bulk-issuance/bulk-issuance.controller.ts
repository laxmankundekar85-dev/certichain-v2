import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { Response } from 'express';
import { AuthUser } from '@certichain/shared-types';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { BatchIssuanceService } from './batch-issuance.service';
import {
  ConfirmBatchDto,
  CreateBatchDto,
  ListBatchesQueryDto,
  UpdateBatchItemDto,
  ValidateBatchDto,
} from './dto/bulk-issuance.dto';

@ApiTags('v3-batches')
@ApiBearerAuth('access-token')
@Controller('v3/batches')
export class BulkIssuanceController {
  constructor(private readonly service: BatchIssuanceService) {}

  @Get('stats')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.AUTHORIZED_ISSUER)
  @ApiOperation({ summary: 'Get aggregated bulk issuance dashboard statistics' })
  stats(@CurrentUser() user: AuthUser) {
    return this.service.getStats(user);
  }

  @Get()
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.AUTHORIZED_ISSUER)
  @ApiOperation({ summary: 'List bulk credential issuance batches with filtering and pagination' })
  list(@Query() query: ListBatchesQueryDto, @CurrentUser() user: AuthUser) {
    return this.service.listBatches(query, user);
  }

  @Post()
  @Roles(UserRole.INSTITUTION_ADMIN, UserRole.AUTHORIZED_ISSUER)
  @ApiOperation({ summary: 'Create a new bulk credential issuance batch' })
  create(@Body() dto: CreateBatchDto, @CurrentUser() user: AuthUser) {
    return this.service.createBatch(dto, user);
  }

  @Post(':id/upload')
  @Roles(UserRole.INSTITUTION_ADMIN, UserRole.AUTHORIZED_ISSUER)
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload CSV or XLSX spreadsheet for a batch' })
  upload(
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.uploadFile(id, file, user);
  }

  @Post(':id/validate')
  @Roles(UserRole.INSTITUTION_ADMIN, UserRole.AUTHORIZED_ISSUER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Map columns and validate every row independently' })
  validate(
    @Param('id') id: string,
    @Body() dto: ValidateBatchDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.validateBatch(id, dto.columnMapping, user);
  }

  @Get(':id/preview')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.AUTHORIZED_ISSUER)
  @ApiOperation({ summary: 'Preview batch rows and validation errors' })
  preview(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.getPreview(id, user);
  }

  @Patch(':id/items/:itemId')
  @Roles(UserRole.INSTITUTION_ADMIN, UserRole.AUTHORIZED_ISSUER)
  @ApiOperation({ summary: 'Correct an invalid row inline before confirming batch' })
  updateItem(
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() dto: UpdateBatchItemDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.updateBatchItem(id, itemId, dto, user);
  }

  @Post(':id/confirm')
  @Roles(UserRole.INSTITUTION_ADMIN, UserRole.AUTHORIZED_ISSUER)
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Confirm and start background processing of validated records' })
  confirm(
    @Param('id') id: string,
    @Body() dto: ConfirmBatchDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.confirmBatch(id, dto.confirmed, user);
  }

  @Get(':id')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.AUTHORIZED_ISSUER)
  @ApiOperation({ summary: 'Get full batch details, items, and processing attempts' })
  detail(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.getBatchDetail(id, user);
  }

  @Get(':id/progress')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.AUTHORIZED_ISSUER)
  @ApiOperation({ summary: 'Poll live batch processing progress' })
  progress(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.getBatchProgress(id, user);
  }

  @Get(':id/report')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.AUTHORIZED_ISSUER)
  @ApiOperation({ summary: 'Download CSV or XLSX batch result report' })
  async report(
    @Param('id') id: string,
    @Query('format') format: 'csv' | 'xlsx' = 'csv',
    @CurrentUser() user: AuthUser,
    @Res() res: Response,
  ) {
    const out = await this.service.generateReport(id, format === 'xlsx' ? 'xlsx' : 'csv', user);
    res.set({
      'Content-Type': out.mimeType,
      'Content-Disposition': `attachment; filename="${out.fileName}"`,
      'Content-Length': out.buffer.length,
    });
    res.end(out.buffer);
  }

  @Post(':id/retry')
  @Roles(UserRole.INSTITUTION_ADMIN, UserRole.AUTHORIZED_ISSUER)
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Safely retry failed items using idempotency and on-chain checks' })
  retry(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.retryFailedItems(id, user);
  }

  @Post(':id/cancel')
  @Roles(UserRole.INSTITUTION_ADMIN, UserRole.AUTHORIZED_ISSUER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Safely cancel pending items without altering confirmed on-chain records' })
  cancel(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.cancelBatch(id, user);
  }
}

