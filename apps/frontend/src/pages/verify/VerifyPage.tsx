import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useDropzone } from 'react-dropzone';
import { Shield, Search, Upload, FileText, Loader2, ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import { verificationService } from '@/services/verification.service';
import type { VerificationResponse } from '@certichain/shared-types';
import { VerificationResultCard } from '@/components/verification/VerificationResultCard';
import { StatusBadge } from '@/components/common/StatusBadge';

export default function VerifyPage() {
  const { certificateId: paramCertId } = useParams<{ certificateId?: string }>();
  const [activeTab, setActiveTab] = useState<'id' | 'pdf'>('id');
  const [certIdInput, setCertIdInput] = useState(paramCertId ?? '');
  const [result, setResult] = useState<VerificationResponse | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const verifyIdMutation = useMutation({
    mutationFn: ({ id, method }: { id: string; method: 'QR_SCAN' | 'MANUAL_ID' }) =>
      verificationService.verifyById(id, method),
    onSuccess: data => setResult(data),
    onError: () => toast.error('Verification request failed'),
  });

  const verifyFileMutation = useMutation({
    mutationFn: verificationService.verifyByFile,
    onSuccess: data => setResult(data),
    onError: () => toast.error('Failed to verify uploaded PDF'),
  });

  // Auto-verify when opened via QR URL /verify/:certificateId
  useEffect(() => {
    if (paramCertId) {
      setCertIdInput(paramCertId);
      setActiveTab('id');
      verifyIdMutation.mutate({ id: paramCertId, method: 'QR_SCAN' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paramCertId]);

  const { data: history } = useQuery({
    queryKey: ['verify', 'history', result?.certificateId],
    queryFn: () => verificationService.getHistory(result!.certificateId!),
    enabled: Boolean(result?.certificateId),
  });

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: { 'application/pdf': ['.pdf'] },
    maxFiles: 1,
    maxSize: 10 * 1024 * 1024,
    onDrop: accepted => {
      if (accepted[0]) {
        setSelectedFile(accepted[0]);
        verifyFileMutation.mutate(accepted[0]);
      }
    },
    onDropRejected: () => toast.error('Please upload a valid PDF file under 10MB'),
  });

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!certIdInput.trim()) {
      toast.error('Please enter a Certificate ID');
      return;
    }
    verifyIdMutation.mutate({ id: certIdInput.trim(), method: 'MANUAL_ID' });
  };

  const isLoading = verifyIdMutation.isPending || verifyFileMutation.isPending;

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b bg-white">
        <div className="container mx-auto px-6 py-4 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2 font-bold text-lg text-certichain-700">
            <Shield className="h-6 w-6" /> CertiChain V2
          </Link>
          <div className="flex items-center gap-4">
            <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
              <ArrowLeft className="h-4 w-4" /> Home
            </Link>
            <Link
              to="/login"
              className="rounded-lg bg-certichain-600 px-4 py-2 text-sm font-medium text-white hover:bg-certichain-500"
            >
              Sign In
            </Link>
          </div>
        </div>
      </header>

      <main className="container mx-auto max-w-3xl px-4 py-10 space-y-8">
        <div className="text-center">
          <h1 className="text-3xl font-bold text-slate-900">Verify Academic Certificate</h1>
          <p className="mt-2 text-slate-600">
            Verify authenticity against the Ethereum smart contract using Certificate ID, QR code, or PDF upload.
          </p>
        </div>

        {/* Mode Tabs */}
        <div className="rounded-2xl border bg-white p-6 shadow-sm">
          <div className="flex gap-2 border-b pb-4">
            <button
              type="button"
              onClick={() => setActiveTab('id')}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                activeTab === 'id'
                  ? 'bg-certichain-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Search className="h-4 w-4" /> Certificate ID / QR
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('pdf')}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                activeTab === 'pdf'
                  ? 'bg-certichain-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Upload className="h-4 w-4" /> Upload Certificate PDF
            </button>
          </div>

          {activeTab === 'id' ? (
            <form onSubmit={handleManualSubmit} className="mt-5 flex flex-col sm:flex-row gap-3">
              <input
                value={certIdInput}
                onChange={e => setCertIdInput(e.target.value)}
                placeholder="Enter Certificate ID (e.g. CERT-DEC-2026-ABC123)"
                className="flex-1 rounded-lg border px-4 py-3 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-certichain-500"
              />
              <button
                type="submit"
                disabled={isLoading}
                className="rounded-lg bg-certichain-600 px-6 py-3 font-semibold text-white hover:bg-certichain-500 disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {isLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                Verify
              </button>
            </form>
          ) : (
            <div className="mt-5">
              <div
                {...getRootProps()}
                className={`cursor-pointer rounded-xl border-2 border-dashed p-10 text-center transition-colors ${
                  isDragActive ? 'border-certichain-500 bg-certichain-50' : 'border-slate-300 hover:border-certichain-400'
                }`}
              >
                <input {...getInputProps()} />
                <FileText className="mx-auto h-10 w-10 text-slate-400" />
                <p className="mt-3 text-sm font-medium text-slate-700">
                  {selectedFile
                    ? `Selected: ${selectedFile.name}`
                    : 'Drag & drop a certificate PDF here, or click to select'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  SHA-256 hash is computed on the backend and compared with Ethereum (max 10MB).
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Loading */}
        {isLoading && (
          <div className="flex items-center justify-center gap-2 py-6 text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-certichain-600" />
            <span>Querying blockchain registry...</span>
          </div>
        )}

        {/* Result */}
        {result && !isLoading && <VerificationResultCard data={result} />}

        {/* Verification History */}
        {history && history.length > 0 && (
          <div className="rounded-2xl border bg-white p-6 shadow-sm">
            <h3 className="font-semibold text-slate-900 mb-4">Verification History</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs uppercase text-slate-500">
                    <th className="py-2 pr-4">Method</th>
                    <th className="py-2 pr-4">Result</th>
                    <th className="py-2">Verified At</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map(item => (
                    <tr key={item.id} className="border-b last:border-0">
                      <td className="py-2.5 pr-4 font-medium">{item.verificationMethod.replace('_', ' ')}</td>
                      <td className="py-2.5 pr-4">
                        <StatusBadge status={item.verificationResult} />
                      </td>
                      <td className="py-2.5 text-slate-600">
                        {new Date(item.verifiedAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
