import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Database, ShieldAlert } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { isSupabaseConfigured } from '@/lib/supabase';
import { SupabaseMissing } from './ConfigNotice';
import { ButtonLink, Spinner } from './ui';

const SETUP_SQL = 'https://raw.githubusercontent.com/Dave101101/hairvision/main/supabase/setup.sql';

export function DatabaseNotReady({ error }: { error: string }) {
  return (
    <div className="mx-auto grid min-h-[60vh] max-w-lg place-items-center p-6">
      <div className="card p-6">
        <Database className="mb-3 size-8 text-accent" />
        <h1 className="text-2xl">Database isn’t set up yet</h1>
        <p className="mt-2 text-sm text-muted">The app is connected to Supabase, but the HairVision tables couldn’t be read. Run the setup SQL once in the Supabase SQL Editor, then refresh.</p>
        <a href={SETUP_SQL} target="_blank" rel="noreferrer" className="mt-3 block text-sm font-semibold text-accent underline">Open setup.sql</a>
        <p className="mt-4 rounded-xl bg-surface-2 p-3 font-mono text-xs text-muted">{error}</p>
      </div>
    </div>
  );
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading, profile, dbError } = useAuth();
  const loc = useLocation();
  if (!isSupabaseConfigured) return <div className="mx-auto max-w-xl p-6"><SupabaseMissing /></div>;
  if (loading) return <div className="grid min-h-[50vh] place-items-center"><Spinner className="size-7" /></div>;
  if (!user) return <Navigate to={`/auth?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  if (dbError) return <DatabaseNotReady error={dbError} />;
  if (profile && !profile.onboarded && loc.pathname !== '/onboarding') return <Navigate to="/onboarding" replace />;
  return <>{children}</>;
}

export function RequireAdmin({ children }: { children: ReactNode }) {
  const { user, loading, isAdmin, profile, profileReady, dbError } = useAuth();
  const loc = useLocation();
  if (!isSupabaseConfigured) return <div className="mx-auto max-w-xl p-6"><SupabaseMissing /></div>;
  if (dbError) return <DatabaseNotReady error={dbError} />;
  if (loading || (user && !profileReady)) return <div className="grid min-h-screen place-items-center"><Spinner className="size-7" /></div>;
  if (user && !profile) return <DatabaseNotReady error="Your profile could not be loaded." />;
  if (!user) return <Navigate to={`/auth?next=${encodeURIComponent(loc.pathname)}`} replace />;
  if (!isAdmin) {
    const sql = `insert into public.user_roles (user_id, role)\nselect id, 'admin' from auth.users where email = '${user.email}'\non conflict do nothing;`;
    return (
      <div className="grid min-h-screen place-items-center p-6">
        <div className="card max-w-lg p-6 text-center">
          <ShieldAlert className="mx-auto mb-4 size-12 text-rose" />
          <h1 className="text-3xl">Administrators only</h1>
          <p className="mx-auto mt-2 max-w-sm text-muted">You’re signed in as <b className="text-text">{user.email}</b>, which doesn’t have the admin role.</p>
          <p className="mt-4 text-left text-xs text-muted">If this is the owner account, run this once in the Supabase SQL Editor, then refresh:</p>
          <pre className="mt-2 overflow-x-auto rounded-xl bg-[#0d0b0a] p-3 text-left text-xs text-[#f3d9b1]">{sql}</pre>
          <ButtonLink to="/app" className="mt-6">Back to the studio</ButtonLink>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}
