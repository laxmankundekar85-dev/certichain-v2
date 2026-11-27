import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { institutionsService } from '@/services/institutions.service';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { StatusBadge } from '@/components/common/StatusBadge';

export default function InstitutionSettingsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const { data: inst, isLoading } = useQuery({
    queryKey: ['institution', user?.institutionId],
    queryFn: () => institutionsService.getById(user!.institutionId!),
    enabled: Boolean(user?.institutionId),
  });

  const { register, handleSubmit } = useForm({
    values: inst
      ? {
          address: inst.address ?? '',
          phone: inst.phone ?? '',
          website: inst.website ?? '',
          walletAddress: inst.walletAddress ?? '',
        }
      : undefined,
  });

  const mutation = useMutation({
    mutationFn: (data: { address?: string; phone?: string; website?: string; walletAddress?: string }) =>
      institutionsService.update(user!.institutionId!, data),
    onSuccess: () => {
      toast.success('Institution profile updated');
      queryClient.invalidateQueries({ queryKey: ['institution', user?.institutionId] });
    },
    onError: () => toast.error('Failed to update institution profile'),
  });

  if (isLoading || !inst) return <LoadingSkeleton rows={4} />;

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{inst.name}</h1>
          <p className="text-sm text-muted-foreground">Reg. No: {inst.registrationNo}</p>
        </div>
        <StatusBadge status={inst.approvalStatus} />
      </div>

      <form
        onSubmit={handleSubmit(data => mutation.mutate(data))}
        className="rounded-xl border bg-white p-6 shadow-sm space-y-4"
      >
        <div>
          <label className="block text-sm font-medium mb-1">Address</label>
          <input {...register('address')} className="w-full rounded-lg border px-3 py-2 text-sm" />
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">Phone</label>
            <input {...register('phone')} className="w-full rounded-lg border px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Website</label>
            <input {...register('website')} className="w-full rounded-lg border px-3 py-2 text-sm" />
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Authorized Issuer Wallet</label>
          <input
            {...register('walletAddress')}
            className="w-full rounded-lg border px-3 py-2 font-mono text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={mutation.isPending}
          className="rounded-lg bg-certichain-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-certichain-500"
        >
          Save Changes
        </button>
      </form>
    </div>
  );
}

