import { createClient, SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(url && anon && !url.includes('YOUR-PROJECT'));

// When env vars are missing we still create a client pointing at a dummy URL so imports
// don't crash; every screen that needs the backend checks `isSupabaseConfigured` first.
export const supabase: SupabaseClient = createClient(url || 'https://not-configured.supabase.co', anon || 'not-configured', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

export const FUNCTIONS_URL = `${url}/functions/v1`;
