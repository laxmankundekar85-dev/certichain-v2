import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, Link } from 'react-router-dom';
import {
  Shield,
  Eye,
  EyeOff,
  Loader2,
  GraduationCap,
  Building2,
  UserCheck,
  ShieldAlert,
  Briefcase,
} from 'lucide-react';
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

interface PortalConfig {
  role: UserRole;
  label: string;
  title: string;
  subtitle: string;
  placeholder: string;
  icon: React.ReactNode;
}

const PORTALS: PortalConfig[] = [
  {
    role: 'STUDENT',
    label: 'Student',
    title: 'Student Portal Sign In',
    subtitle: 'Access your verified credentials, portfolio, and sharing links',
    placeholder: 'student@university.edu',
    icon: <GraduationCap className="h-4 w-4" />,
  },
  {
    role: 'INSTITUTION_ADMIN',
    label: 'Institution',
    title: 'Institution Admin Sign In',
    subtitle: 'Manage students, departments, approvals, and certificate issuance',
    placeholder: 'admin@university.edu',
    icon: <Building2 className="h-4 w-4" />,
  },
  {
    role: 'AUTHORIZED_ISSUER',
    label: 'Issuer',
    title: 'Authorized Issuer Sign In',
    subtitle: 'Issue and sign credentials for your authorized department',
    placeholder: 'issuer@university.edu',
    icon: <UserCheck className="h-4 w-4" />,
  },
  {
    role: 'SUPER_ADMIN',
    label: 'Super Admin',
    title: 'Platform Super Admin Sign In',
    subtitle: 'Monitor blockchain, approve institutions, and audit platform health',
    placeholder: 'superadmin@certichain.dev',
    icon: <ShieldAlert className="h-4 w-4" />,
  },
  {
    role: 'EMPLOYER',
    label: 'Employer',
    title: 'Employer Verifier Sign In',
    subtitle: 'Request student consent and verify academic credentials',
    placeholder: 'hr@company.com',
    icon: <Briefcase className="h-4 w-4" />,
  },
];

export default function LoginPage({ defaultRole = 'STUDENT' }: { defaultRole?: UserRole }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [selectedRole, setSelectedRole] = useState<UserRole>(defaultRole);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    setSelectedRole(defaultRole);
  }, [defaultRole]);

  const activePortal = PORTALS.find(p => p.role === selectedRole) ?? PORTALS[0];

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
  });

  const loginMutation = useMutation({
    mutationFn: authService.login,
    onSuccess: async data => {
      if (data.user.role !== selectedRole) {
        try {
          await authService.logout();
        } catch {
          localStorage.removeItem('access_token');
        }
        queryClient.clear();
        const actualPortal = PORTALS.find(p => p.role === data.user.role)?.label ?? data.user.role;
        toast.error(`This account belongs to the ${actualPortal} portal. Please switch to the ${actualPortal} tab.`);
        return;
      }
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
      <div className="w-full max-w-lg">
        <div className="text-center mb-6">
          <Link to="/" className="inline-flex items-center gap-2.5 mb-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#17365D] text-white">
              <Shield className="h-5 w-5" />
            </div>
            <span className="text-xl font-semibold text-[#1E293B]">CertiChain V3</span>
          </Link>
          <p className="text-sm text-[#64748B]">Select your role portal to sign in</p>
        </div>

        {/* Separate Portal Selector Tabs */}
        <div className="mb-4 grid grid-cols-5 gap-1 rounded-lg border border-[#E2E8F0] bg-white p-1">
          {PORTALS.map(portal => {
            const active = portal.role === selectedRole;
            return (
              <button
                key={portal.role}
                type="button"
                onClick={() => setSelectedRole(portal.role)}
                className={`flex flex-col items-center justify-center gap-1 rounded-md px-2 py-2 text-[11px] font-medium transition-colors ${
                  active
                    ? 'bg-[#17365D] text-white'
                    : 'text-[#64748B] hover:bg-[#F3F6FA] hover:text-[#1E293B]'
                }`}
              >
                {portal.icon}
                <span>{portal.label}</span>
              </button>
            );
          })}
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-lg p-7 shadow-xs">
          <div className="mb-5 border-b border-[#E2E8F0] pb-3">
            <h1 className="text-base font-semibold text-[#1E293B]">{activePortal.title}</h1>
            <p className="text-xs text-[#64748B] mt-0.5">{activePortal.subtitle}</p>
          </div>

          <form onSubmit={handleSubmit(data => loginMutation.mutate(data))} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#1E293B] mb-1.5">Email Address</label>
              <input
                {...register('email')}
                type="email"
                autoComplete="email"
                placeholder={activePortal.placeholder}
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
                `Sign In to ${activePortal.label} Portal`
              )}
            </button>
          </form>
        </div>

        <div className="mt-5 text-center text-xs text-[#64748B] space-y-1.5">
          {selectedRole === 'STUDENT' && (
            <p>
              Student accounts are provisioned by your institution administrator. Contact your college registrar if you need access.
            </p>
          )}
          {selectedRole === 'INSTITUTION_ADMIN' && (
            <p>
              Need to register your institution?{' '}
              <Link to="/register-institution" className="text-[#2878C8] font-medium hover:underline">
                Register Institution
              </Link>
            </p>
          )}
          {selectedRole === 'AUTHORIZED_ISSUER' && (
            <p>
              Have an issuer invitation token?{' '}
              <Link to="/invitations/accept" className="text-[#2878C8] font-medium hover:underline">
                Accept Issuer Invitation
              </Link>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
