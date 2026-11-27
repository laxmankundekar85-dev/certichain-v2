import { Navigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import type { UserRole } from '@certichain/shared-types';

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles: UserRole[];
}

export default function ProtectedRoute({ children, allowedRoles }: ProtectedRouteProps) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-certichain-500" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!allowedRoles.includes(user.role)) {
    // Redirect to the correct dashboard based on role
    const roleRedirects: Record<UserRole, string> = {
      SUPER_ADMIN: '/super-admin/dashboard',
      INSTITUTION_ADMIN: '/institution/dashboard',
      AUTHORIZED_ISSUER: '/issuer/dashboard',
      STUDENT: '/student/dashboard',
      EMPLOYER: '/employer/portal',
    };
    return <Navigate to={roleRedirects[user.role]} replace />;
  }

  return <>{children}</>;
}

