import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Mail, KeyRound, User } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { Button, Segmented } from '@/components/ui';
import { SupabaseMissing } from '@/components/ConfigNotice';

type Mode = 'signin' | 'signup' | 'reset' | 'update';

export default function Auth() {
  const [params] = useSearchParams();
  const [mode, setMode] = useState<Mode>((params.get('mode') as Mode) ?? 'signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const next = params.get('next') || '/app';

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => { if (event === 'PASSWORD_RECOVERY') setMode('update'); });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (user && profile && mode !== 'update') navigate(profile.onboarded ? next : '/onboarding', { replace: true });
  }, [user, profile, mode, navigate, next]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null); setMessage(null);
    try {
      if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { display_name: name }, emailRedirectTo: `${location.origin}/onboarding` } });
        if (error) throw error;
        if (!data.session) setMessage('Check your inbox to confirm your email, then sign in.');
      } else if (mode === 'reset') {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/auth?mode=update` });
        if (error) throw error;
        setMessage('If that email has an account, a reset link is on its way.');
      } else {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        setMessage('Password updated.');
        navigate('/app');
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!isSupabaseConfigured) return <div className="mx-auto max-w-lg px-4 py-16"><SupabaseMissing /></div>;

  return (
    <div className="mx-auto grid min-h-[calc(100dvh-4rem)] max-w-md place-items-center px-4 py-12">
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="w-full">
        <h1 className="text-center text-4xl font-light">
          {mode === 'signup' ? 'Create your account' : mode === 'reset' ? 'Reset password' : mode === 'update' ? 'Choose a new password' : 'Welcome back'}
        </h1>
        <p className="mt-2 text-center text-muted">{mode === 'signup' ? 'Save looks, history and recommendations.' : mode === 'signin' ? 'Sign in to your HairVision studio.' : ' '}</p>

        {(mode === 'signin' || mode === 'signup') && (
          <div className="mt-8 flex justify-center">
            <Segmented value={mode} onChange={(m) => { setMode(m); setError(null); setMessage(null); }} options={[{ value: 'signin', label: 'Sign in' }, { value: 'signup', label: 'Sign up' }]} />
          </div>
        )}

        <form onSubmit={submit} className="card mt-6 space-y-4 p-6">
          {mode === 'signup' && (
            <Field icon={<User className="size-4" />} label="Name (optional)"><input className="input pl-10" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} /></Field>
          )}
          {mode !== 'update' && (
            <Field icon={<Mail className="size-4" />} label="Email"><input className="input pl-10" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></Field>
          )}
          {mode !== 'reset' && (
            <Field icon={<KeyRound className="size-4" />} label={mode === 'update' ? 'New password' : 'Password'}>
              <input className="input pl-10" type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} />
            </Field>
          )}
          {error && <p className="rounded-xl bg-rose/10 px-3 py-2 text-sm text-rose" role="alert">{error}</p>}
          {message && <p className="rounded-xl bg-emerald-500/10 px-3 py-2 text-sm text-emerald-600 dark:text-emerald-400" role="status">{message}</p>}
          <Button type="submit" variant="gold" loading={busy} className="w-full">
            {mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : mode === 'reset' ? 'Send reset link' : 'Update password'} <ArrowRight className="size-4" />
          </Button>
          {mode === 'signin' && <button type="button" onClick={() => setMode('reset')} className="w-full text-center text-sm text-muted hover:text-text">Forgot password?</button>}
          {mode === 'reset' && <button type="button" onClick={() => setMode('signin')} className="w-full text-center text-sm text-muted hover:text-text">Back to sign in</button>}
        </form>
        <p className="mt-6 text-center text-xs text-muted">By continuing you agree to our <a href="/privacy" className="underline">privacy practices</a>.</p>
      </motion.div>
    </div>
  );
}

function Field({ label, icon, children }: { label: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <span className="relative block"><span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted">{icon}</span>{children}</span>
    </label>
  );
}
