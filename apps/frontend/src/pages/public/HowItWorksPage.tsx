import { Link } from 'react-router-dom';
import { Shield, ArrowLeft } from 'lucide-react';

const steps = [
  { step: '01', title: 'Institution Onboarding', desc: 'A college submits its registration and wallet address. A Super Admin reviews and authorizes the institution on-chain.' },
  { step: '02', title: 'Student Registration', desc: 'The Institution Admin registers students under its isolated institutional scope.' },
  { step: '03', title: 'PDF Generation & SHA-256', desc: 'When issuing a certificate, the backend generates a final PDF with an embedded QR code and computes its SHA-256 hash.' },
  { step: '04', title: 'On-Chain Anchoring', desc: 'The certificate ID and SHA-256 hash are recorded in CertiChainRegistry.sol and confirmed on Ethereum.' },
  { step: '05', title: 'Student Wallet & Public Verification', desc: 'Students download or share their certificate; verifiers scan the QR code or upload the PDF to confirm authenticity.' },
];

export default function HowItWorksPage() {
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

      <main className="container mx-auto max-w-3xl px-6 py-12">
        <h1 className="text-4xl font-bold text-slate-900">How CertiChain V2 Works</h1>
        <p className="mt-2 text-slate-600">End-to-end cryptographic certificate lifecycle.</p>

        <div className="mt-8 space-y-4">
          {steps.map(item => (
            <div key={item.step} className="flex gap-4 rounded-xl border bg-white p-6 shadow-sm">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-certichain-100 font-bold text-certichain-700">
                {item.step}
              </span>
              <div>
                <h3 className="font-semibold text-lg text-slate-900">{item.title}</h3>
                <p className="mt-1 text-sm text-slate-600">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}

