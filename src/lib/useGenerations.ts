import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';
import type { Generation } from './types';
import { useAuth } from '@/context/AuthContext';

export type GenerationWithUrls = Generation & { resultUrl?: string | null; originalUrl?: string | null };

export function useGenerations(limit = 60) {
  const { user } = useAuth();
  const [items, setItems] = useState<GenerationWithUrls[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!user) { setItems([]); setLoading(false); return; }
    setLoading(true);
    const { data } = await supabase.from('generations').select('*, hairstyles(name, slug)').eq('user_id', user.id)
      .eq('status', 'succeeded').order('created_at', { ascending: false }).limit(limit);
    const rows = (data ?? []) as Generation[];
    const resPaths = rows.map((r) => r.result_path).filter(Boolean) as string[];
    const origPaths = rows.map((r) => r.original_path).filter(Boolean) as string[];
    const [res, orig] = await Promise.all([
      resPaths.length ? supabase.storage.from('generations').createSignedUrls(resPaths, 3600) : Promise.resolve({ data: [] }),
      origPaths.length ? supabase.storage.from('originals').createSignedUrls(origPaths, 3600) : Promise.resolve({ data: [] }),
    ]);
    const r = new Map((res.data ?? []).map((x) => [x.path, x.signedUrl]));
    const o = new Map((orig.data ?? []).map((x) => [x.path, x.signedUrl]));
    setItems(rows.map((g) => ({ ...g, resultUrl: g.result_path ? r.get(g.result_path) : null, originalUrl: g.original_path ? o.get(g.original_path) : null })));
    setLoading(false);
  }, [user, limit]);

  useEffect(() => { load(); }, [load]);

  const remove = useCallback(async (g: Generation) => {
    if (g.result_path) await supabase.storage.from('generations').remove([g.result_path]);
    if (g.original_path) await supabase.storage.from('originals').remove([g.original_path]);
    const { error } = await supabase.from('generations').delete().eq('id', g.id);
    if (!error) setItems((xs) => xs.filter((x) => x.id !== g.id));
    return { error: error?.message ?? null };
  }, []);

  return { items, loading, reload: load, remove };
}
