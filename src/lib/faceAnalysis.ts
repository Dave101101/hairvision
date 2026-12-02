// Face landmark detection + face-shape estimation, entirely in the browser.
// Photos never leave the device for this step.
import type { FaceLandmarker, NormalizedLandmark } from '@mediapipe/tasks-vision';
import type { FaceMeasurements, FaceScan, FaceShape } from './types';
import { FACE_SHAPES } from './types';

export const MEDIAPIPE_VERSION = '0.10.35'; // keep in sync with package.json (pinned)
const WASM_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`;
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

const cache: Partial<Record<'IMAGE' | 'VIDEO', Promise<FaceLandmarker>>> = {};

export function loadLandmarker(mode: 'IMAGE' | 'VIDEO'): Promise<FaceLandmarker> {
  if (!cache[mode]) {
    cache[mode] = (async () => {
      const { FaceLandmarker, FilesetResolver } = await import('@mediapipe/tasks-vision');
      const fileset = await FilesetResolver.forVisionTasks(WASM_URL);
      const make = (delegate: 'GPU' | 'CPU') =>
        FaceLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: MODEL_URL, delegate },
          runningMode: mode,
          numFaces: 2,
          outputFaceBlendshapes: false,
        });
      // iOS Safari's WebGL delegate can hang instead of failing, so use CPU there.
      if (isIOS()) return await make('CPU');
      try {
        return await make('GPU');
      } catch {
        return await make('CPU');
      }
    })();
    cache[mode]!.catch(() => delete cache[mode]);
  }
  return cache[mode]!;
}

export function isIOS() {
  if (typeof navigator === 'undefined') return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function withTimeout<T>(p: Promise<T>, ms: number, message: string): Promise<T> {
  return Promise.race([p, new Promise<never>((_, reject) => setTimeout(() => reject(new Error(message)), ms))]);
}

type P = { x: number; y: number };
const dist = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y);
const angleAt = (a: P, b: P, c: P) => {
  const v1 = { x: a.x - b.x, y: a.y - b.y };
  const v2 = { x: c.x - b.x, y: c.y - b.y };
  const cos = (v1.x * v2.x + v1.y * v2.y) / (Math.hypot(v1.x, v1.y) * Math.hypot(v2.x, v2.y));
  return (Math.acos(Math.min(1, Math.max(-1, cos))) * 180) / Math.PI;
};

// MediaPipe Face Mesh landmark indices
const LM = {
  top: 10, chin: 152,
  foreheadL: 54, foreheadR: 284,
  cheekL: 234, cheekR: 454,
  jawL: 172, jawR: 397,
  chinL: 148, chinR: 377,
  eyeL: 33, eyeR: 263, nose: 1,
};

// Landmark 10 sits below the real hairline; scale face length to approximate hairline-to-chin.
const HAIRLINE_FACTOR = 1.12;

// Prototype proportions (relative to cheekbone width = 1). Heuristic, not clinical.
const PROTOTYPES: Record<FaceShape, { ltw: number; f: number; j: number; c: number; ang: number }> = {
  oval: { ltw: 1.42, f: 0.86, j: 0.8, c: 0.2, ang: 138 },
  round: { ltw: 1.2, f: 0.86, j: 0.84, c: 0.24, ang: 142 },
  square: { ltw: 1.24, f: 0.92, j: 0.92, c: 0.27, ang: 128 },
  rectangle: { ltw: 1.6, f: 0.9, j: 0.9, c: 0.25, ang: 130 },
  heart: { ltw: 1.38, f: 0.96, j: 0.74, c: 0.17, ang: 140 },
  diamond: { ltw: 1.42, f: 0.76, j: 0.74, c: 0.18, ang: 138 },
  triangle: { ltw: 1.34, f: 0.76, j: 0.94, c: 0.28, ang: 130 },
};
const WEIGHTS = { ltw: 3.2, f: 5, j: 5, c: 5, ang: 0.06 };

export function measure(landmarks: NormalizedLandmark[], width: number, height: number): FaceMeasurements {
  const p = (i: number): P => ({ x: landmarks[i].x * width, y: landmarks[i].y * height });
  const C = dist(p(LM.cheekL), p(LM.cheekR));
  const L = dist(p(LM.top), p(LM.chin)) * HAIRLINE_FACTOR;
  const F = dist(p(LM.foreheadL), p(LM.foreheadR));
  const J = dist(p(LM.jawL), p(LM.jawR));
  const Ch = dist(p(LM.chinL), p(LM.chinR));
  const angL = angleAt(p(LM.cheekL), p(LM.jawL), p(LM.chin));
  const angR = angleAt(p(LM.cheekR), p(LM.jawR), p(LM.chin));
  return {
    faceLength: L / C,
    foreheadWidth: F / C,
    cheekboneWidth: 1,
    jawWidth: J / C,
    chinWidth: Ch / C,
    lengthToWidth: L / C,
    jawAngle: (angL + angR) / 2,
  };
}

export function classify(m: FaceMeasurements): Pick<FaceScan, 'face_shape' | 'confidence' | 'measurements'> {
  const d: Record<string, number> = {};
  for (const shape of FACE_SHAPES) {
    const pr = PROTOTYPES[shape];
    const dd =
      (WEIGHTS.ltw * (m.lengthToWidth - pr.ltw)) ** 2 +
      (WEIGHTS.f * (m.foreheadWidth - pr.f)) ** 2 +
      (WEIGHTS.j * (m.jawWidth - pr.j)) ** 2 +
      (WEIGHTS.c * (m.chinWidth - pr.c)) ** 2 +
      (WEIGHTS.ang * (m.jawAngle - pr.ang)) ** 2;
    d[shape] = dd;
  }
  // softmax over negative distances → relative likelihood
  const exps = FACE_SHAPES.map((s) => Math.exp(-d[s] * 1.4));
  const total = exps.reduce((a, b) => a + b, 0) || 1;
  const scores = Object.fromEntries(FACE_SHAPES.map((s, i) => [s, Math.round((exps[i] / total) * 100)])) as Record<FaceShape, number>;
  const best = FACE_SHAPES.reduce((a, b) => (scores[b] > scores[a] ? b : a));
  return { face_shape: best, confidence: scores[best] / 100, measurements: { ...m, scores } };
}

export interface FrameQuality {
  faces: number;
  centered: boolean;
  sizeOk: 'too-far' | 'too-close' | 'ok';
  level: boolean; // head not tilted
  facingForward: boolean;
  brightness: number; // 0-255
  lighting: 'dark' | 'bright' | 'ok';
  ready: boolean;
  tip: string;
}

export function assessFrame(landmarks: NormalizedLandmark[][], brightness: number): FrameQuality {
  const lighting = brightness < 70 ? 'dark' : brightness > 215 ? 'bright' : 'ok';
  if (landmarks.length === 0) {
    return { faces: 0, centered: false, sizeOk: 'too-far', level: false, facingForward: false, brightness, lighting, ready: false, tip: lighting === 'dark' ? 'It’s too dark — move towards a window or light.' : 'Position your face inside the frame.' };
  }
  const lm = landmarks[0];
  const xs = lm.map((l) => l.x);
  const ys = lm.map((l) => l.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const h = maxY - minY;
  const centered = Math.abs(cx - 0.5) < 0.12 && Math.abs(cy - 0.47) < 0.14;
  const sizeOk = h < 0.32 ? 'too-far' : h > 0.78 ? 'too-close' : 'ok';
  const roll = (Math.atan2(lm[LM.eyeR].y - lm[LM.eyeL].y, lm[LM.eyeR].x - lm[LM.eyeL].x) * 180) / Math.PI;
  const level = Math.abs(roll) < 7;
  const mid = (lm[LM.cheekL].x + lm[LM.cheekR].x) / 2;
  const yaw = (lm[LM.nose].x - mid) / Math.abs(lm[LM.cheekR].x - lm[LM.cheekL].x);
  const facingForward = Math.abs(yaw) < 0.08;
  let tip = 'Perfect — hold still.';
  if (landmarks.length > 1) tip = 'Only one face should be in the frame.';
  else if (lighting === 'dark') tip = 'It’s a little dark — face a window or turn on a light.';
  else if (lighting === 'bright') tip = 'Too bright — avoid direct light behind or above you.';
  else if (sizeOk === 'too-far') tip = 'Move a little closer.';
  else if (sizeOk === 'too-close') tip = 'Move back slightly so your whole face fits.';
  else if (!centered) tip = 'Centre your face in the oval.';
  else if (!level) tip = 'Keep your head level.';
  else if (!facingForward) tip = 'Look straight at the camera.';
  const ready = landmarks.length === 1 && lighting === 'ok' && sizeOk === 'ok' && centered && level && facingForward;
  return { faces: landmarks.length, centered, sizeOk, level, facingForward, brightness, lighting, ready, tip };
}

const sampler = typeof document !== 'undefined' ? document.createElement('canvas') : null;
export function averageBrightness(source: CanvasImageSource, w: number, h: number) {
  if (!sampler || !w || !h) return 128;
  sampler.width = 32;
  sampler.height = 32;
  const ctx = sampler.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(source, 0, 0, 32, 32);
  const data = ctx.getImageData(0, 0, 32, 32).data;
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
  return sum / (data.length / 4);
}

/** Start downloading the model in the background (e.g. when the scanner page opens). */
export function preloadLandmarker() {
  loadLandmarker('IMAGE').catch(() => {});
}

/** Runs detection on a still image (uploaded or captured). */
export async function analyseImage(img: HTMLImageElement | HTMLCanvasElement) {
  const landmarker = await withTimeout(loadLandmarker('IMAGE'), 180_000, 'The face model is taking too long to download. Check your connection (Wi-Fi works best for the first scan) and try again.');
  const res = landmarker.detect(img);
  const w = img instanceof HTMLImageElement ? img.naturalWidth : img.width;
  const h = img instanceof HTMLImageElement ? img.naturalHeight : img.height;
  if (!res.faceLandmarks.length) return { error: 'No face detected. Try a clear, front-facing photo with good lighting.' as const };
  if (res.faceLandmarks.length > 1) return { error: 'More than one face detected. Please use a photo with only you in it.' as const };
  const m = measure(res.faceLandmarks[0], w, h);
  return { scan: classify(m), landmarks: res.faceLandmarks[0] };
}

export const SHAPE_INFO: Record<FaceShape, { title: string; summary: string; tips: string }> = {
  oval: { title: 'Oval', summary: 'Balanced proportions — face length a little longer than width, with a gently rounded jaw.', tips: 'Most styles work. Fades, braids, locs and bobs all sit well.' },
  round: { title: 'Round', summary: 'Width and length are similar, with soft cheeks and a rounded jawline.', tips: 'Height on top, side parts, high fades and long braids add length.' },
  square: { title: 'Square', summary: 'Strong, angular jaw roughly as wide as the forehead and cheekbones.', tips: 'Textured tops, soft waves and layered lengths soften strong angles.' },
  rectangle: { title: 'Rectangle (Oblong)', summary: 'Noticeably longer than wide, with forehead, cheeks and jaw of similar width.', tips: 'Width at the sides — afros, curls, bobs and fringes — balances length. Avoid very tall tops.' },
  heart: { title: 'Heart', summary: 'Wider forehead and cheekbones tapering to a narrower, pointed chin.', tips: 'Fullness around the jaw — bobs, curls and side-swept styles — balances a wide forehead.' },
  diamond: { title: 'Diamond', summary: 'Cheekbones are the widest point, with a narrower forehead and jaw.', tips: 'Fringes, fuller fades and chin-length volume complement cheekbones.' },
  triangle: { title: 'Triangle (Pear)', summary: 'Jaw is wider than the forehead.', tips: 'Volume on top and at the temples — curls, high-tops and textured crops — balances the jaw.' },
};
