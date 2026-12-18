// Admin tool: creates a realistic AI "lookbook" photo for each hairstyle, one at a time,
// compresses it in the browser and saves it as the style's catalogue image.
import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Pause, Play, Sparkles } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { ApiError, createStylePhoto } from '@/lib/api';
import { dataUrlToBlob, loadImage, resizeToDataUrl } from '@/lib/image';
import { Button, Segmented } from '@/components/ui';
import type { Hairstyle } from '@/lib/types';

const BUCKET = 'hairstyle-images';
const COST_USD = 0.039;
const USD_TO_NGN = 1550;

/** Compresses an AI image (data URL) to WebP and uploads it. Returns the public URL. */
export async function saveAiPhoto(slug: string, dataUrl: string): Promise<string> {
  const img = await loadImage(dataUrl);
  const webp = resizeToDataUrl(img as HTMLImageElement & { width: number; height: number }, 900, 'image/webp', 0.84);
  const path = `ai-${slug}-${Date.now()}.webp`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, await dataUrlToBlob(webp), { contentType: 'image/webp', cacheControl: '31536000' });
  if (error) throw new Error('Could not save the photo: ' + error.message);
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Deletes a previous AI photo from storage (best effort; uploaded photos are left alone). */
async function removeOldAiPhoto(url: string | null) {
  const m = url?.match(/\/hairstyle-images\/(ai-[^/?]+)/);
  if (m) await supabase.storage.from(BUCKET).remove([m[1]]);
}

type Scope = 'missing' | 'ai' | 'all';
type Done = { id: string; name: string; url: string };
type Failed = { id: string; name: string; error: string };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const isAi = (h: Hairstyle) => !!h.image_url?.includes('/hairstyle-images/ai-');

export function AiPhotoBatch({ styles, onChanged }: { styles: Hairstyle[]; onChanged: () => void }) {
  const [scope, setScope] = useState<Scope>('missing');
  const [running, setRunning] = useState(false);
  const [current, setCurrent] = useState<string | null>(null);
  const [done, setDone] = useState<Done[]>([]);
  const [failed, setFailed] = useState<Failed[]>([]);
  const [fatal, setFatal] = useState<string | null>(null);
  const stopRef = useRef(false);

  const queue = useMemo(() => styles.filter((h) => (scope === 'missing' ? !h.image_url : scope === 'ai' ? !h.image_url || isAi(h) : true)), [styles, scope]);
  const [startTotal, setStartTotal] = useState(0);

  useEffect(() => () => { stopRef.current = true; }, []);

  const run = async () => {
    const work = queue.filter((h) => !done.some((d) => d.id === h.id));
    if (!work.length) return;
    stopRef.current = false;
    setFatal(null);
    setFailed([]);
    setStartTotal(done.length + work.length);
    setRunning(true);
    // Keep a phone screen awake while the batch runs (where supported).
    let lock: { release: () => Promise<void> } | null = null;
    try { lock = await (navigator as Navigator & { wakeLock?: { request: (t: string) => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request('screen') ?? null; } catch { /* not supported */ }
    try {
      for (const h of work) {
        if (stopRef.current) break;
        setCurrent(h.name);
        let attempt = 0;
        while (true) {
          try {
            const { image } = await createStylePhoto(h.id);
            const url = await saveAiPhoto(h.slug, image);
            const { error } = await supabase.from('hairstyles').update({ image_url: url }).eq('id', h.id);
            if (error) throw new Error(error.message);
            await removeOldAiPhoto(h.image_url);
            setDone((d) => [{ id: h.id, name: h.name, url }, ...d]);
            break;
          } catch (e) {
            const err = e as ApiError;
            if (['PROVIDER_NOT_CONFIGURED', 'FUNCTION_NOT_DEPLOYED', 'FORBIDDEN', 'UNAUTHENTICATED'].includes(err.code ?? '') || err.status === 503 || (err.status === 429 && !err.retryable)) {
              setFatal(err.message);
              stopRef.current = true;
              break;
            }
            // Rate limits / temporary errors: wait and retry up to twice.
            if (attempt < 2 && (err.status === 429 || err.retryable)) {
              attempt++;
              setCurrent(`${h.name} (retrying in ${attempt * 20}s…)`);
              await sleep(attempt * 20_000);
              if (stopRef.current) break;
              continue;
            }
            setFailed((f) => [...f, { id: h.id, name: h.name, error: err.message }]);
            break;
          }
        }
      }
    } finally {
      setRunning(false);
      setCurrent(null);
      lock?.release().catch(() => {});
      onChanged();
    }
  };

  const progressTotal = running || done.length ? startTotal : queue.length;
  const pct = progressTotal ? Math.round(((done.length + failed.length) / progressTotal) * 100) : 0;
  const costUsd = queue.length * COST_USD;

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted">
        Creates a realistic studio photo of a model wearing each hairstyle and uses it as the catalogue picture. Each photo takes about 10–20 seconds.
        Keep this page open until it finishes — you can stop and continue any time.
      </p>

      {!running && (
        <div className="space-y-3">
          <Segmented value={scope} onChange={(v) => { setScope(v); setDone([]); setFailed([]); }} options={[
            { value: 'missing', label: 'Without photo' },
            { value: 'ai', label: 'Redo AI photos' },
            { value: 'all', label: 'All styles' },
          ]} />
          {scope === 'all' && <p className="text-xs text-rose">“All styles” also replaces photos you uploaded yourself.</p>}
          <div className="rounded-2xl bg-surface-2 p-4 text-sm">
            <b>{queue.length}</b> style{queue.length === 1 ? '' : 's'} to do · about <b>${costUsd.toFixed(2)}</b> (≈ ₦{Math.round(costUsd * USD_TO_NGN).toLocaleString()}) on a paid AI key
            <span className="mt-1 block text-xs text-muted">Using Cloudflare’s free plan? It’s free — about 90 photos a day. If it stops, press Continue the next day.</span>
          </div>
        </div>
      )}

      {(running || done.length > 0 || failed.length > 0) && (
        <div>
          <div className="mb-2 flex items-center justify-between text-sm">
            <span className="truncate font-semibold">{running ? <>Creating: {current}</> : 'Finished'}</span>
            <span className="shrink-0 text-muted">{done.length + failed.length} / {progressTotal}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-surface-2"><div className="h-full rounded-full bg-accent transition-all" style={{ width: `${pct}%` }} /></div>
        </div>
      )}

      {fatal && <p className="flex gap-2 rounded-2xl bg-rose/10 p-3 text-sm text-rose"><AlertTriangle className="size-4 shrink-0" />{fatal}</p>}

      <div className="flex flex-wrap gap-2">
        {running
          ? <Button variant="secondary" icon={<Pause className="size-4" />} onClick={() => { stopRef.current = true; }}>Stop after this one</Button>
          : <Button variant="gold" icon={done.length ? <Play className="size-4" /> : <Sparkles className="size-4" />} disabled={!queue.filter((h) => !done.some((d) => d.id === h.id)).length} onClick={run}>
              {done.length ? 'Continue' : `Create ${queue.length} photo${queue.length === 1 ? '' : 's'}`}
            </Button>}
      </div>

      {done.length > 0 && (
        <div>
          <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><CheckCircle2 className="size-4 text-emerald-500" /> {done.length} created</p>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
            {done.slice(0, 24).map((d) => (
              <figure key={d.id} className="overflow-hidden rounded-xl bg-surface-2">
                <img src={d.url} alt={d.name} className="aspect-[4/5] w-full object-cover" />
                <figcaption className="truncate px-1.5 py-1 text-[10px] text-muted">{d.name}</figcaption>
              </figure>
            ))}
          </div>
        </div>
      )}

      {failed.length > 0 && (
        <div className="text-sm">
          <p className="mb-1 font-semibold text-rose">{failed.length} failed (press Continue to retry later)</p>
          <ul className="max-h-32 space-y-1 overflow-auto text-xs text-muted">{failed.map((f) => <li key={f.id}><b>{f.name}:</b> {f.error}</li>)}</ul>
        </div>
      )}
    </div>
  );
}
