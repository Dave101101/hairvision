import { FUNCTIONS_URL, SUPABASE_ANON_KEY, supabase } from './supabase';
import type { GenerationLimits } from './types';

export interface ProviderStatus {
  provider: string;
  providerLabel: string;
  model: string;
  configured: boolean;
  missing: string[];
  usage: { today: number; month: number; limits: GenerationLimits };
}

export interface GenerateResult {
  id: string;
  resultUrl: string;
  resultPath: string;
  originalPath: string | null;
  provider: string;
  model: string;
  durationMs: number;
  usage: { today: number; month: number; limits: GenerationLimits };
}

export class ApiError extends Error {
  constructor(message: string, public code?: string, public retryable = false, public status = 0) { super(message); }
}

async function call<T>(body: object): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new ApiError('Please sign in first.', 'UNAUTHENTICATED');
  let res: Response;
  try {
    res = await fetch(`${FUNCTIONS_URL}/hair-transform`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, apikey: SUPABASE_ANON_KEY ?? '' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError('Could not reach the HairVision server. Check your connection, or ask the admin to deploy the "hair-transform" edge function.', 'NETWORK', true);
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 404) throw new ApiError('The AI service is not deployed yet. An administrator needs to deploy the "hair-transform" edge function.', 'FUNCTION_NOT_DEPLOYED', false, 404);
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
export const generateTransformation = (input: { image: string; hairstyleId?: string; colour?: { name: string; hex: string }; keepOriginal?: boolean }) =>
  call<GenerateResult>({ action: 'generate', ...input });

export async function signedUrl(bucket: string, path: string, expires = 3600) {
  const { data } = await supabase.storage.from(bucket).createSignedUrl(path, expires);
  return data?.signedUrl ?? null;
}
