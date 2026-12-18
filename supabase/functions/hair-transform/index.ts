// HairVision AI — hair transformation edge function.
//
// POST { action: "status" }   → provider configuration + caller's usage
// POST { action: "generate", image, hairstyleId?, colour?, keepOriginal? }
// POST { action: "preview", hairstyleId }   (admins only) → AI catalogue photo as a data URL
//
// API keys are read from Supabase secrets and never leave the server.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { decodeBase64 } from 'jsr:@std/encoding@1/base64';
import { corsHeaders, json } from '../_shared/cors.ts';
import { getProvider } from '../_shared/providers/index.ts';
import { ProviderError } from '../_shared/providers/types.ts';
import { buildPreviewPrompt, buildPrompt, ColourForPrompt } from '../_shared/prompts.ts';
import { encodeBase64 } from 'jsr:@std/encoding@1/base64';
import { getBilling } from '../_shared/billing.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const HEX = /^#[0-9a-fA-F]{6}$/;

type Limits = { daily_per_user: number; monthly_per_user: number; global_daily: number };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  // ── Authenticate the caller ────────────────────────────────────────────────
  const authHeader = req.headers.get('Authorization') ?? '';
  const userClient = createClient(SUPABASE_URL, ANON_KEY, { global: { headers: { Authorization: authHeader } } });
  const { data: { user } } = await userClient.auth.getUser();
  if (!user) return json({ error: 'Please sign in to generate transformations.', code: 'UNAUTHENTICATED' }, 401);

  const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

  let body: any;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Invalid JSON body' }, 400);
  }

  let provider;
  try {
    provider = getProvider();
  } catch (e) {
    return json({ error: (e as Error).message, code: 'PROVIDER_NOT_CONFIGURED' }, 503);
  }

  const { data: limitsRow } = await admin.from('app_settings').select('value').eq('key', 'generation_limits').maybeSingle();
  const limits: Limits = { daily_per_user: 10, monthly_per_user: 100, global_daily: 500, ...(limitsRow?.value ?? {}) };
  const usage = await getUsage(admin, user.id);
  const { billing } = await getBilling(admin);
  const { data: roleRow } = await admin.from('user_roles').select('role').eq('user_id', user.id).eq('role', 'admin').maybeSingle();
  const isAdmin = !!roleRow;
  const charge = billing.enabled && !isAdmin; // admins generate free (for testing)
  const { data: wallet } = await admin.from('wallets').select('balance').eq('user_id', user.id).maybeSingle();
  const balance = wallet?.balance ?? 0;

  if (body.action === 'status') {
    return json({
      provider: provider.id,
      providerLabel: provider.label,
      model: provider.model,
      configured: provider.isConfigured(),
      missing: provider.missingConfig(),
      usage: { ...usage, limits },
      credits: { enabled: billing.enabled, charged: charge, balance },
    });
  }

  if (body.action === 'preview') {
    if (!isAdmin) return json({ error: 'Only administrators can create catalogue photos.', code: 'FORBIDDEN' }, 403);
    if (!provider.isConfigured()) return json({ error: `The AI provider is not configured. Set ${provider.missingConfig().join(', ')} as a Supabase secret.`, code: 'PROVIDER_NOT_CONFIGURED' }, 503);
    const { data: style } = await admin.from('hairstyles')
      .select('id, name, description, length, texture, tags, region, prompt_hint, catalog')
      .eq('id', String(body.hairstyleId ?? '')).maybeSingle();
    if (!style) return json({ error: 'Hairstyle not found.' }, 404);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 140_000);
    try {
      const result = await provider.generate(buildPreviewPrompt(style), '4:5', controller.signal);
      return json({ image: `data:${result.mimeType};base64,${encodeBase64(result.bytes)}`, model: result.model });
    } catch (e) {
      const err = e as Error;
      const isAbort = err.name === 'AbortError';
      const status = e instanceof ProviderError ? e.status : isAbort ? 504 : 500;
      return json({ error: isAbort ? 'The AI provider took too long to respond.' : err.message, code: 'GENERATION_FAILED', retryable: e instanceof ProviderError ? e.retryable : true }, status);
    } finally {
      clearTimeout(timeout);
    }
  }

  if (body.action !== 'generate') return json({ error: 'Unknown action' }, 400);

  // ── Provider must be real ──────────────────────────────────────────────────
  if (!provider.isConfigured()) {
    return json({
      error: `The AI provider (${provider.label}) is not configured yet. An administrator must set ${provider.missingConfig().join(', ')} as a Supabase Edge Function secret.`,
      code: 'PROVIDER_NOT_CONFIGURED',
    }, 503);
  }

  // ── Consent ────────────────────────────────────────────────────────────────
  const { data: profile } = await admin.from('profiles').select('face_consent, keep_originals').eq('id', user.id).maybeSingle();
  if (!profile?.face_consent) {
    return json({ error: 'Please accept the photo-processing consent in the studio before generating.', code: 'CONSENT_REQUIRED' }, 403);
  }

  // ── Limits ─────────────────────────────────────────────────────────────────
  if (usage.today >= limits.daily_per_user) return json({ error: `Daily limit reached (${limits.daily_per_user} per day). Try again tomorrow.`, code: 'LIMIT_DAILY' }, 429);
  if (usage.month >= limits.monthly_per_user) return json({ error: `Monthly limit reached (${limits.monthly_per_user} per month).`, code: 'LIMIT_MONTHLY' }, 429);
  const { count: globalToday } = await admin.from('generations').select('id', { count: 'exact', head: true })
    .gte('created_at', startOfDayISO()).neq('status', 'failed');
  if ((globalToday ?? 0) >= limits.global_daily) return json({ error: 'The studio has reached its daily generation capacity. Please try again tomorrow.', code: 'LIMIT_GLOBAL' }, 429);

  // ── Validate input ─────────────────────────────────────────────────────────
  const match = typeof body.image === 'string' ? body.image.match(/^data:(image\/[a-z]+);base64,(.+)$/) : null;
  if (!match || !ALLOWED_MIME.has(match[1])) return json({ error: 'Please provide a JPEG, PNG or WebP photo.' }, 400);
  const [, mimeType, imageBase64] = match;
  if (imageBase64.length * 0.75 > MAX_IMAGE_BYTES) return json({ error: 'Photo is too large (max 8 MB).' }, 413);

  let small: { base64: string; mimeType: string; width: number; height: number } | undefined;
  const sm = typeof body.imageSmall?.data === 'string' ? body.imageSmall.data.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/) : null;
  if (sm && sm[2].length * 0.75 < 1024 * 1024) {
    const width = Math.min(512, Math.max(16, Number(body.imageSmall.width) || 0));
    const height = Math.min(512, Math.max(16, Number(body.imageSmall.height) || 0));
    small = { mimeType: sm[1], base64: sm[2], width, height };
  }

  let style = null;
  if (body.hairstyleId) {
    const { data } = await admin.from('hairstyles')
      .select('id, name, description, length, texture, tags, region, prompt_hint, is_active')
      .eq('id', body.hairstyleId).maybeSingle();
    if (!data || !data.is_active) return json({ error: 'That hairstyle is not available.' }, 404);
    style = data;
  }
  let colour: ColourForPrompt | null = null;
  if (body.colour) {
    const name = String(body.colour.name ?? '').replace(/[^\p{L}\p{N} \-']/gu, '').slice(0, 40);
    const hex = String(body.colour.hex ?? '');
    if (!name || !HEX.test(hex)) return json({ error: 'Invalid hair colour.' }, 400);
    colour = { name, hex };
  }
  if (!style && !colour) return json({ error: 'Choose a hairstyle or a hair colour.' }, 400);

  if (charge && balance < 1) {
    return json({ error: 'You’re out of credits. Buy a credit pack to keep creating looks.', code: 'INSUFFICIENT_CREDITS' }, 402);
  }

  // ── Record the attempt (usage tracking) ────────────────────────────────────
  const { data: gen, error: insErr } = await admin.from('generations').insert({
    user_id: user.id,
    kind: style ? 'hairstyle' : 'colour',
    hairstyle_id: style?.id ?? null,
    colour,
    provider: provider.id,
    model: provider.model,
    status: 'pending',
  }).select('id').single();
  if (insErr || !gen) return json({ error: 'Could not start generation.' }, 500);

  // ── Charge 1 credit up front (refunded automatically if generation fails) ──
  let newBalance = balance;
  if (charge) {
    const { data: nb, error: chargeErr } = await admin.rpc('apply_credits', { target: user.id, change: -1, why: 'generation', ref: `gen-${gen.id}`, memo: style ? style.name : colour?.name });
    if (chargeErr) {
      await admin.from('generations').update({ status: 'failed', error: 'Insufficient credits' }).eq('id', gen.id);
      return json({ error: 'You’re out of credits. Buy a credit pack to keep creating looks.', code: 'INSUFFICIENT_CREDITS' }, 402);
    }
    newBalance = nb as number;
  }

  const started = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 140_000);
  try {
    const prompt = buildPrompt(style, colour);
    const result = await provider.edit({ imageBase64, mimeType, prompt, small }, controller.signal);
    const ext = result.mimeType.includes('jpeg') ? 'jpg' : result.mimeType.includes('webp') ? 'webp' : 'png';
    const resultPath = `${user.id}/${gen.id}.${ext}`;
    const up = await admin.storage.from('generations').upload(resultPath, result.bytes, { contentType: result.mimeType, upsert: true });
    if (up.error) throw new Error('Could not store the result: ' + up.error.message);

    // Originals are kept only when the user explicitly chose to (per request AND in their profile).
    let originalPath: string | null = null;
    if (body.keepOriginal === true && profile.keep_originals) {
      originalPath = `${user.id}/${gen.id}.${mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg'}`;
      const o = await admin.storage.from('originals').upload(originalPath, decodeBase64(imageBase64), { contentType: mimeType, upsert: true });
      if (o.error) originalPath = null;
    }

    const durationMs = Date.now() - started;
    await admin.from('generations').update({ status: 'succeeded', result_path: resultPath, original_path: originalPath, duration_ms: durationMs, model: result.model }).eq('id', gen.id);
    if (style) {
      const { data: h } = await admin.from('hairstyles').select('popularity').eq('id', style.id).single();
      if (h) await admin.from('hairstyles').update({ popularity: (h.popularity ?? 0) + 1 }).eq('id', style.id);
    }

    const { data: signed } = await admin.storage.from('generations').createSignedUrl(resultPath, 60 * 60);
    return json({
      id: gen.id,
      resultUrl: signed?.signedUrl,
      resultPath,
      originalPath,
      provider: provider.id,
      model: result.model,
      durationMs,
      usage: { today: usage.today + 1, month: usage.month + 1, limits },
      credits: { enabled: billing.enabled, charged: charge, balance: newBalance },
    });
  } catch (e) {
    const err = e as Error;
    const isAbort = err.name === 'AbortError';
    const message = isAbort ? 'The AI provider took too long to respond.' : err.message;
    await admin.from('generations').update({ status: 'failed', error: message.slice(0, 500), duration_ms: Date.now() - started }).eq('id', gen.id);
    if (charge) {
      const { data: rb } = await admin.rpc('apply_credits', { target: user.id, change: 1, why: 'refund', ref: `refund-${gen.id}`, memo: 'Generation failed — credit returned' });
      if (typeof rb === 'number') newBalance = rb;
    }
    const status = e instanceof ProviderError ? e.status : isAbort ? 504 : 500;
    const retryable = e instanceof ProviderError ? e.retryable : true;
    return json({ error: message + (charge ? ' Your credit was refunded.' : ''), code: 'GENERATION_FAILED', retryable, id: gen.id, credits: { enabled: billing.enabled, charged: charge, balance: newBalance } }, status);
  } finally {
    clearTimeout(timeout);
  }
});

function startOfDayISO() {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return d.toISOString();
}

// deno-lint-ignore no-explicit-any
async function getUsage(admin: any, userId: string) {
  const month = new Date();
  month.setUTCDate(1);
  month.setUTCHours(0, 0, 0, 0);
  const [{ count: today }, { count: monthCount }] = await Promise.all([
    admin.from('generations').select('id', { count: 'exact', head: true }).eq('user_id', userId).gte('created_at', startOfDayISO()).neq('status', 'failed'),
    admin.from('generations').select('id', { count: 'exact', head: true }).eq('user_id', userId).gte('created_at', month.toISOString()).neq('status', 'failed'),
  ]);
  return { today: today ?? 0, month: monthCount ?? 0 };
}
