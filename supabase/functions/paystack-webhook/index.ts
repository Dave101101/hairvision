// Paystack webhook: credits wallets even if the user closes the tab before returning.
// Set the Webhook URL in Paystack → Settings → API Keys & Webhooks to:
//   https://<project-ref>.supabase.co/functions/v1/paystack-webhook
import { createClient } from 'npm:@supabase/supabase-js@2';
import { fulfilPayment, PAYSTACK_KEY } from '../_shared/billing.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

async function hmacSha512Hex(key: string, body: string) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(key), { name: 'HMAC', hash: 'SHA-512' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(body));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  const raw = await req.text();
  const signature = req.headers.get('x-paystack-signature') ?? '';
  if (!PAYSTACK_KEY() || signature !== (await hmacSha512Hex(PAYSTACK_KEY(), raw))) {
    return new Response('Invalid signature', { status: 401 });
  }
  const event = JSON.parse(raw);
  if (event?.event === 'charge.success' && event?.data?.reference) {
    // Re-verify server-to-server rather than trusting the webhook body.
    await fulfilPayment(admin, String(event.data.reference));
  }
  return new Response('ok', { status: 200 });
});
