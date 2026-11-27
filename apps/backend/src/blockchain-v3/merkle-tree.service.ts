import { Injectable } from '@nestjs/common';
import { AbiCoder, concat, keccak256, toUtf8Bytes } from 'ethers';

const MERKLE_LEAF_DOMAIN = keccak256(toUtf8Bytes('CERTICHAIN_V3_MERKLE_LEAF'));

export interface MerkleTreeResult {
  root: string;
  leaves: string[];
  getProof: (leaf: string) => string[];
}

@Injectable()
export class MerkleTreeService {
  /**
   * Produces the exact double-hashed domain-separated leaf expected by CertiChainRegistryV3.sol.
   */
  computeDomainLeaf(
    institutionIdBytes32: string,
    batchIdBytes32: string,
    credentialIdBytes32: string,
    credentialHashBytes32: string,
  ): string {
    const inner = keccak256(
      AbiCoder.defaultAbiCoder().encode(
        ['bytes32', 'bytes32', 'bytes32', 'bytes32', 'bytes32'],
        [
          MERKLE_LEAF_DOMAIN,
          institutionIdBytes32,
          batchIdBytes32,
          credentialIdBytes32,
          credentialHashBytes32,
        ],
      ),
    );
    return keccak256(inner);
  }

  buildSortedTree(rawLeaves: string[]): MerkleTreeResult {
    if (rawLeaves.length === 0) {
      throw new Error('Cannot build Merkle tree with zero leaves');
    }

    const leaves = [...rawLeaves].sort();
    if (leaves.length === 1) {
      return { root: leaves[0], leaves, getProof: () => [] };
    }

    const levels: string[][] = [leaves];
    let current = leaves;

    while (current.length > 1) {
      const next: string[] = [];
      for (let i = 0; i < current.length; i += 2) {
        if (i + 1 < current.length) {
          const [a, b] =
            current[i] <= current[i + 1]
              ? [current[i], current[i + 1]]
              : [current[i + 1], current[i]];
          next.push(keccak256(concat([a, b])));
        } else {
          next.push(current[i]);
        }
      }
      levels.push(next);
      current = next;
    }

    const getProof = (leaf: string): string[] => {
      let idx = levels[0].indexOf(leaf);
      if (idx === -1) return [];
      const proof: string[] = [];
      for (let lvl = 0; lvl < levels.length - 1; lvl++) {
        const pairIdx = idx % 2 === 0 ? idx + 1 : idx - 1;
        if (pairIdx < levels[lvl].length) {
          proof.push(levels[lvl][pairIdx]);
        }
        idx = Math.floor(idx / 2);
      }
      return proof;
    };

    return { root: current[0], leaves, getProof };
  }

  verifyProofLocally(root: string, leaf: string, proof: string[]): boolean {
    let computed = leaf;
    for (const sibling of proof) {
      const [a, b] = computed <= sibling ? [computed, sibling] : [sibling, computed];
      computed = keccak256(concat([a, b]));
    }
    return computed.toLowerCase() === root.toLowerCase();
  }
}

