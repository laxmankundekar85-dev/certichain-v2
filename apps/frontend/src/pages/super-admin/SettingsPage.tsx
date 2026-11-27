export default function SuperAdminSettingsPage() {
  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Platform Settings</h1>
        <p className="text-sm text-muted-foreground">
          Blockchain network and security configuration overview.
        </p>
      </div>

      <div className="rounded-xl border bg-white p-6 space-y-4 text-sm">
        <div className="flex justify-between border-b pb-3">
          <span className="text-muted-foreground">Contract Address</span>
          <span className="font-mono font-medium">
            {import.meta.env.VITE_CONTRACT_ADDRESS || 'Configured on backend'}
          </span>
        </div>
        <div className="flex justify-between border-b pb-3">
          <span className="text-muted-foreground">Chain ID</span>
          <span className="font-mono font-medium">{import.meta.env.VITE_CHAIN_ID || '31337'}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground">Block Explorer</span>
          <span className="font-mono font-medium">
            {import.meta.env.VITE_ETHERSCAN_BASE_URL || 'https://sepolia.etherscan.io'}
          </span>
        </div>
      </div>
    </div>
  );
}

