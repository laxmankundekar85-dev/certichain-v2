import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { AuthUser } from '@certichain/shared-types';
import { Roles } from '../common/decorators/roles.decorator';
import { Public } from '../common/decorators/public.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { BlockchainV3Service } from './blockchain-v3.service';
import { BlockchainIndexerService } from './blockchain-indexer.service';
import { BlockchainCompatibilityService } from './blockchain-compatibility.service';
import {
  AnchorBatchV3Dto,
  AuthorizeIssuerV3Dto,
  LifecycleReasonV3Dto,
  VerifyMerkleProofDto,
} from './dto/blockchain-v3.dto';

@ApiTags('v3-blockchain')
@ApiBearerAuth('access-token')
@Controller('v3/blockchain')
export class BlockchainV3Controller {
  constructor(
    private readonly v3Service: BlockchainV3Service,
    private readonly indexer: BlockchainIndexerService,
    private readonly compat: BlockchainCompatibilityService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('network')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.AUTHORIZED_ISSUER)
  @ApiOperation({ summary: 'Get active blockchain network, chain ID, and RPC health' })
  network() {
    return this.v3Service.getNetworkStatus();
  }

  @Get('contracts')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.AUTHORIZED_ISSUER)
  @ApiOperation({ summary: 'Get V2 and V3 contract deployment summaries' })
  contracts() {
    return this.compat.getContractsOverview();
  }

  @Get('indexer/status')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Get blockchain event indexer cursors and recent indexed events' })
  async indexerStatus() {
    const [states, events] = await Promise.all([
      this.indexer.getStates(),
      this.indexer.getRecentEvents(40),
    ]);
    return { states, events };
  }

  @Post('indexer/sync')
  @Roles(UserRole.SUPER_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Trigger on-demand past-log event synchronization' })
  syncIndexer() {
    return this.indexer.syncV3Events();
  }

  @Get('institutions/:id')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN)
  @ApiOperation({ summary: 'Query on-chain V3 institution registry state' })
  getInstitution(@Param('id') id: string) {
    return this.v3Service.getInstitution(id);
  }

  @Post('institutions/:id/approve')
  @Roles(UserRole.SUPER_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Register and approve institution on CertiChainRegistryV3' })
  async approveInstitution(@Param('id') id: string) {
    const inst = await this.prisma.institution.findUnique({ where: { id } });
    return this.v3Service.approveInstitution(id, inst?.walletAddress);
  }

  @Post('institutions/:id/suspend')
  @Roles(UserRole.SUPER_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Suspend institution on CertiChainRegistryV3' })
  suspendInstitution(@Param('id') id: string) {
    return this.v3Service.suspendInstitution(id);
  }

  @Post('issuers/authorize')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Authorize an issuer wallet on CertiChainRegistryV3' })
  authorizeIssuer(@Body() dto: AuthorizeIssuerV3Dto, @CurrentUser() user: AuthUser) {
    const targetInstId =
      user.role === UserRole.INSTITUTION_ADMIN && user.institutionId
        ? user.institutionId
        : dto.institutionId;
    return this.v3Service.authorizeIssuer(targetInstId, dto.walletAddress);
  }

  @Post('issuers/revoke')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke an issuer wallet on CertiChainRegistryV3' })
  revokeIssuer(@Body() dto: AuthorizeIssuerV3Dto, @CurrentUser() user: AuthUser) {
    const targetInstId =
      user.role === UserRole.INSTITUTION_ADMIN && user.institutionId
        ? user.institutionId
        : dto.institutionId;
    return this.v3Service.revokeIssuer(targetInstId, dto.walletAddress);
  }

  @Get('credentials/:id')
  @Public()
  @ApiOperation({ summary: 'Unified V2/V3/Merkle credential verification status' })
  getCredential(@Param('id') id: string) {
    return this.compat.verifyUnified(id);
  }

  @Post('credentials/:id/suspend')
  @Roles(UserRole.INSTITUTION_ADMIN, UserRole.SUPER_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Suspend credential on CertiChainRegistryV3' })
  suspendCredential(@Param('id') id: string, @Body() dto: LifecycleReasonV3Dto) {
    return this.v3Service.suspendCredential(id, dto.reason);
  }

  @Post('credentials/:id/reinstate')
  @Roles(UserRole.INSTITUTION_ADMIN, UserRole.SUPER_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reinstate credential on CertiChainRegistryV3' })
  reinstateCredential(@Param('id') id: string) {
    return this.v3Service.reinstateCredential(id);
  }

  @Post('credentials/:id/revoke')
  @Roles(UserRole.INSTITUTION_ADMIN, UserRole.SUPER_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Permanently revoke credential on CertiChainRegistryV3' })
  revokeCredential(@Param('id') id: string, @Body() dto: LifecycleReasonV3Dto) {
    return this.v3Service.revokeCredential(id, dto.reason);
  }

  @Get('transactions/:hash')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.AUTHORIZED_ISSUER)
  @ApiOperation({ summary: 'Inspect live RPC transaction and receipt status' })
  getTransaction(@Param('hash') hash: string) {
    return this.v3Service.getTransactionDetails(hash);
  }

  @Post('batches/anchor')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.AUTHORIZED_ISSUER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Build Merkle tree for batch and anchor root on CertiChainRegistryV3' })
  anchorBatch(@Body() dto: AnchorBatchV3Dto, @CurrentUser() user: AuthUser) {
    return this.compat.anchorBatch(dto.batchId, dto.registerOnChain ?? true, user);
  }

  @Get('batches/:id/proof')
  @Public()
  @ApiOperation({ summary: 'Fetch Merkle root and proofs for an anchored batch' })
  getBatchProof(@Param('id') id: string, @Query('certificateId') certificateId?: string) {
    return this.compat.getBatchProof(id, certificateId);
  }

  @Post('batches/verify-proof')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify a Merkle batch proof locally and on CertiChainRegistryV3' })
  verifyBatchProof(@Body() dto: VerifyMerkleProofDto) {
    return this.compat.verifyBatchProof(dto);
  }
}

