import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import localCatalog from '@/data/catalog.json';
import type { Category, FaceScan, Favourite, GenerationLimits, Hairstyle, WatermarkSettings } from '@/lib/types';
import { DEFAULT_WATERMARK } from '@/lib/types';
import { useAuth } from './AuthContext';

interface AppData {
  categories: Category[];
  hairstyles: Hairstyle[];
  catalogSource: 'database' | 'offline';
  catalogLoading: boolean;
  reloadCatalog: () => Promise<void>;
  favourites: Favourite[];
  isFavourite: (id: string) => boolean;
  toggleFavourite: (id: string, collection?: string) => Promise<{ error: string | null; added?: boolean }>;
  setFavouriteCollection: (id: string, collection: string) => Promise<void>;
  latestScan: FaceScan | null;
  saveScan: (scan: FaceScan) => Promise<{ error: string | null }>;
  watermark: WatermarkSettings;
  limits: GenerationLimits | null;
  reloadSettings: () => Promise<void>;
  credits: number | null;
  billingEnabled: boolean;
  refreshCredits: () => Promise<void>;
  setCredits: (n: number) => void;
  /** The photo currently loaded into the studio. In memory only — never persisted. */
  photo: string | null;
  setPhoto: (dataUrl: string | null) => void;
}

const Ctx = createContext<AppData | null>(null);

export function AppDataProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [categories, setCategories] = useState<Category[]>(localCatalog.categories as Category[]);
  const [hairstyles, setHairstyles] = useState<Hairstyle[]>(localCatalog.hairstyles as Hairstyle[]);
  const [catalogSource, setCatalogSource] = useState<'database' | 'offline'>('offline');
  const [catalogLoading, setCatalogLoading] = useState(isSupabaseConfigured);
  const [favourites, setFavourites] = useState<Favourite[]>([]);
  const [latestScan, setLatestScan] = useState<FaceScan | null>(() => {
    try { return JSON.parse(sessionStorage.getItem('hv-scan') ?? 'null'); } catch { return null; }
  });
  const [watermark, setWatermark] = useState<WatermarkSettings>(DEFAULT_WATERMARK);
  const [limits, setLimits] = useState<GenerationLimits | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [credits, setCredits] = useState<number | null>(null);
  const [billingEnabled, setBillingEnabled] = useState(false);

  const refreshCredits = useCallback(async () => {
    if (!user) { setCredits(null); return; }
    const { data } = await supabase.from('wallets').select('balance').eq('user_id', user.id).maybeSingle();
    setCredits(data?.balance ?? 0);
  }, [user]);
  useEffect(() => { refreshCredits(); }, [refreshCredits]);

  const reloadCatalog = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    setCatalogLoading(true);
    const [c, h] = await Promise.all([
      supabase.from('hairstyle_categories').select('*').order('sort_order'),
      supabase.from('hairstyles').select('*').eq('is_active', true).order('popularity', { ascending: false }).limit(1000),
    ]);
    if (!c.error && !h.error && h.data && h.data.length > 0) {
      setCategories(c.data as Category[]);
      setHairstyles(h.data as Hairstyle[]);
      setCatalogSource('database');
    }
    setCatalogLoading(false);
  }, []);

  const reloadSettings = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    const { data } = await supabase.from('app_settings').select('key, value');
    for (const row of data ?? []) {
      if (row.key === 'watermark') setWatermark({ ...DEFAULT_WATERMARK, ...(row.value as object) });
      if (row.key === 'generation_limits') setLimits(row.value as GenerationLimits);
      if (row.key === 'billing') setBillingEnabled(!!(row.value as { enabled?: boolean })?.enabled);
    }
  }, []);

  useEffect(() => { reloadCatalog(); reloadSettings(); }, [reloadCatalog, reloadSettings]);

  useEffect(() => {
    if (!user) { setFavourites([]); return; }
    supabase.from('favourites').select('*').eq('user_id', user.id).then(({ data }) => setFavourites((data as Favourite[]) ?? []));
    supabase.from('face_scans').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(1).maybeSingle()
      .then(({ data }) => { if (data) setLatestScan(data as FaceScan); });
  }, [user]);

  const isFavourite = useCallback((id: string) => favourites.some((f) => f.hairstyle_id === id), [favourites]);

  const toggleFavourite = useCallback(async (id: string, collection = 'Saved') => {
    if (!user) return { error: 'Sign in to save favourites.' };
    if (id.startsWith('local-')) return { error: 'Favourites need the database catalogue. Ask the admin to run the seed migration.' };
    if (favourites.some((f) => f.hairstyle_id === id)) {
      const { error } = await supabase.from('favourites').delete().eq('user_id', user.id).eq('hairstyle_id', id);
      if (error) return { error: error.message };
      setFavourites((f) => f.filter((x) => x.hairstyle_id !== id));
      return { error: null, added: false };
    }
    const { data, error } = await supabase.from('favourites').insert({ user_id: user.id, hairstyle_id: id, collection }).select('*').single();
    if (error) return { error: error.message };
    setFavourites((f) => [...f, data as Favourite]);
    return { error: null, added: true };
  }, [user, favourites]);

  const setFavouriteCollection = useCallback(async (id: string, collection: string) => {
    if (!user) return;
    await supabase.from('favourites').update({ collection }).eq('user_id', user.id).eq('hairstyle_id', id);
    setFavourites((f) => f.map((x) => (x.hairstyle_id === id ? { ...x, collection } : x)));
  }, [user]);

  const saveScan = useCallback(async (scan: FaceScan) => {
    setLatestScan(scan);
    try { sessionStorage.setItem('hv-scan', JSON.stringify(scan)); } catch { /* ignore */ }
    if (!user) return { error: null };
    const { data, error } = await supabase.from('face_scans').insert({
      user_id: user.id, face_shape: scan.face_shape, confidence: Number(scan.confidence.toFixed(3)), measurements: scan.measurements,
    }).select('*').single();
    if (data) setLatestScan(data as FaceScan);
    return { error: error?.message ?? null };
  }, [user]);

  const value = useMemo(() => ({
    categories, hairstyles, catalogSource, catalogLoading, reloadCatalog, favourites, isFavourite, toggleFavourite, setFavouriteCollection,
    latestScan, saveScan, watermark, limits, reloadSettings, photo, setPhoto, credits, billingEnabled, refreshCredits, setCredits,
  }), [credits, billingEnabled, refreshCredits, categories, hairstyles, catalogSource, catalogLoading, reloadCatalog, favourites, isFavourite, toggleFavourite, setFavouriteCollection, latestScan, saveScan, watermark, limits, reloadSettings, photo]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAppData() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAppData outside provider');
  return v;
}
