import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  LayoutDashboard,
  Building2,
  Clock,
  FileCheck2,
  Users,
  FilePlus2,
  Ban,
  History,
  ScrollText,
  Settings,
  Wallet,
  UserCircle,
  LogOut,
  Shield,
  Menu,
  X,
  Layers,
  LayoutTemplate,
  Braces,
  UserCheck,
  FileSpreadsheet,
  Blocks,
  Activity,
  Briefcase,
  Share2,
} from 'lucide-react';
import type { UserRole } from '@certichain/shared-types';
import { useAuth } from '@/hooks/useAuth';
import { authService } from '@/services/auth.service';
import { toast } from 'sonner';

interface DashboardLayoutProps {
  role: UserRole;
}

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
}

const navByRole: Record<UserRole, NavItem[]> = {
  SUPER_ADMIN: [
    { to: '/super-admin/dashboard', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
    { to: '/super-admin/institutions', label: 'Institutions', icon: <Building2 className="h-4 w-4" /> },
    { to: '/super-admin/institutions/pending', label: 'Pending Approvals', icon: <Clock className="h-4 w-4" /> },
    { to: '/super-admin/issuers', label: 'Issuers', icon: <UserCheck className="h-4 w-4" /> },
    { to: '/super-admin/batches', label: 'Bulk Batches', icon: <FileSpreadsheet className="h-4 w-4" /> },
    { to: '/super-admin/blockchain', label: 'Blockchain V3', icon: <Blocks className="h-4 w-4" /> },
    { to: '/super-admin/monitoring', label: 'Monitoring', icon: <Activity className="h-4 w-4" /> },
    { to: '/super-admin/credential-types', label: 'Credential Types', icon: <Layers className="h-4 w-4" /> },
    { to: '/super-admin/templates', label: 'Templates', icon: <LayoutTemplate className="h-4 w-4" /> },
    { to: '/super-admin/audit-logs', label: 'Audit Logs', icon: <ScrollText className="h-4 w-4" /> },
    { to: '/super-admin/settings', label: 'Settings', icon: <Settings className="h-4 w-4" /> },
  ],
  INSTITUTION_ADMIN: [
    { to: '/institution/dashboard', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
    { to: '/institution/students', label: 'Students', icon: <Users className="h-4 w-4" /> },
    { to: '/institution/issuers', label: 'Issuers', icon: <UserCheck className="h-4 w-4" /> },
    { to: '/institution/credential-types', label: 'Credential Types', icon: <Layers className="h-4 w-4" /> },
    { to: '/institution/templates', label: 'Templates', icon: <LayoutTemplate className="h-4 w-4" /> },
    { to: '/institution/schemas', label: 'Schemas', icon: <Braces className="h-4 w-4" /> },
    { to: '/institution/certificates/issue', label: 'Issue Credential', icon: <FilePlus2 className="h-4 w-4" /> },
    { to: '/institution/bulk-issuance', label: 'Bulk Issuance', icon: <FileSpreadsheet className="h-4 w-4" /> },
    { to: '/institution/batches', label: 'Batches', icon: <Layers className="h-4 w-4" /> },
    { to: '/institution/blockchain', label: 'Blockchain', icon: <Blocks className="h-4 w-4" /> },
    { to: '/institution/certificates', label: 'Credentials', icon: <FileCheck2 className="h-4 w-4" /> },
    { to: '/institution/certificates/revoked', label: 'Revoked', icon: <Ban className="h-4 w-4" /> },
    { to: '/institution/audit-logs', label: 'Activity Logs', icon: <History className="h-4 w-4" /> },
    { to: '/institution/settings', label: 'Institution Settings', icon: <Settings className="h-4 w-4" /> },
  ],
  AUTHORIZED_ISSUER: [
    { to: '/issuer/dashboard', label: 'Issuer & Wallet', icon: <LayoutDashboard className="h-4 w-4" /> },
    { to: '/issuer/issue', label: 'Issue Credential', icon: <FilePlus2 className="h-4 w-4" /> },
    { to: '/issuer/bulk-issuance', label: 'Bulk Upload', icon: <FileSpreadsheet className="h-4 w-4" /> },
    { to: '/issuer/batches', label: 'My Batches', icon: <Layers className="h-4 w-4" /> },
    { to: '/issuer/certificates', label: 'Issuance History', icon: <FileCheck2 className="h-4 w-4" /> },
  ],
  STUDENT: [
    { to: '/student/dashboard', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
    { to: '/student/certificates', label: 'Certificate Wallet', icon: <Wallet className="h-4 w-4" /> },
    { to: '/student/consent-vc', label: 'VC & Consent', icon: <Share2 className="h-4 w-4" /> },
    { to: '/student/profile', label: 'Profile', icon: <UserCircle className="h-4 w-4" /> },
  ],
  EMPLOYER: [
    { to: '/employer/portal', label: 'Employer Portal', icon: <Briefcase className="h-4 w-4" /> },
    { to: '/verify', label: 'Verify Credential', icon: <Shield className="h-4 w-4" /> },
  ],
};

export default function DashboardLayout({ role }: DashboardLayoutProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    try {
      await authService.logout();
    } catch {
      localStorage.removeItem('access_token');
    }
    queryClient.clear();
    toast.success('Signed out');
    navigate('/login', { replace: true });
  };

  const navItems = navByRole[role];

  const SidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b p-5">
        <Link to="/" className="flex items-center gap-2">
          <Shield className="h-6 w-6 text-certichain-600" />
          <div>
            <p className="text-base font-bold text-foreground leading-none">CertiChain V2</p>
            <p className="mt-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              {role.replace('_', ' ')}
            </p>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden text-muted-foreground hover:text-foreground"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 p-3 overflow-y-auto">
        {navItems.map(item => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to.endsWith('dashboard') || item.to.endsWith('certificates') || item.to.endsWith('institutions')}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-certichain-50 text-certichain-700 border border-certichain-200'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              }`
            }
          >
            {item.icon}
            {item.label}
          </NavLink>
        ))}
      </nav>

      <div className="border-t p-4">
        <div className="mb-3 rounded-lg bg-muted/50 px-3 py-2">
          <p className="truncate text-sm font-medium text-foreground">{user?.name ?? 'User'}</p>
          <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r bg-card lg:block">{SidebarContent}</aside>

      {/* Mobile Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/40" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-64 bg-card shadow-xl">{SidebarContent}</aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex items-center justify-between border-b bg-card px-4 py-3 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-md p-1.5 text-muted-foreground hover:bg-muted"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="font-bold text-certichain-600">CertiChain V2</span>
          <Link to="/verify" className="text-xs font-medium text-certichain-600">
            Verify
          </Link>
        </header>
        <main className="flex-1 overflow-y-auto p-6 md:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
