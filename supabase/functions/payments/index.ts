// HairVision AI — credit purchases via Paystack.
// POST { action: "packs" }                       → packs, balance, billing on/off
// POST { action: "init", packId, callbackUrl }  → { authorizationUrl, reference }
// POST { action: "verify", reference }          → verifies with Paystack and credits wallet
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders, json } from '../_shared/cors.ts';
import { fulfilPayment, getBilling, PAYSTACK_KEY } from '../_shared/billing.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const userClient = createClient(SUPABASE_URL, ANON_KEY, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
  const { data: { user } } = await userClient.auth.getUser();
  if (!user) return json({ error: 'Please sign in.', code: 'UNAUTHENTICATED' }, 401);
  const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

  let body: any;
  try { body = await req.json(); } catch { return json({ error: 'Invalid JSON' }, 400); }
  const { billing, packs } = await getBilling(admin);

  if (body.action === 'packs') {
    const { data: w } = await admin.from('wallets').select('balance').eq('user_id', user.id).maybeSingle();
    return json({ enabled: billing.enabled, configured: PAYSTACK_KEY().length > 0, currency: billing.currency, packs, balance: w?.balance ?? 0 });
  }

  if (!PAYSTACK_KEY()) return json({ error: 'Payments are not configured yet. The administrator needs to add PAYSTACK_SECRET_KEY.', code: 'PAYMENTS_NOT_CONFIGURED' }, 503);

  if (body.action === 'init') {
    if (!billing.enabled) return json({ error: 'Purchases are currently disabled.' }, 403);
    const pack = packs.find((p) => p.id === body.packId);
    if (!pack || !(pack.credits > 0) || !(pack.price_ngn >= 50)) return json({ error: 'That credit pack is not available.' }, 404);
    if (!user.email) return json({ error: 'Your account needs an email address to pay.' }, 400);

    // Only allow redirects back to this app's own origin.
    let callback: string | undefined;
    try {
      const u = new URL(String(body.callbackUrl));
      const origin = req.headers.get('origin');
      if (origin && u.origin === origin) callback = u.toString();
    } catch { /* ignore */ }

    const reference = `hv_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
    const amount_kobo = Math.round(pack.price_ngn * 100);
    const { error: insErr } = await admin.from('payments').insert({ reference, user_id: user.id, pack_id: pack.id, credits: pack.credits, amount_kobo, currency: 'NGN' });
    if (insErr) return json({ error: 'Could not start payment.' }, 500);

    const res = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: { Authorization: `Bearer ${PAYSTACK_KEY()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: user.email, amount: amount_kobo, currency: 'NGN', reference, callback_url: callback,
        metadata: { user_id: user.id, pack_id: pack.id, credits: pack.credits, custom_fields: [{ display_name: 'Pack', variable_name: 'pack', value: `${pack.name} — ${pack.credits} credits` }] },
      }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || !j.status) {
      await admin.from('payments').update({ status: 'failed', provider_response: j }).eq('reference', reference);
      return json({ error: j.message ?? 'Paystack could not start the payment.' }, 502);
    }
    return json({ authorizationUrl: j.data.authorization_url, reference });
  }

  if (body.action === 'verify') {
    const reference = String(body.reference ?? '');
    const { data: pay } = await admin.from('payments').select('user_id').eq('reference', reference).maybeSingle();
    if (!pay || pay.user_id !== user.id) return json({ error: 'Payment not found.' }, 404);
    const result = await fulfilPayment(admin, reference);
    const { data: w } = await admin.from('wallets').select('balance').eq('user_id', user.id).maybeSingle();
    return json({ ...result, balance: w?.balance ?? 0 }, result.ok ? 200 : 202);
  }

  return json({ error: 'Unknown action' }, 400);
});
