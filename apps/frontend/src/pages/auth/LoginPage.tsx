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
    setValue,
    formState: { errors },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
  });

  const loginMutation = useMutation({
    mutationFn: authService.login,
    onSuccess: data => {
      queryClient.setQueryData(['auth', 'me'], data.user);
      toast.success(`Welcome back, ${data.user.name}!`);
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

  const fillDemo = (email: string, password: string) => {
    setValue('email', email);
    setValue('password', password);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-certichain-950 via-certichain-900 to-certichain-800 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <Link to="/" className="inline-flex items-center gap-2 mb-4">
            <Shield className="h-8 w-8 text-certichain-400" />
            <span className="text-2xl font-bold text-white">CertiChain V2</span>
          </Link>
          <h2 className="text-xl text-white/80">Sign in to your account</h2>
        </div>

        <div className="bg-white/5 border border-white/10 rounded-2xl p-8 backdrop-blur-sm">
          <form onSubmit={handleSubmit(data => loginMutation.mutate(data))} className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-white/80 mb-1.5">Email Address</label>
              <input
                {...register('email')}
                type="email"
                autoComplete="email"
                placeholder="admin@demo-college.edu"
                className="w-full bg-white/10 border border-white/20 rounded-lg px-4 py-3 text-white placeholder-white/40 focus:outline-none focus:ring-2 focus:ring-certichain-500"
              />
              {errors.email && <p className="text-red-400 text-sm mt-1">{errors.email.message}</p>}
            </div>

            <div>
              <label className="block text-sm font-medium text-white/80 mb-1.5">Password</label>
              <div className="relative">
                <input
                  {...register('password')}
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  className="w-full bg-white/10 border border-white/20 rounded-lg px-4 py-3 pr-12 text-white placeholder-white/40 focus:outline-none focus:ring-2 focus:ring-certichain-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(p => !p)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 hover:text-white/70"
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
              {errors.password && <p className="text-red-400 text-sm mt-1">{errors.password.message}</p>}
            </div>

            <button
              type="submit"
              disabled={loginMutation.isPending}
              className="w-full bg-certichain-500 hover:bg-certichain-400 disabled:opacity-60 text-white py-3 rounded-lg font-semibold transition-colors flex items-center justify-center gap-2"
            >
              {loginMutation.isPending ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Signing in...
                </>
              ) : (
                'Sign In'
              )}
            </button>
          </form>

          {/* Seeded Demo Quick-Fill */}
          <div className="mt-6 border-t border-white/10 pt-4">
            <p className="text-xs font-medium text-white/50 mb-2">Seeded Demo Accounts:</p>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <button
                type="button"
                onClick={() => fillDemo('superadmin@certichain.dev', 'SuperAdmin@123')}
                className="rounded-md bg-white/10 px-2 py-1.5 text-white/80 hover:bg-white/20"
              >
                Super Admin
              </button>
              <button
                type="button"
                onClick={() => fillDemo('admin@demo-college.edu', 'InstAdmin@123')}
                className="rounded-md bg-white/10 px-2 py-1.5 text-white/80 hover:bg-white/20"
              >
                College Admin
              </button>
              <button
                type="button"
                onClick={() => fillDemo('student@demo-college.edu', 'Student@123')}
                className="rounded-md bg-white/10 px-2 py-1.5 text-white/80 hover:bg-white/20"
              >
                Student
              </button>
            </div>
          </div>
        </div>

        <p className="text-center text-white/50 text-sm mt-6">
          Need to register your institution?{' '}
          <Link to="/register-institution" className="text-certichain-400 hover:text-certichain-300">
            Apply here
          </Link>
        </p>
      </div>
    </div>
  );
}
