import { Global, Module } from '@nestjs/common';
import { BlockchainV3Service } from './blockchain-v3.service';
import { MerkleTreeService } from './merkle-tree.service';
import { BlockchainIndexerService } from './blockchain-indexer.service';
import { BlockchainCompatibilityService } from './blockchain-compatibility.service';
import { BlockchainV3Controller } from './blockchain-v3.controller';

@Global()
@Module({
  controllers: [BlockchainV3Controller],
  providers: [
    BlockchainV3Service,
    MerkleTreeService,
    BlockchainIndexerService,
    BlockchainCompatibilityService,
  ],
  exports: [
    BlockchainV3Service,
    MerkleTreeService,
    BlockchainIndexerService,
    BlockchainCompatibilityService,
  ],
})
export class BlockchainV3Module {}

