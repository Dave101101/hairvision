import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type { Profile } from '@/lib/types';

interface AuthState {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  isAdmin: boolean;
  loading: boolean;
  profileReady: boolean;
  /** Set when the profile/roles tables can't be read (usually: setup SQL not run yet). */
  dbError: string | null;
  refreshProfile: () => Promise<void>;
  updateProfile: (patch: Partial<Profile>) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [dbError, setDbError] = useState<string | null>(null);

  const [profileReady, setProfileReady] = useState(false);

  const loadProfile = useCallback(async (uid: string | undefined) => {
    if (!uid) {
      setProfile(null);
      setIsAdmin(false);
      setDbError(null);
      setProfileReady(true);
      return;
    }
    const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Timed out after 15 seconds while reading your profile from Supabase. Check that the Supabase project is running (not paused) and refresh.')), 15000));
    try {
      const work = (async () => {
        const [{ data: p, error: pErr }, { data: roles, error: rErr }] = await Promise.all([
          supabase.from('profiles').select('*').eq('id', uid).maybeSingle(),
          supabase.from('user_roles').select('role').eq('user_id', uid),
        ]);
        let prof = p as Profile | null;
        let err = pErr?.message ?? rErr?.message ?? null;
        if (!prof && !err) {
          // Trigger normally creates it; create defensively for users that pre-date the trigger.
          const { data: created, error: cErr } = await supabase.from('profiles').insert({ id: uid }).select('*').single();
          prof = created as Profile | null;
          err = cErr?.message ?? (prof ? null : 'Your profile could not be created.');
        }
        return { prof, err, admin: !!roles?.some((r) => r.role === 'admin') };
      })();
      const { prof, err, admin } = await Promise.race([work, timeout]);
      setDbError(err);
      setProfile(prof);
      setIsAdmin(admin);
    } catch (e) {
      setDbError((e as Error).message || 'Could not reach the database.');
    } finally {
      setProfileReady(true);
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    supabase.auth.getSession()
      .then(async ({ data }) => {
        setSession(data.session);
        await loadProfile(data.session?.user.id);
      })
      .catch((e) => setDbError((e as Error).message))
      .finally(() => setLoading(false));
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION') return;
      // defer to avoid deadlocks inside the auth callback
      setTimeout(() => { setProfileReady(false); loadProfile(s?.user.id); }, 0);
    });
    return () => sub.subscription.unsubscribe();
  }, [loadProfile]);

  const refreshProfile = useCallback(() => loadProfile(session?.user.id), [loadProfile, session]);

  const updateProfile = useCallback(async (patch: Partial<Profile>) => {
    if (!session) return { error: 'Not signed in' };
    const { data, error } = await supabase.from('profiles').update(patch).eq('id', session.user.id).select('*').single();
    if (error) return { error: error.message };
    setProfile(data as Profile);
    return { error: null };
  }, [session]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setProfile(null);
    setIsAdmin(false);
  }, []);

  return (
    <Ctx.Provider value={{ session, user: session?.user ?? null, profile, isAdmin, loading, profileReady, dbError, refreshProfile, updateProfile, signOut }}>
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth outside AuthProvider');
  return v;
}
