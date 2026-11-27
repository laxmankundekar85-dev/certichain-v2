import { keccak256, toUtf8Bytes } from 'ethers';
import { MerkleTreeService } from './merkle-tree.service';

describe('MerkleTreeService', () => {
  const service = new MerkleTreeService();

  it('builds a sorted Merkle tree and verifies domain-separated proofs', () => {
    const inst = keccak256(toUtf8Bytes('inst-1'));
    const batch = keccak256(toUtf8Bytes('batch-1'));
    const c1 = keccak256(toUtf8Bytes('CERT-1'));
    const c2 = keccak256(toUtf8Bytes('CERT-2'));
    const h1 = keccak256(toUtf8Bytes('hash-1'));
    const h2 = keccak256(toUtf8Bytes('hash-2'));

    const leaf1 = service.computeDomainLeaf(inst, batch, c1, h1);
    const leaf2 = service.computeDomainLeaf(inst, batch, c2, h2);
    const tree = service.buildSortedTree([leaf1, leaf2]);

    const proof1 = tree.getProof(leaf1);
    expect(service.verifyProofLocally(tree.root, leaf1, proof1)).toBe(true);

    // Tampered hash fails
    const tamperedLeaf = service.computeDomainLeaf(inst, batch, c1, h2);
    expect(service.verifyProofLocally(tree.root, tamperedLeaf, proof1)).toBe(false);

    // Cross-institution domain separation fails
    const otherInst = keccak256(toUtf8Bytes('inst-2'));
    const crossLeaf = service.computeDomainLeaf(otherInst, batch, c1, h1);
    expect(service.verifyProofLocally(tree.root, crossLeaf, proof1)).toBe(false);
  });
});

