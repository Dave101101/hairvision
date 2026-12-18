import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, LogOut, Save, ShieldCheck, Trash2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { supabase } from '@/lib/supabase';
import { Button, PageHeader, Segmented, Toggle } from '@/components/ui';
import { Modal } from '@/components/Modal';
import { dataUrlToBlob, fileToImage, resizeToDataUrl } from '@/lib/image';
import type { CatalogPref, HairLength, HairTexture, Maintenance, Preferences } from '@/lib/types';
import { cn } from '@/lib/cn';

export default function Settings() {
  const { profile, user, updateProfile, signOut } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [name, setName] = useState(profile?.display_name ?? '');
  const [catalog, setCatalog] = useState<CatalogPref>(profile?.catalog_preference ?? 'all');
  const [prefs, setPrefs] = useState<Preferences>(profile?.preferences ?? {});
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [usage, setUsage] = useState<{ today: number; month: number; limits: { daily_per_user: number; monthly_per_user: number } } | null>(null);
  const [saving, setSaving] = useState(false);
  const [wipe, setWipe] = useState(false);
  const [wiping, setWiping] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (profile?.avatar_path) supabase.storage.from('avatars').createSignedUrl(profile.avatar_path, 3600).then(({ data }) => setAvatarUrl(data?.signedUrl ?? null));
    supabase.rpc('my_usage').then(({ data }) => data && setUsage(data));
  }, [profile?.avatar_path]);

  const toggleArr = (key: 'lengths' | 'maintenance', v: string) => setPrefs((p) => { const cur = (p[key] as string[] | undefined) ?? []; return { ...p, [key]: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v] }; });

  const save = async () => {
    setSaving(true);
    const { error } = await updateProfile({ display_name: name || null, catalog_preference: catalog, preferences: prefs });
    setSaving(false);
    toast(error ?? 'Profile saved', error ? 'error' : 'success');
  };

  const uploadAvatar = async (f?: File) => {
    if (!f || !user) return;
    try {
      const data = resizeToDataUrl(await fileToImage(f) as HTMLImageElement & { width: number; height: number }, 512, 'image/jpeg', 0.88);
      const path = `${user.id}/avatar.jpg`;
      const { error } = await supabase.storage.from('avatars').upload(path, await dataUrlToBlob(data), { upsert: true, contentType: 'image/jpeg' });
      if (error) throw error;
      await updateProfile({ avatar_path: path });
      setAvatarUrl(data);
      toast('Profile photo updated', 'success');
    } catch (e) { toast((e as Error).message, 'error'); }
  };

  const removeAvatar = async () => {
    if (!profile?.avatar_path) return;
    await supabase.storage.from('avatars').remove([profile.avatar_path]);
    await updateProfile({ avatar_path: null });
    setAvatarUrl(null);
    toast('Profile photo removed', 'success');
  };

  const wipeAll = async () => {
    if (!user) return;
    setWiping(true);
    try {
      for (const bucket of ['generations', 'originals', 'avatars']) {
        // list + remove in pages of 100
        for (;;) {
          const { data } = await supabase.storage.from(bucket).list(user.id, { limit: 100 });
          if (!data?.length) break;
          await supabase.storage.from(bucket).remove(data.map((o) => `${user.id}/${o.name}`));
          if (data.length < 100) break;
        }
      }
      const { error } = await supabase.rpc('delete_my_data');
      if (error) throw error;
      try { sessionStorage.clear(); } catch { /* ignore */ }
      toast('All your photos, scans, favourites and history were deleted.', 'success');
      setWipe(false);
      window.location.reload();
    } catch (e) { toast((e as Error).message, 'error'); } finally { setWiping(false); }
  };

  if (!profile || !user) return null;
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow="Account" title="Profile settings" />
      <div className="space-y-5">
        <section className="card p-6">
          <h2 className="mb-4 text-xl">Profile</h2>
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <div className="relative">
              <button onClick={() => fileRef.current?.click()} className="grid size-24 place-items-center overflow-hidden rounded-full bg-surface-2 ring-1 ring-line" aria-label="Change profile photo">
                {avatarUrl ? <img src={avatarUrl} alt="Profile" className="size-full object-cover" /> : <Camera className="size-6 text-muted" />}
              </button>
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => uploadAvatar(e.target.files?.[0])} />
            </div>
            <div className="flex-1 space-y-3">
              <label className="block"><span className="label">Display name</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} /></label>
              <p className="text-xs text-muted">{user.email}{avatarUrl && <> · <button onClick={removeAvatar} className="underline">Remove photo</button></>}</p>
            </div>
          </div>
        </section>

        <section className="card space-y-5 p-6">
          <h2 className="text-xl">Hairstyle preferences</h2>
          <div><p className="label">Default catalogue</p><Segmented value={catalog} onChange={setCatalog} options={[{ value: 'all', label: 'Everything' }, { value: 'men', label: "Men's" }, { value: 'women', label: "Women's" }]} /></div>
          <div><p className="label">Natural hair texture</p><div className="flex flex-wrap gap-2">{(['straight', 'wavy', 'curly', 'coily'] as HairTexture[]).map((t) => <Pill key={t} active={prefs.natural_texture === t} onClick={() => setPrefs((p) => ({ ...p, natural_texture: p.natural_texture === t ? undefined : t }))}>{t}</Pill>)}</div></div>
          <div><p className="label">Preferred lengths</p><div className="flex flex-wrap gap-2">{(['short', 'medium', 'long', 'very_long'] as HairLength[]).map((l) => <Pill key={l} active={!!prefs.lengths?.includes(l)} onClick={() => toggleArr('lengths', l)}>{l.replace('_', ' ')}</Pill>)}</div></div>
          <div><p className="label">Maintenance</p><div className="flex flex-wrap gap-2">{(['low', 'medium', 'high'] as Maintenance[]).map((m) => <Pill key={m} active={!!prefs.maintenance?.includes(m)} onClick={() => toggleArr('maintenance', m)}>{m}</Pill>)}</div></div>
          <Button onClick={save} loading={saving} icon={<Save className="size-4" />}>Save changes</Button>
        </section>

        <section className="card space-y-5 p-6">
          <h2 className="flex items-center gap-2 text-xl"><ShieldCheck className="size-5 text-accent" />Privacy</h2>
          <Toggle checked={profile.face_consent} onChange={async (v) => { const { error } = await updateProfile({ face_consent: v, face_consent_at: v ? new Date().toISOString() : null }); toast(error ?? (v ? 'Consent given' : 'Consent withdrawn — you’ll be asked again before processing photos'), error ? 'error' : 'success'); }}
            label="Photo processing consent" description="Required to send photos to the AI provider for transformations. Withdraw anytime." />
          <Toggle checked={profile.keep_originals} onChange={async (v) => { const { error } = await updateProfile({ keep_originals: v }); toast(error ?? (v ? 'Originals will be kept for future generations' : 'Originals will no longer be kept'), error ? 'error' : 'success'); }}
            label="Keep originals" description="Store the photo you upload (privately) so History can show before & after. Off by default." />
          {usage && <p className="rounded-2xl bg-surface-2 p-4 text-sm text-muted">Usage: <b className="text-text">{usage.today}</b>/{usage.limits?.daily_per_user ?? '—'} today · <b className="text-text">{usage.month}</b>/{usage.limits?.monthly_per_user ?? '—'} this month</p>}
        </section>

        <section className="card flex flex-col gap-3 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div><h2 className="text-xl">Your data</h2><p className="text-sm text-muted">Permanently delete all generated images, originals, scans and favourites.</p></div>
          <div className="flex gap-2">
            <Button variant="secondary" icon={<LogOut className="size-4" />} onClick={async () => { await signOut(); navigate('/'); }}>Sign out</Button>
            <Button variant="danger" icon={<Trash2 className="size-4" />} onClick={() => setWipe(true)}>Delete my data</Button>
          </div>
        </section>
      </div>

      <Modal open={wipe} onClose={() => setWipe(false)} title="Delete all your data?">
        <p className="text-sm text-muted">This permanently removes every generated image, stored original, profile photo, face scan and favourite. Your login stays so you can start fresh. To close your account entirely, email <a href="mailto:hairvisionsupport@gmail.com" className="font-semibold text-accent underline break-all">hairvisionsupport@gmail.com</a>.</p>
        <div className="mt-6 flex justify-end gap-2"><Button variant="ghost" onClick={() => setWipe(false)}>Cancel</Button><Button variant="danger" loading={wiping} onClick={wipeAll}>Delete everything</Button></div>
      </Modal>
    </div>
  );
}

function Pill({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button onClick={onClick} aria-pressed={active} className={cn('rounded-full border px-4 py-1.5 text-sm font-semibold capitalize', active ? 'border-transparent bg-text text-bg' : 'border-line text-muted hover:text-text')}>{children}</button>;
}
