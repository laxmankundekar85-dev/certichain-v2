import { Link } from 'react-router-dom';
import { Shield, ArrowLeft, Lock, Database, FileCheck } from 'lucide-react';

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b bg-white">
        <div className="container mx-auto px-6 py-4 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2 font-bold text-lg text-certichain-700">
            <Shield className="h-6 w-6" /> CertiChain V2
          </Link>
          <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> Home
          </Link>
        </div>
      </header>

      <main className="container mx-auto max-w-4xl px-6 py-12 space-y-8">
        <div>
          <h1 className="text-4xl font-bold text-slate-900">About CertiChain V2</h1>
          <p className="mt-3 text-lg text-slate-600">
            CertiChain V2 is a multi-institution academic certificate issuance and verification
            platform combining Ethereum smart contracts, SHA-256 cryptographic hashing, and
            privacy-preserving off-chain PDF storage.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          <div className="rounded-xl border bg-white p-6">
            <Lock className="h-8 w-8 text-certichain-600 mb-3" />
            <h3 className="font-semibold text-lg">Privacy First</h3>
            <p className="mt-2 text-sm text-slate-600">
              No student personal data or PDF files are placed on the public blockchain—only the
              certificate ID, SHA-256 digest, authorized issuer address, and status.
            </p>
          </div>
          <div className="rounded-xl border bg-white p-6">
            <Database className="h-8 w-8 text-certichain-600 mb-3" />
            <h3 className="font-semibold text-lg">Hybrid Architecture</h3>
            <p className="mt-2 text-sm text-slate-600">
              PostgreSQL manages relational institution, student, and audit records while Ethereum
              provides an immutable, tamper-evident verification anchor.
            </p>
          </div>
          <div className="rounded-xl border bg-white p-6">
            <FileCheck className="h-8 w-8 text-certichain-600 mb-3" />
            <h3 className="font-semibold text-lg">Revocation Support</h3>
            <p className="mt-2 text-sm text-slate-600">
              Authorized institutions can revoke issued certificates with an auditable reason,
              immediately updating verification status for future checks.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}

