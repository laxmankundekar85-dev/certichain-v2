import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, Link } from 'react-router-dom';
import { Shield, Eye, EyeOff, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { authService } from '@/services/auth.service';
import type { UserRole } from '@certichain/shared-types';

const loginSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

type LoginFormData = z.infer<typeof loginSchema>;

const roleRedirects: Record<UserRole, string> = {
  SUPER_ADMIN: '/super-admin/dashboard',
  INSTITUTION_ADMIN: '/institution/dashboard',
  AUTHORIZED_ISSUER: '/issuer/dashboard',
  STUDENT: '/student/dashboard',
  EMPLOYER: '/employer/portal',
};

export default function LoginPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
  });

  const loginMutation = useMutation({
    mutationFn: authService.login,
    onSuccess: data => {
      queryClient.setQueryData(['auth', 'me'], data.user);
      toast.success(`Welcome back, ${data.user.name}`);
      navigate(roleRedirects[data.user.role], { replace: true });
    },
    onError: (err: unknown) => {
      const apiMsg = (err as { response?: { data?: { error?: { message?: string | string[] } } } })
        ?.response?.data?.error?.message;
      const message = Array.isArray(apiMsg)
        ? apiMsg[0]
        : apiMsg || 'Invalid credentials. Please try again.';
      toast.error(message);
    },
  });

  return (
    <div className="min-h-screen bg-[#F3F6FA] flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-6">
          <Link to="/" className="inline-flex items-center gap-2.5 mb-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#17365D] text-white">
              <Shield className="h-5 w-5" />
            </div>
            <span className="text-xl font-semibold text-[#1E293B]">CertiChain V3</span>
          </Link>
          <p className="text-sm text-[#64748B]">Sign in to your institutional or student workspace</p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-lg p-7 shadow-xs">
          <form onSubmit={handleSubmit(data => loginMutation.mutate(data))} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#1E293B] mb-1.5">Email Address</label>
              <input
                {...register('email')}
                type="email"
                autoComplete="email"
                placeholder="name@institution.edu"
                className="w-full bg-white border border-[#E2E8F0] rounded-md px-3.5 py-2.5 text-sm text-[#1E293B] placeholder-[#64748B]/60 focus:outline-none focus:ring-2 focus:ring-[#2878C8]"
              />
              {errors.email && <p className="text-[#DC2626] text-xs mt-1">{errors.email.message}</p>}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E293B] mb-1.5">Password</label>
              <div className="relative">
                <input
                  {...register('password')}
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  className="w-full bg-white border border-[#E2E8F0] rounded-md px-3.5 py-2.5 pr-10 text-sm text-[#1E293B] placeholder-[#64748B]/60 focus:outline-none focus:ring-2 focus:ring-[#2878C8]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(p => !p)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#1E293B]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.password && <p className="text-[#DC2626] text-xs mt-1">{errors.password.message}</p>}
            </div>

            <button
              type="submit"
              disabled={loginMutation.isPending}
              className="w-full bg-[#2878C8] hover:bg-[#1D5FA3] disabled:opacity-60 text-white py-2.5 rounded-md text-sm font-medium transition-colors flex items-center justify-center gap-2"
            >
              {loginMutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Signing in...
                </>
              ) : (
                'Sign In'
              )}
            </button>
          </form>
        </div>

        <p className="text-center text-[#64748B] text-xs mt-5">
          Need to register your institution?{' '}
          <Link to="/register-institution" className="text-[#2878C8] font-medium hover:underline">
            Apply here
          </Link>
        </p>
      </div>
    </div>
  );
}
