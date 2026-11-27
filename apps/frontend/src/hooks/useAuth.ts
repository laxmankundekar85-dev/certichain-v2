import { useQuery } from '@tanstack/react-query';
import { authService } from '@/services/auth.service';

/**
 * useAuth — returns current user from /api/auth/me
 * Uses TanStack Query for caching. Retries are disabled so that
 * a 401 immediately clears the loading state.
 */
export function useAuth() {
  const {
    data: user,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: authService.getMe,
    retry: false,
    staleTime: 1000 * 60 * 10, // 10 minutes
  });

  return {
    user: user ?? null,
    isLoading,
    isAuthenticated: !!user,
    error,
  };
}

