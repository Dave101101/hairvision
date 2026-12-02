import { createClient, SupabaseClient } from '@supabase/supabase-js';

const env = import.meta.env;
// Accept our own VITE_* names or the ones the Vercel Supabase integration creates.
const url = (env.VITE_SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL) as string | undefined;
export const SUPABASE_ANON_KEY = (env.VITE_SUPABASE_ANON_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY || env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) as string | undefined;
const anon = SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(url && anon && !url.includes('YOUR-PROJECT'));

// When env vars are missing we still create a client pointing at a dummy URL so imports
// don't crash; every screen that needs the backend checks `isSupabaseConfigured` first.
export const supabase: SupabaseClient = createClient(url || 'https://not-configured.supabase.co', anon || 'not-configured', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

export const FUNCTIONS_URL = `${url}/functions/v1`;
