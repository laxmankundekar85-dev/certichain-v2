import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation } from '@tanstack/react-query';
import { Shield, ArrowLeft, CheckCircle2, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { institutionsService } from '@/services/institutions.service';

const registerSchema = z.object({
  name: z.string().min(3, 'Institution name must be at least 3 characters'),
  registrationNo: z.string().min(3, 'Registration number is required'),
  officialEmail: z.string().email('Valid official email required'),
  adminName: z.string().min(2, 'Admin name is required'),
  adminEmail: z.string().email('Valid admin email required'),
  adminPassword: z.string().min(8, 'Password must be at least 8 characters'),
  address: z.string().optional(),
  phone: z.string().optional(),
  website: z.string().optional(),
  walletAddress: z
    .string()
    .optional()
    .refine(val => !val || /^0x[a-fA-F0-9]{40}$/.test(val), {
      message: 'Must be a valid 0x Ethereum address',
    }),
});

type RegisterFormData = z.infer<typeof registerSchema>;

export default function RegisterInstitutionPage() {
  const [submitted, setSubmitted] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
  });

  const mutation = useMutation({
    mutationFn: institutionsService.register,
    onSuccess: () => {
      setSubmitted(true);
      toast.success('Institution registration submitted!');
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { error?: { message?: string | string[] } } } })?.response
          ?.data?.error?.message || 'Registration failed. Please check your details.';
      toast.error(Array.isArray(msg) ? msg[0] : msg);
    },
  });

  return (
    <div className="min-h-screen bg-gradient-to-br from-certichain-950 via-certichain-900 to-certichain-800 py-12 px-4">
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2 text-white">
            <Shield className="h-7 w-7 text-certichain-400" />
            <span className="text-xl font-bold">CertiChain V2</span>
          </Link>
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-sm text-certichain-300 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" /> Back to Sign In
          </Link>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/5 p-8 backdrop-blur-sm text-white">
          {submitted ? (
            <div className="py-8 text-center">
              <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-400" />
              <h2 className="mt-4 text-2xl font-bold">Application Submitted</h2>
              <p className="mt-2 text-white/75">
                Your institution registration is now pending Super Admin review. Once approved, your
                administrator account will be activated and authorized on the blockchain.
              </p>
              <Link
                to="/login"
                className="mt-6 inline-block rounded-lg bg-certichain-500 px-6 py-2.5 font-medium text-white hover:bg-certichain-400"
              >
                Go to Sign In
              </Link>
            </div>
          ) : (
            <>
              <h1 className="text-2xl font-bold">Register Your Institution</h1>
              <p className="mt-1 text-sm text-white/70">
                Submit your college or university details for Super Admin verification.
              </p>

              <form onSubmit={handleSubmit(data => mutation.mutate(data))} className="mt-6 space-y-4">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-white/80 mb-1">Institution Name *</label>
                    <input
                      {...register('name')}
                      placeholder="National Institute of Technology"
                      className="w-full rounded-lg border border-white/20 bg-white/10 px-3 py-2.5 text-sm text-white placeholder-white/40 focus:outline-none focus:ring-2 focus:ring-certichain-400"
                    />
                    {errors.name && <p className="mt-1 text-xs text-red-400">{errors.name.message}</p>}
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-white/80 mb-1">Registration Number *</label>
                    <input
                      {...register('registrationNo')}
                      placeholder="NIT-REG-2026"
                      className="w-full rounded-lg border border-white/20 bg-white/10 px-3 py-2.5 text-sm text-white placeholder-white/40 focus:outline-none focus:ring-2 focus:ring-certichain-400"
                    />
                    {errors.registrationNo && <p className="mt-1 text-xs text-red-400">{errors.registrationNo.message}</p>}
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-white/80 mb-1">Official Email *</label>
                    <input
                      {...register('officialEmail')}
                      type="email"
                      placeholder="registrar@college.edu"
                      className="w-full rounded-lg border border-white/20 bg-white/10 px-3 py-2.5 text-sm text-white placeholder-white/40 focus:outline-none focus:ring-2 focus:ring-certichain-400"
                    />
                    {errors.officialEmail && <p className="mt-1 text-xs text-red-400">{errors.officialEmail.message}</p>}
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-white/80 mb-1">Phone</label>
                    <input
                      {...register('phone')}
                      placeholder="+91-9876543210"
                      className="w-full rounded-lg border border-white/20 bg-white/10 px-3 py-2.5 text-sm text-white placeholder-white/40 focus:outline-none focus:ring-2 focus:ring-certichain-400"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-white/80 mb-1">Address</label>
                  <input
                    {...register('address')}
                    placeholder="Campus Road, Tech City"
                    className="w-full rounded-lg border border-white/20 bg-white/10 px-3 py-2.5 text-sm text-white placeholder-white/40 focus:outline-none focus:ring-2 focus:ring-certichain-400"
                  />
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-white/80 mb-1">Website</label>
                    <input
                      {...register('website')}
                      placeholder="https://college.edu"
                      className="w-full rounded-lg border border-white/20 bg-white/10 px-3 py-2.5 text-sm text-white placeholder-white/40 focus:outline-none focus:ring-2 focus:ring-certichain-400"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-white/80 mb-1">Issuer Wallet Address (Optional)</label>
                    <input
                      {...register('walletAddress')}
                      placeholder="0x..."
                      className="w-full rounded-lg border border-white/20 bg-white/10 px-3 py-2.5 text-sm font-mono text-white placeholder-white/40 focus:outline-none focus:ring-2 focus:ring-certichain-400"
                    />
                    {errors.walletAddress && <p className="mt-1 text-xs text-red-400">{errors.walletAddress.message}</p>}
                  </div>
                </div>

                <hr className="border-white/10 my-2" />
                <p className="text-sm font-semibold text-certichain-300">Administrator Account</p>

                <div className="grid sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-white/80 mb-1">Admin Name *</label>
                    <input
                      {...register('adminName')}
                      placeholder="Dr. A. Sharma"
                      className="w-full rounded-lg border border-white/20 bg-white/10 px-3 py-2.5 text-sm text-white placeholder-white/40 focus:outline-none focus:ring-2 focus:ring-certichain-400"
                    />
                    {errors.adminName && <p className="mt-1 text-xs text-red-400">{errors.adminName.message}</p>}
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-white/80 mb-1">Admin Email *</label>
                    <input
                      {...register('adminEmail')}
                      type="email"
                      placeholder="admin@college.edu"
                      className="w-full rounded-lg border border-white/20 bg-white/10 px-3 py-2.5 text-sm text-white placeholder-white/40 focus:outline-none focus:ring-2 focus:ring-certichain-400"
                    />
                    {errors.adminEmail && <p className="mt-1 text-xs text-red-400">{errors.adminEmail.message}</p>}
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-white/80 mb-1">Password *</label>
                    <input
                      {...register('adminPassword')}
                      type="password"
                      placeholder="Min 8 chars"
                      className="w-full rounded-lg border border-white/20 bg-white/10 px-3 py-2.5 text-sm text-white placeholder-white/40 focus:outline-none focus:ring-2 focus:ring-certichain-400"
                    />
                    {errors.adminPassword && <p className="mt-1 text-xs text-red-400">{errors.adminPassword.message}</p>}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={mutation.isPending}
                  className="mt-4 w-full rounded-lg bg-certichain-500 py-3 font-semibold text-white hover:bg-certichain-400 disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  {mutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                  Submit Registration Request
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
