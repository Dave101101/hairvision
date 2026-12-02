import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Camera, CameraOff, Lightbulb, RefreshCw, ScanFace, SwitchCamera } from 'lucide-react';
import { assessFrame, averageBrightness, loadLandmarker, type FrameQuality } from '@/lib/faceAnalysis';
import { resizeToDataUrl } from '@/lib/image';
import { Button } from './ui';
import { cn } from '@/lib/cn';

/**
 * Front-camera capture with live, on-device MediaPipe guidance (lighting, distance, centring, tilt).
 * Nothing is uploaded from here; the captured frame is handed to the parent as a data URL.
 */
export function CameraView({ onCapture, captureLabel = 'Capture' }: { onCapture: (dataUrl: string) => void; captureLabel?: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const [facing, setFacing] = useState<'user' | 'environment'>('user');
  const [state, setState] = useState<'idle' | 'starting' | 'live' | 'denied' | 'unsupported' | 'error'>('idle');
  const [quality, setQuality] = useState<FrameQuality | null>(null);
  const [modelReady, setModelReady] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);

  const stop = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const start = useCallback(async (mode = facing) => {
    if (!navigator.mediaDevices?.getUserMedia) { setState('unsupported'); return; }
    stop();
    setState('starting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: mode, width: { ideal: 1280 }, height: { ideal: 1280 } }, audio: false });
      streamRef.current = stream;
      const v = videoRef.current!;
      v.srcObject = stream;
      await v.play();
      setState('live');
    } catch (e) {
      const name = (e as DOMException).name;
      setState(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'error');
    }
  }, [facing, stop]);

  useEffect(() => { start(); return stop; /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  // Live landmark loop
  useEffect(() => {
    if (state !== 'live') return;
    let cancelled = false;
    let last = 0;
    loadLandmarker('VIDEO').then((lm) => {
      if (cancelled) return;
      setModelReady(true);
      const loop = (t: number) => {
        if (cancelled) return;
        const v = videoRef.current;
        if (v && v.readyState >= 2 && t - last > 120) {
          last = t;
          try {
            const res = lm.detectForVideo(v, performance.now());
            const b = averageBrightness(v, v.videoWidth, v.videoHeight);
            // video is mirrored on screen for the user camera; flip x for guidance
            const faces = facing === 'user' ? res.faceLandmarks.map((f) => f.map((p) => ({ ...p, x: 1 - p.x }))) : res.faceLandmarks;
            setQuality(assessFrame(faces, b));
          } catch { /* skip frame */ }
        }
        rafRef.current = requestAnimationFrame(loop);
      };
      rafRef.current = requestAnimationFrame(loop);
    }).catch(() => setModelReady(false));
    return () => { cancelled = true; cancelAnimationFrame(rafRef.current); };
  }, [state, facing]);

  const capture = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    const data = resizeToDataUrl(v as unknown as HTMLVideoElement & { width: number; height: number }, 1280, 'image/jpeg', 0.92, facing === 'user');
    stop();
    setState('idle');
    onCapture(data);
  }, [facing, onCapture, stop]);

  const timedCapture = () => {
    let n = 3;
    setCountdown(n);
    const id = setInterval(() => {
      n -= 1;
      if (n === 0) { clearInterval(id); setCountdown(null); capture(); } else setCountdown(n);
    }, 800);
  };

  if (state === 'denied' || state === 'unsupported' || state === 'error') {
    return (
      <div className="card grid aspect-[3/4] place-items-center p-8 text-center sm:aspect-[4/3]">
        <div>
          <CameraOff className="mx-auto mb-3 size-10 text-muted" />
          <p className="font-semibold">{state === 'denied' ? 'Camera access was blocked' : state === 'unsupported' ? 'Camera not supported in this browser' : 'Could not start the camera'}</p>
          <p className="mx-auto mt-2 max-w-xs text-sm text-muted">
            {state === 'denied' ? 'Allow camera access in your browser settings (on iPhone: Settings → Safari → Camera), or upload a photo instead.' : 'You can upload a photo instead. Camera access needs HTTPS.'}
          </p>
          {state !== 'unsupported' && <Button variant="secondary" className="mt-5" icon={<RefreshCw className="size-4" />} onClick={() => start()}>Try again</Button>}
        </div>
      </div>
    );
  }

  const ready = quality?.ready;
  return (
    <div className="relative overflow-hidden rounded-[2rem] bg-black">
      <video ref={videoRef} playsInline muted className={cn('block aspect-[3/4] w-full object-cover sm:aspect-[4/3]', facing === 'user' && '-scale-x-100')} />
      {/* Scanning frame */}
      <div className="pointer-events-none absolute inset-0 grid place-items-center">
        <div className={cn('relative h-[68%] aspect-[3/4] rounded-[50%] border-2 transition-colors duration-300', ready ? 'border-emerald-400 shadow-[0_0_0_9999px_rgba(0,0,0,.45),0_0_40px_rgba(52,211,153,.5)]' : 'border-white/70 shadow-[0_0_0_9999px_rgba(0,0,0,.45)]')}>
          {state === 'live' && <div className="absolute inset-x-6 top-0 h-[10%] overflow-hidden"><div className="animate-scanline h-0.5 w-full bg-gradient-to-r from-transparent via-[#e2b273] to-transparent" /></div>}
        </div>
      </div>
      {/* Guidance */}
      <div className="absolute inset-x-0 top-0 flex justify-center p-4">
        <motion.div key={quality?.tip} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}
          className={cn('flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold backdrop-blur', ready ? 'bg-emerald-500/90 text-white' : 'bg-black/55 text-white')}>
          {quality?.lighting && quality.lighting !== 'ok' ? <Lightbulb className="size-4" /> : <ScanFace className="size-4" />}
          {state === 'starting' ? 'Starting camera…' : !modelReady ? 'Loading face scanner…' : quality?.tip ?? 'Position your face inside the oval'}
        </motion.div>
      </div>
      {countdown !== null && <div className="absolute inset-0 grid place-items-center font-display text-8xl text-white drop-shadow-xl">{countdown}</div>}
      {/* Controls */}
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-5 bg-gradient-to-t from-black/70 to-transparent p-5 pt-12">
        <button onClick={() => { const f = facing === 'user' ? 'environment' : 'user'; setFacing(f); start(f); }} aria-label="Switch camera" className="grid size-12 place-items-center rounded-full bg-white/15 text-white backdrop-blur hover:bg-white/25">
          <SwitchCamera className="size-5" />
        </button>
        <button onClick={capture} disabled={state !== 'live'} aria-label={captureLabel}
          className={cn('grid size-18 place-items-center rounded-full border-4 transition', ready ? 'border-emerald-400' : 'border-white')}>
          <span className="grid size-14 place-items-center rounded-full bg-white text-[#1a120b]"><Camera className="size-6" /></span>
        </button>
        <button onClick={timedCapture} disabled={state !== 'live'} aria-label="Capture with 3 second timer" className="grid size-12 place-items-center rounded-full bg-white/15 text-sm font-bold text-white backdrop-blur hover:bg-white/25">3s</button>
      </div>
    </div>
  );
}
