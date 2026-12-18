import { FUNCTIONS_URL, SUPABASE_ANON_KEY, supabase } from './supabase';
import type { GenerationLimits } from './types';
import { loadImage, resizeToDataUrl } from './image';

export interface ProviderStatus {
  provider: string;
  providerLabel: string;
  model: string;
  configured: boolean;
  missing: string[];
  usage: { today: number; month: number; limits: GenerationLimits };
  credits?: CreditsInfo;
}

export interface CreditsInfo { enabled: boolean; charged: boolean; balance: number }

export interface GenerateResult {
  id: string;
  resultUrl: string;
  resultPath: string;
  originalPath: string | null;
  provider: string;
  model: string;
  durationMs: number;
  usage: { today: number; month: number; limits: GenerationLimits };
  credits?: CreditsInfo;
}

export class ApiError extends Error {
  constructor(message: string, public code?: string, public retryable = false, public status = 0) { super(message); }
}

async function call<T>(body: object, fn = 'hair-transform'): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new ApiError('Please sign in first.', 'UNAUTHENTICATED');
  let res: Response;
  try {
    res = await fetch(`${FUNCTIONS_URL}/${fn}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, apikey: SUPABASE_ANON_KEY ?? '' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError(`Could not reach the HairVision server. Check your connection, or ask the admin to deploy the "${fn}" edge function.`, 'NETWORK', true);
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 404) throw new ApiError('This service is not deployed yet. An administrator needs to deploy the "${fn}" edge function.', 'FUNCTION_NOT_DEPLOYED', false, 404);
    throw new ApiError(json.error ?? `Request failed (${res.status})`, json.code, json.retryable ?? res.status >= 500, res.status);
  }
  return json as T;
}

export async function getProviderStatus(): Promise<ProviderStatus> {
  const s = await call<Partial<ProviderStatus>>({ action: 'status' });
  if (typeof s.configured !== 'boolean' || !s.usage?.limits) {
    throw new ApiError('The AI service returned an unexpected response. Deploy the "hair-transform" edge function (see README).', 'FUNCTION_NOT_DEPLOYED');
  }
  return { ...s, missing: s.missing ?? [] } as ProviderStatus;
}
export async function generateTransformation(input: { image: string; hairstyleId?: string; colour?: { name: string; hex: string }; keepOriginal?: boolean }) {
  // Some AI models only accept small reference images, so a ≤508px copy is sent too.
  let imageSmall: { data: string; width: number; height: number } | undefined;
  try {
    const img = await loadImage(input.image);
    const s = Math.min(1, 508 / Math.max(img.naturalWidth, img.naturalHeight));
    imageSmall = { data: resizeToDataUrl(img as HTMLImageElement & { width: number; height: number }, 508, 'image/jpeg', 0.9), width: Math.round(img.naturalWidth * s), height: Math.round(img.naturalHeight * s) };
  } catch { /* the main image is still sent */ }
  return call<GenerateResult>({ action: 'generate', ...input, imageSmall });
}

/** Admin only: AI-made catalogue photo for a hairstyle, returned as a data URL (not saved). */
export const createStylePhoto = (hairstyleId: string) => call<{ image: string; model: string }>({ action: 'preview', hairstyleId });

export async function signedUrl(bucket: string, path: string, expires = 3600) {
  const { data } = await supabase.storage.from(bucket).createSignedUrl(path, expires);
  return data?.signedUrl ?? null;
}

// ── Credits / Paystack ────────────────────────────────────────────────────────
export interface CreditPack { id: string; name: string; credits: number; price_ngn: number; badge?: string }
export interface PacksResponse { enabled: boolean; configured: boolean; currency: string; packs: CreditPack[]; balance: number }

export const getPacks = () => call<PacksResponse>({ action: 'packs' }, 'payments');
export const startPayment = (packId: string) =>
  call<{ authorizationUrl: string; reference: string }>({ action: 'init', packId, callbackUrl: `${location.origin}/app/credits` }, 'payments');
export async function verifyPayment(reference: string) {
  // 202 = still pending; treat as a normal response
  try {
    return await call<{ ok: boolean; status: string; credits?: number; balance: number; message?: string }>({ action: 'verify', reference }, 'payments');
  } catch (e) {
    if ((e as ApiError).status === 202) return { ok: false, status: 'pending', balance: 0 };
    throw e;
  }
}
