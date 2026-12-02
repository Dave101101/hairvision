import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { isSupabaseConfigured } from '@/lib/supabase';
import { SupabaseMissing } from './ConfigNotice';
import { ButtonLink, Spinner } from './ui';

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading, profile } = useAuth();
  const loc = useLocation();
  if (!isSupabaseConfigured) return <div className="mx-auto max-w-xl p-6"><SupabaseMissing /></div>;
  if (loading) return <div className="grid min-h-[50vh] place-items-center"><Spinner className="size-7" /></div>;
  if (!user) return <Navigate to={`/auth?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  if (profile && !profile.onboarded && loc.pathname !== '/onboarding') return <Navigate to="/onboarding" replace />;
  return <>{children}</>;
}

export function RequireAdmin({ children }: { children: ReactNode }) {
  const { user, loading, isAdmin, profile } = useAuth();
  const loc = useLocation();
  if (!isSupabaseConfigured) return <div className="mx-auto max-w-xl p-6"><SupabaseMissing /></div>;
  if (loading || (user && !profile)) return <div className="grid min-h-screen place-items-center"><Spinner className="size-7" /></div>;
  if (!user) return <Navigate to={`/auth?next=${encodeURIComponent(loc.pathname)}`} replace />;
  if (!isAdmin) {
    return (
      <div className="grid min-h-screen place-items-center p-6 text-center">
        <div>
          <ShieldAlert className="mx-auto mb-4 size-12 text-rose" />
          <h1 className="text-3xl">Administrators only</h1>
          <p className="mx-auto mt-2 max-w-sm text-muted">Your account doesn’t have access to the admin dashboard.</p>
          <ButtonLink to="/app" className="mt-6">Back to the studio</ButtonLink>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}
