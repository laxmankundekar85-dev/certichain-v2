import api from './api';

export const blockchainV3Service = {
  getNetwork: async () => {
    const res = await api.get<{ data: any }>('/v3/blockchain/network');
    return res.data.data;
  },
  getContracts: async () => {
    const res = await api.get<{ data: any }>('/v3/blockchain/contracts');
    return res.data.data;
  },
  getIndexerStatus: async () => {
    const res = await api.get<{ data: { states: any[]; events: any[] } }>(
      '/v3/blockchain/indexer/status',
    );
    return res.data.data;
  },
  syncIndexer: async () => {
    const res = await api.post<{ data: { processed: number; reorgDetected: boolean } }>(
      '/v3/blockchain/indexer/sync',
    );
    return res.data.data;
  },
  getTransaction: async (hash: string) => {
    const res = await api.get<{ data: any }>(`/v3/blockchain/transactions/${hash}`);
    return res.data.data;
  },
  authorizeIssuer: async (institutionId: string, walletAddress: string) => {
    const res = await api.post('/v3/blockchain/issuers/authorize', {
      institutionId,
      walletAddress,
    });
    return res.data.data;
  },
  anchorBatch: async (batchId: string, registerOnChain = true) => {
    const res = await api.post('/v3/blockchain/batches/anchor', { batchId, registerOnChain });
    return res.data.data;
  },
  getBatchProof: async (batchId: string, certificateId?: string) => {
    const res = await api.get(`/v3/blockchain/batches/${batchId}/proof`, {
      params: certificateId ? { certificateId } : undefined,
    });
    return res.data.data;
  },
  verifyBatchProof: async (payload: {
    batchId: string;
    institutionId: string;
    credentialId: string;
    credentialHash: string;
    proof: string[];
  }) => {
    const res = await api.post<{ data: any }>('/v3/blockchain/batches/verify-proof', payload);
    return res.data.data;
  },
};

