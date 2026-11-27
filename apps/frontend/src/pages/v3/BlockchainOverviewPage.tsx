import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, Blocks, CheckCircle2, RefreshCw, Search, ShieldCheck, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { blockchainV3Service } from '@/services/v3-blockchain.service';
import { batchesV3Service } from '@/services/v3-phase3.service';

export default function BlockchainOverviewPage() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const qc = useQueryClient();

  const [txHash, setTxHash] = useState('');
  const [txResult, setTxResult] = useState<any>(null);
  const [syncing, setSyncing] = useState(false);

  const { data: network } = useQuery({
    queryKey: ['v3-blockchain-network'],
    queryFn: blockchainV3Service.getNetwork,
  });

  const { data: contracts } = useQuery({
    queryKey: ['v3-blockchain-contracts'],
    queryFn: blockchainV3Service.getContracts,
  });

  const { data: indexer } = useQuery({
    queryKey: ['v3-blockchain-indexer'],
    queryFn: blockchainV3Service.getIndexerStatus,
    enabled: isSuperAdmin,
  });

  const { data: batchesData } = useQuery({
    queryKey: ['v3-batches-anchor-list'],
    queryFn: () => batchesV3Service.list({ page: 1, limit: 10 }),
  });

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await blockchainV3Service.syncIndexer();
      toast.success(`Synced ${res.processed} events${res.reorgDetected ? ' (reorg handled)' : ''}`);
      await qc.invalidateQueries({ queryKey: ['v3-blockchain-indexer'] });
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Sync failed');
    } finally {
      setSyncing(false);
    }
  };

  const handleTxLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!txHash.trim()) return;
    try {
      const res = await blockchainV3Service.getTransaction(txHash.trim());
      setTxResult(res);
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Transaction lookup failed');
    }
  };

  const handleAnchorBatch = async (batchId: string) => {
    try {
      const res = await blockchainV3Service.anchorBatch(batchId, true);
      toast.success(`Batch Merkle root anchored (${res.merkleRoot.slice(0, 14)}...)`);
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Anchoring failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Blockchain Infrastructure (V2 & V3)</h1>
          <p className="text-sm text-slate-500">
            Network health, dual-contract compatibility, event indexer, and Merkle batch anchoring
          </p>
        </div>
        {isSuperAdmin && (
          <button
            onClick={handleSync}
            disabled={syncing}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} /> Sync Indexer
          </button>
        )}
      </div>

      {/* Network & Contracts */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-slate-500">
            <span>Active Network</span>
            <Activity className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="text-lg font-bold text-slate-900">
            {network?.network ?? '—'} (Chain {network?.configuredChainId ?? '—'})
          </div>
          <div className="text-xs text-slate-600 flex items-center gap-1.5">
            {network?.rpcReachable ? (
              <span className="inline-flex items-center gap-1 text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" /> RPC Connected · Block #{network.latestBlock}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-amber-700">
                <XCircle className="h-3.5 w-3.5" /> RPC Offline / Local
              </span>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-slate-500">
            <span>V2 Legacy Contract</span>
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="text-sm font-semibold text-slate-900">CertiChainRegistry.sol</div>
          <div className="font-mono text-xs text-slate-600 break-all">
            {contracts?.v2?.address ?? 'Not configured'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-slate-500">
            <span>V3 Upgrade Contract</span>
            <Blocks className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="text-sm font-semibold text-slate-900">CertiChainRegistryV3.sol</div>
          <div className="font-mono text-xs text-slate-600 break-all">
            {contracts?.v3?.configured ? contracts.v3.address : 'Ready for deployment'}
          </div>
        </div>
      </div>

      {/* Transaction Lookup */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
        <h2 className="font-semibold text-slate-900">Transaction Lookup</h2>
        <form onSubmit={handleTxLookup} className="flex gap-2">
          <input
            type="text"
            value={txHash}
            onChange={e => setTxHash(e.target.value)}
            placeholder="0x... transaction hash"
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
          >
            <Search className="h-3.5 w-3.5" /> Inspect
          </button>
        </form>
        {txResult && (
          <div className="rounded-lg bg-slate-50 p-3 text-xs font-mono text-slate-700">
            Found: {String(txResult.found)} · Confirmed: {String(txResult.confirmed)} · Block:{' '}
            {txResult.blockNumber ?? '—'} · Gas: {txResult.gasUsed ?? '—'}
          </div>
        )}
      </div>

      {/* Batch Merkle Anchoring */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
        <h2 className="font-semibold text-slate-900">Batch Merkle Anchoring</h2>
        <div className="space-y-2 text-xs">
          {(batchesData?.items ?? [])
            .filter(b => b.status === 'COMPLETED' || b.status === 'PARTIALLY_COMPLETED')
            .map(b => (
              <div key={b.id} className="flex items-center justify-between border-b border-slate-100 py-2">
                <div>
                  <span className="font-semibold text-slate-900">{b.name}</span>{' '}
                  <span className="font-mono text-slate-500">({b.batchCode})</span>
                </div>
                <button
                  onClick={() => handleAnchorBatch(b.id)}
                  className="rounded bg-indigo-600 px-3 py-1 font-semibold text-white hover:bg-indigo-700"
                >
                  Generate & Anchor Merkle Root
                </button>
              </div>
            ))}
        </div>
      </div>

      {/* Super Admin Event Explorer */}
      {isSuperAdmin && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <h2 className="font-semibold text-slate-900">Indexed V3 Contract Events</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">Block</th>
                  <th className="px-3 py-2">Event</th>
                  <th className="px-3 py-2">Entity</th>
                  <th className="px-3 py-2">Tx Hash</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(indexer?.events ?? []).map((ev: any) => (
                  <tr key={ev.id}>
                    <td className="px-3 py-2 font-mono">{ev.blockNumber}</td>
                    <td className="px-3 py-2 font-semibold">{ev.eventName}</td>
                    <td className="px-3 py-2 font-mono">{ev.entityId ?? '—'}</td>
                    <td className="px-3 py-2 font-mono">{ev.txHash.slice(0, 14)}...</td>
                  </tr>
                ))}
                {(indexer?.events ?? []).length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-3 py-4 text-center text-slate-500">
                      No V3 events indexed yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

