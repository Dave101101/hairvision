import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Camera, Info, Loader2, RotateCcw, ScanFace, Sparkles, Upload, Wand2 } from 'lucide-react';
import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import { CameraView } from '@/components/CameraView';
import { useFaceConsent } from '@/components/Consent';
import { Button, PageHeader } from '@/components/ui';
import { useAppData } from '@/context/AppDataContext';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { analyseImage, preloadLandmarker, SHAPE_INFO } from '@/lib/faceAnalysis';
import { ACCEPTED_IMAGE_TYPES, fileToImage, loadImage, resizeToDataUrl } from '@/lib/image';
import { FACE_SHAPES, type FaceScan } from '@/lib/types';
import { cn } from '@/lib/cn';

type Stage = 'choose' | 'camera' | 'analysing' | 'report';

export default function Scanner() {
  const [stage, setStage] = useState<Stage>('choose');
  const [photo, setPhotoLocal] = useState<string | null>(null);
  const [scan, setScan] = useState<FaceScan | null>(null);
  const [landmarks, setLandmarks] = useState<NormalizedLandmark[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { saveScan, setPhoto } = useAppData();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const consent = useFaceConsent();
  const [slow, setSlow] = useState(false);
  useEffect(() => { preloadLandmarker(); }, []);

  const analyse = async (dataUrl: string) => {
    setPhotoLocal(dataUrl);
    setStage('analysing');
    setError(null);
    setSlow(false);
    const slowTimer = setTimeout(() => setSlow(true), 12000);
    try {
      const img = await loadImage(dataUrl);
      const res = await analyseImage(img);
      if ('error' in res) { setError(res.error ?? 'No face detected'); setStage('choose'); return; }
      const s = res.scan as FaceScan;
      setScan(s);
      setLandmarks(res.landmarks);
      setStage('report');
      const { error: saveErr } = await saveScan(s);
      if (saveErr) toast('Scan complete, but it could not be saved: ' + saveErr, 'error');
    } catch (e) {
      setError((e as Error).message.includes('too long') ? (e as Error).message : 'The face scanner could not load. Check your connection and try again. (' + (e as Error).message + ')');
      setStage('choose');
    } finally {
      clearTimeout(slowTimer);
    }
  };

  return (
    <div>
      {consent.dialog}
      <PageHeader eyebrow="AI face scanner" title="Discover your face shape" subtitle="On-device landmark detection estimates your proportions in seconds. Your photo is never uploaded during scanning." />

      {stage === 'choose' && (
        <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
          <div className="card grain relative overflow-hidden p-8">
            <div className="mx-auto grid size-40 place-items-center rounded-full border border-dashed border-accent/50">
              <ScanFace className="size-16 text-accent" strokeWidth={1.2} />
            </div>
            <h2 className="mt-6 text-center text-2xl">Scan with your camera</h2>
            <p className="mx-auto mt-2 max-w-sm text-center text-sm text-muted">We’ll guide you on lighting and position. Remove glasses and pull hair back from your face if you can.</p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              <Button variant="gold" icon={<Camera className="size-4" />} onClick={() => consent.request(() => setStage('camera'))}>Open camera</Button>
              <UploadButton onPhoto={(d) => consent.request(() => analyse(d))} />
            </div>
            {error && <p className="mx-auto mt-5 max-w-md rounded-xl bg-rose/10 px-4 py-3 text-center text-sm text-rose" role="alert">{error}</p>}
          </div>
          <div className="card space-y-4 p-6 text-sm">
            <h3 className="text-lg">For the best estimate</h3>
            {['Face the camera straight on, head level', 'Even, soft light — a window in front of you is ideal', 'Neutral expression, mouth closed', 'Only one face in the frame', 'Keep your jawline and forehead visible'].map((t) => (
              <p key={t} className="flex gap-3 text-muted"><Sparkles className="mt-0.5 size-4 shrink-0 text-accent" />{t}</p>
            ))}
            <p className="flex gap-3 rounded-2xl bg-surface-2 p-4 text-xs text-muted"><Info className="size-4 shrink-0 text-accent" />Face-shape results are estimates from 2D landmarks. Camera angle, lens distortion and hair covering the face all affect them.</p>
          </div>
        </div>
      )}

      {stage === 'camera' && (
        <div className="mx-auto max-w-2xl space-y-4">
          <CameraView onCapture={analyse} captureLabel="Capture and scan" />
          <div className="flex justify-center"><Button variant="ghost" onClick={() => setStage('choose')}>Cancel</Button></div>
        </div>
      )}

      {stage === 'analysing' && (
        <div className="mx-auto grid max-w-md place-items-center gap-4 py-20 text-center">
          {photo && <img src={photo} alt="" className="size-40 rounded-full object-cover opacity-70" />}
          <Loader2 className="size-8 animate-spin text-accent" />
          <p className="font-display text-xl">Mapping 478 facial landmarks…</p>
          <p className="text-sm text-muted">{slow ? 'Still downloading the face scanner (~13 MB, first time only). On mobile data this can take a minute or two — Wi-Fi is faster.' : 'The first scan downloads the face scanner (~13 MB). After that it’s instant.'}</p>
          {slow && <Button variant="ghost" size="sm" onClick={() => setStage('choose')}>Cancel</Button>}
        </div>
      )}

      {stage === 'report' && scan && photo && (
        <Report scan={scan} photo={photo} landmarks={landmarks} signedIn={!!user}
          onRescan={() => { setStage('choose'); setScan(null); }}
          onStudio={() => { setPhoto(photo); navigate('/app/studio'); }}
          onRecs={() => navigate('/app/recommendations')} />
      )}
    </div>
  );
}

function UploadButton({ onPhoto }: { onPhoto: (d: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const toast = useToast();
  return (
    <>
      <input ref={ref} type="file" accept={ACCEPTED_IMAGE_TYPES} className="hidden" onChange={async (e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (!f) return;
        try { const img = await fileToImage(f); onPhoto(resizeToDataUrl(img as HTMLImageElement & { width: number; height: number }, 1280)); }
        catch { toast('Could not read that image. Try a JPEG or PNG.', 'error'); }
      }} />
      <Button variant="secondary" icon={<Upload className="size-4" />} onClick={() => ref.current?.click()}>Upload a photo</Button>
    </>
  );
}

function Report({ scan, photo, landmarks, signedIn, onRescan, onStudio, onRecs }: { scan: FaceScan; photo: string; landmarks: NormalizedLandmark[] | null; signedIn: boolean; onRescan: () => void; onStudio: () => void; onRecs: () => void }) {
  const info = SHAPE_INFO[scan.face_shape];
  const m = scan.measurements;
  const sorted = [...FACE_SHAPES].sort((a, b) => (m.scores?.[b] ?? 0) - (m.scores?.[a] ?? 0));
  const bars: [string, number, string][] = [
    ['Face length', m.lengthToWidth, `${m.lengthToWidth.toFixed(2)}× cheekbone width`],
    ['Forehead width', m.foreheadWidth, `${Math.round(m.foreheadWidth * 100)}% of cheekbones`],
    ['Cheekbone width', 1, 'Reference (100%)'],
    ['Jaw width', m.jawWidth, `${Math.round(m.jawWidth * 100)}% of cheekbones`],
    ['Chin width', m.chinWidth, `${Math.round(m.chinWidth * 100)}% of cheekbones`],
  ];
  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
      <div className="card overflow-hidden p-2">
        <LandmarkOverlay photo={photo} landmarks={landmarks} />
      </div>
      <div className="space-y-5">
        <div className="card p-6">
          <p className="text-xs font-semibold uppercase tracking-[.2em] text-accent">Estimated face shape</p>
          <div className="mt-2 flex items-end justify-between gap-4">
            <h2 className="text-5xl font-light">{info.title}</h2>
            <span className="chip">{Math.round(scan.confidence * 100)}% relative match</span>
          </div>
          <p className="mt-3 text-muted">{info.summary}</p>
          <p className="mt-3 rounded-2xl bg-surface-2 p-4 text-sm"><span className="font-semibold">Styling idea: </span>{info.tips}</p>
        </div>
        <div className="card p-6">
          <h3 className="text-lg">Your proportions</h3>
          <div className="mt-4 space-y-3">
            {bars.map(([k, v, label]) => (
              <div key={k}>
                <div className="flex justify-between text-sm"><span className="font-semibold">{k}</span><span className="text-muted">{label}</span></div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-2"><motion.div initial={{ width: 0 }} animate={{ width: `${Math.min(100, (v / 1.7) * 100)}%` }} transition={{ duration: 1 }} className="h-full gold-bg" /></div>
              </div>
            ))}
          </div>
          <h3 className="mt-6 text-lg">Shape likelihood</h3>
          <div className="mt-3 grid grid-cols-7 items-end gap-2" style={{ height: 110 }}>
            {sorted.map((s) => (
              <div key={s} className="flex h-full flex-col items-center justify-end gap-1">
                <span className="text-[10px] font-semibold text-muted">{m.scores?.[s] ?? 0}%</span>
                <motion.div initial={{ height: 0 }} animate={{ height: `${Math.max(4, m.scores?.[s] ?? 0)}%` }} className={cn('w-full rounded-t-lg', s === scan.face_shape ? 'gold-bg' : 'bg-line')} />
                <span className="text-[10px] capitalize text-muted">{s.slice(0, 4)}</span>
              </div>
            ))}
          </div>
          <p className="mt-5 flex gap-2 text-xs text-muted"><Info className="size-4 shrink-0" />These are estimates, not definitive classifications. Many faces sit between shapes — use them as a starting point, not a rule.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="gold" icon={<Sparkles className="size-4" />} onClick={onRecs}>See recommended styles</Button>
          {signedIn && <Button variant="secondary" icon={<Wand2 className="size-4" />} onClick={onStudio}>Use this photo in the studio</Button>}
          <Button variant="ghost" icon={<RotateCcw className="size-4" />} onClick={onRescan}>Scan again</Button>
        </div>
        {!signedIn && <p className="text-sm text-muted">Sign in to save scans to your profile and generate AI transformations.</p>}
      </div>
    </motion.div>
  );
}

const OUTLINE = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109, 10];
const MEASURES: [number, number][] = [[10, 152], [54, 284], [234, 454], [172, 397]];

function LandmarkOverlay({ photo, landmarks }: { photo: string; landmarks: NormalizedLandmark[] | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let cancelled = false;
    loadImage(photo).then((img) => {
      const c = ref.current;
      if (!c || cancelled) return;
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      if (!landmarks) return;
      const P = (i: number) => [landmarks[i].x * c.width, landmarks[i].y * c.height] as const;
      const s = c.width / 600;
      ctx.fillStyle = 'rgba(243,217,177,.55)';
      landmarks.forEach((l, i) => { if (i % 3 === 0) { ctx.beginPath(); ctx.arc(l.x * c.width, l.y * c.height, 1.4 * s, 0, Math.PI * 2); ctx.fill(); } });
      ctx.strokeStyle = 'rgba(226,178,115,.9)'; ctx.lineWidth = 2 * s; ctx.beginPath();
      OUTLINE.forEach((i, k) => { const [x, y] = P(i); if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.stroke();
      ctx.setLineDash([6 * s, 5 * s]); ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 1.6 * s;
      MEASURES.forEach(([a, b]) => { const [x1, y1] = P(a); const [x2, y2] = P(b); ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); });
    });
    return () => { cancelled = true; };
  }, [photo, landmarks]);
  return <canvas ref={ref} className="block h-auto w-full rounded-[1.4rem]" aria-label="Your photo with detected facial landmarks" />;
}
