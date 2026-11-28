import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  LayoutDashboard,
  Building2,
  FileCheck2,
  Users,
  FilePlus2,
  History,
  ScrollText,
  Settings,
  Wallet,
  LogOut,
  Shield,
  Menu,
  X,
  LayoutTemplate,
  UserCheck,
  FileSpreadsheet,
  Blocks,
  Activity,
  Briefcase,
  Share2,
  Bell,
  CheckCheck,
  GraduationCap,
  FileWarning,
  ClipboardCheck,
  FolderTree,
  Webhook,
  ShieldAlert,
  RefreshCw,
} from 'lucide-react';
import type { UserRole } from '@certichain/shared-types';
import { useAuth } from '@/hooks/useAuth';
import { authService } from '@/services/auth.service';
import { v3EnterpriseService } from '@/services/v3-enterprise.service';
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
    { to: '/super-admin/dashboard', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" /> },
    { to: '/super-admin/institutions', label: 'Institutions', icon: <Building2 className="h-4 w-4" /> },
    { to: '/super-admin/issuers', label: 'Users & Roles', icon: <UserCheck className="h-4 w-4" /> },
    { to: '/super-admin/blockchain', label: 'Blockchain Monitor', icon: <Blocks className="h-4 w-4" /> },
    { to: '/super-admin/reconciliation', label: 'Reconciliation', icon: <RefreshCw className="h-4 w-4" /> },
    { to: '/super-admin/audit-logs', label: 'Audit Logs', icon: <ScrollText className="h-4 w-4" /> },
    { to: '/super-admin/fraud-alerts', label: 'Fraud Alerts', icon: <ShieldAlert className="h-4 w-4" /> },
    { to: '/super-admin/monitoring', label: 'System Health', icon: <Activity className="h-4 w-4" /> },
    { to: '/super-admin/settings', label: 'Settings', icon: <Settings className="h-4 w-4" /> },
  ],
  INSTITUTION_ADMIN: [
    { to: '/institution/dashboard', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" /> },
    { to: '/institution/students', label: 'Students', icon: <Users className="h-4 w-4" /> },
    { to: '/institution/certificates', label: 'Credentials', icon: <FileCheck2 className="h-4 w-4" /> },
    { to: '/institution/bulk-issuance', label: 'Bulk Issuance', icon: <FileSpreadsheet className="h-4 w-4" /> },
    { to: '/institution/approvals', label: 'Approvals', icon: <ClipboardCheck className="h-4 w-4" /> },
    { to: '/institution/departments', label: 'Departments', icon: <FolderTree className="h-4 w-4" /> },
    { to: '/institution/templates', label: 'Templates', icon: <LayoutTemplate className="h-4 w-4" /> },
    { to: '/institution/issuers', label: 'Issuers', icon: <UserCheck className="h-4 w-4" /> },
    { to: '/institution/integrations', label: 'Integrations', icon: <Webhook className="h-4 w-4" /> },
    { to: '/institution/settings', label: 'Settings', icon: <Settings className="h-4 w-4" /> },
  ],
  AUTHORIZED_ISSUER: [
    { to: '/issuer/dashboard', label: 'Overview & Wallet', icon: <LayoutDashboard className="h-4 w-4" /> },
    { to: '/issuer/issue', label: 'Issue Credential', icon: <FilePlus2 className="h-4 w-4" /> },
    { to: '/issuer/bulk-issuance', label: 'Bulk Upload', icon: <FileSpreadsheet className="h-4 w-4" /> },
    { to: '/issuer/batches', label: 'My Batches', icon: <ClipboardCheck className="h-4 w-4" /> },
    { to: '/issuer/certificates', label: 'Issuance History', icon: <FileCheck2 className="h-4 w-4" /> },
  ],
  STUDENT: [
    { to: '/student/dashboard', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" /> },
    { to: '/student/certificates', label: 'My Credentials', icon: <Wallet className="h-4 w-4" /> },
    { to: '/student/portfolio', label: 'Academic Portfolio', icon: <GraduationCap className="h-4 w-4" /> },
    { to: '/student/consent-vc', label: 'Share Credentials', icon: <Share2 className="h-4 w-4" /> },
    { to: '/student/corrections', label: 'Correction Requests', icon: <FileWarning className="h-4 w-4" /> },
    { to: '/student/activity', label: 'Activity History', icon: <History className="h-4 w-4" /> },
    { to: '/student/profile', label: 'Settings', icon: <Settings className="h-4 w-4" /> },
  ],
  EMPLOYER: [
    { to: '/employer/portal', label: 'Employer Portal', icon: <Briefcase className="h-4 w-4" /> },
    { to: '/verify', label: 'Verify Credential', icon: <Shield className="h-4 w-4" /> },
  ],
};

export default function DashboardLayout({ role }: DashboardLayoutProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const { data: notifData } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => v3EnterpriseService.listNotifications(false),
    staleTime: 60_000,
  });

  const markReadMutation = useMutation({
    mutationFn: v3EnterpriseService.markNotificationRead,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const markAllMutation = useMutation({
    mutationFn: v3EnterpriseService.markAllNotificationsRead,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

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
  const currentNav = navItems.find(n => location.pathname.startsWith(n.to));

  const SidebarContent = (
    <div className="flex h-full flex-col bg-[#17365D] text-white">
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#2878C8]">
            <Shield className="h-4 w-4 text-white" />
          </div>
          <div>
            <p className="text-sm font-semibold tracking-tight text-white leading-none">
              CertiChain V3
            </p>
            <p className="mt-1 text-[10px] font-medium uppercase tracking-wider text-slate-300">
              {role.replace(/_/g, ' ')}
            </p>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden text-slate-300 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-0.5 px-3 py-4 overflow-y-auto">
        {navItems.map(item => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to.endsWith('dashboard') || item.to.endsWith('certificates') || item.to.endsWith('institutions')}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-[#2878C8] text-white shadow-xs'
                  : 'text-slate-200 hover:bg-white/10 hover:text-white'
              }`
            }
          >
            {item.icon}
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-white/10 p-4">
        <div className="mb-3 rounded-md bg-white/10 px-3 py-2">
          <p className="truncate text-xs font-semibold text-white">{user?.name ?? 'User'}</p>
          <p className="truncate text-[11px] text-slate-300">{user?.email}</p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-md border border-white/20 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10 hover:text-white transition-colors"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen bg-[#F3F6FA] text-[#1E293B]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">{SidebarContent}</aside>

      {/* Mobile Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/40" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-64 shadow-xl">{SidebarContent}</aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex items-center justify-between border-b border-[#E2E8F0] bg-white px-4 py-3 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-md p-1.5 text-[#64748B] hover:bg-[#F3F6FA] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="text-xs text-[#64748B] flex items-center gap-1.5">
              <span className="font-medium text-[#1E293B]">CertiChain</span>
              <span>/</span>
              <span>{currentNav?.label ?? 'Workspace'}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 relative">
            <Link
              to="/verify"
              className="hidden sm:inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1E293B] hover:bg-[#F3F6FA]"
            >
              <Shield className="h-3.5 w-3.5 text-[#159B91]" />
              Public Verify
            </Link>

            <button
              type="button"
              onClick={() => setNotifOpen(v => !v)}
              className="relative rounded-md border border-[#E2E8F0] bg-white p-1.5 text-[#64748B] hover:bg-[#F3F6FA] hover:text-[#1E293B]"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {(notifData?.unreadCount ?? 0) > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#DC2626] px-1 text-[10px] font-bold text-white">
                  {notifData?.unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 top-10 z-40 w-80 rounded-lg border border-[#E2E8F0] bg-white shadow-lg">
                <div className="flex items-center justify-between border-b border-[#E2E8F0] px-3 py-2.5">
                  <span className="text-xs font-semibold text-[#1E293B]">Notifications</span>
                  <button
                    type="button"
                    onClick={() => markAllMutation.mutate()}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2878C8] hover:underline"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    Mark all read
                  </button>
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-[#E2E8F0]">
                  {!notifData?.items.length ? (
                    <p className="p-4 text-center text-xs text-[#64748B]">No notifications yet.</p>
                  ) : (
                    notifData.items.map(n => (
                      <div
                        key={n.id}
                        onClick={() => {
                          if (!n.readAt) markReadMutation.mutate(n.id);
                          if (n.link) {
                            setNotifOpen(false);
                            navigate(n.link);
                          }
                        }}
                        className={`cursor-pointer px-3 py-2.5 text-xs hover:bg-[#F3F6FA] ${
                          !n.readAt ? 'bg-blue-50/40' : ''
                        }`}
                      >
                        <p className="font-semibold text-[#1E293B]">{n.title}</p>
                        <p className="mt-0.5 text-[#64748B]">{n.message}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-6 md:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
