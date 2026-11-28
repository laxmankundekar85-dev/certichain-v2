import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileWarning } from 'lucide-react';
import { toast } from 'sonner';
import { certificatesService } from '@/services/certificates.service';
import { v3EnterpriseService } from '@/services/v3-enterprise.service';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { StatusBadge } from '@/components/common/StatusBadge';
import { EmptyState } from '@/components/common/EmptyState';

export default function CorrectionRequestsPage() {
  const queryClient = useQueryClient();
  const [certificateId, setCertificateId] = useState('');
  const [fieldName, setFieldName] = useState('courseName');
  const [currentValue, setCurrentValue] = useState('');
  const [requestedValue, setRequestedValue] = useState('');
  const [reason, setReason] = useState('');

  const { data: certs } = useQuery({
    queryKey: ['student-certificates'],
    queryFn: () => certificatesService.getAll(),
  });

  const { data: requests, isLoading } = useQuery({
    queryKey: ['student-correction-requests'],
    queryFn: v3EnterpriseService.listStudentCorrectionRequests,
  });

  const submitMutation = useMutation({
    mutationFn: v3EnterpriseService.createCorrectionRequest,
    onSuccess: () => {
      toast.success('Correction request submitted to institution');
      setRequestedValue('');
      setReason('');
      queryClient.invalidateQueries({ queryKey: ['student-correction-requests'] });
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.message || 'Failed to submit correction request'),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-[#1E293B]">Credential Correction Requests</h1>
        <p className="text-sm text-[#64748B]">
          Request official amendments without altering historical issued records.
        </p>
      </div>

      <form
        onSubmit={e => {
          e.preventDefault();
          submitMutation.mutate({ certificateId, fieldName, currentValue, requestedValue, reason });
        }}
        className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-4"
      >
        <h2 className="text-sm font-semibold text-[#1E293B]">Submit New Correction Request</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <label className="block text-xs font-medium text-[#64748B] mb-1">Credential</label>
            <select
              required
              value={certificateId}
              onChange={e => {
                const val = e.target.value;
                setCertificateId(val);
                const found = certs?.find(c => c.certificateId === val);
                if (found) setCurrentValue(found.courseName);
              }}
              className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
            >
              <option value="">Select credential...</option>
              {certs?.map(c => (
                <option key={c.id} value={c.certificateId}>
                  {c.certificateId} — {c.courseName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#64748B] mb-1">Field to Correct</label>
            <select
              value={fieldName}
              onChange={e => setFieldName(e.target.value)}
              className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
            >
              <option value="studentName">Student Name</option>
              <option value="courseName">Course / Program Name</option>
              <option value="grade">Grade / Honors</option>
              <option value="issueDate">Academic Year / Date</option>
              <option value="other">Other Credential Details</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#64748B] mb-1">Current Value</label>
            <input
              required
              value={currentValue}
              onChange={e => setCurrentValue(e.target.value)}
              className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#64748B] mb-1">Requested Value</label>
            <input
              required
              value={requestedValue}
              onChange={e => setRequestedValue(e.target.value)}
              className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-[#64748B] mb-1">Reason / Supporting Details</label>
          <textarea
            required
            rows={2}
            value={reason}
            onChange={e => setReason(e.target.value)}
            className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
            placeholder="Explain what needs correction and reference official academic record..."
          />
        </div>
        <button
          type="submit"
          disabled={submitMutation.isPending}
          className="rounded-md bg-[#2878C8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1D5FA3] disabled:opacity-50"
        >
          {submitMutation.isPending ? 'Submitting...' : 'Submit Request'}
        </button>
      </form>

      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : !requests || requests.length === 0 ? (
        <EmptyState
          icon={<FileWarning className="h-9 w-9" />}
          title="No correction requests"
          description="Submitted requests and institution decisions will appear here."
        />
      ) : (
        <div className="rounded-lg border border-[#E2E8F0] bg-white overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-[#E2E8F0] bg-[#F3F6FA] text-left text-xs uppercase text-[#64748B]">
              <tr>
                <th className="px-4 py-3">Certificate</th>
                <th className="px-4 py-3">Field</th>
                <th className="px-4 py-3">Requested Change</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Reviewer Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {requests.map((r: any) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-mono text-xs">{r.certificateId}</td>
                  <td className="px-4 py-3 text-xs">{r.fieldName}</td>
                  <td className="px-4 py-3 text-xs">
                    <span className="line-through text-[#64748B] mr-2">{r.currentValue}</span>
                    <span className="font-medium text-[#1E293B]">{r.requestedValue}</span>
                  </td>
                  <td className="px-4 py-3"><StatusBadge status={r.status} /></td>
                  <td className="px-4 py-3 text-xs text-[#64748B]">{r.reviewerNotes || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
