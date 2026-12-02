// Shared Paystack + credits logic used by the `payments` and `paystack-webhook` functions.
// deno-lint-ignore no-explicit-any
type SupabaseClient = any;

export interface CreditPack { id: string; name: string; credits: number; price_ngn: number; badge?: string }
export interface BillingSettings { enabled: boolean; currency: string; signup_credits: number }

export const PAYSTACK_KEY = () => Deno.env.get('PAYSTACK_SECRET_KEY') ?? '';

export async function getBilling(admin: SupabaseClient) {
  const { data } = await admin.from('app_settings').select('key, value').in('key', ['billing', 'credit_packs']);
  const billing = (data?.find((r: { key: string }) => r.key === 'billing')?.value ?? { enabled: false, currency: 'NGN', signup_credits: 0 }) as BillingSettings;
  const packs = (data?.find((r: { key: string }) => r.key === 'credit_packs')?.value ?? []) as CreditPack[];
  return { billing, packs };
}

/**
 * Verifies a Paystack transaction server-to-server and, if it is a genuine successful
 * payment for the expected amount, credits the user's wallet exactly once.
 */
export async function fulfilPayment(admin: SupabaseClient, reference: string) {
  const { data: pay } = await admin.from('payments').select('*').eq('reference', reference).maybeSingle();
  if (!pay) return { ok: false, status: 'unknown', message: 'Payment not found.' };
  if (pay.status === 'success') return { ok: true, status: 'success', credits: pay.credits, already: true };

  const res = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
    headers: { Authorization: `Bearer ${PAYSTACK_KEY()}` },
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.status) return { ok: false, status: 'pending', message: json.message ?? 'Could not verify payment yet.' };

  const tx = json.data;
  if (tx.status !== 'success') {
    const status = ['failed', 'abandoned'].includes(tx.status) ? tx.status : 'pending';
    await admin.from('payments').update({ status, provider_response: tx }).eq('reference', reference);
    return { ok: false, status, message: tx.gateway_response ?? `Payment ${tx.status}.` };
  }
  // Defend against tampering: amount and currency must match what we created.
  if (Number(tx.amount) !== Number(pay.amount_kobo) || tx.currency !== pay.currency) {
    await admin.from('payments').update({ status: 'failed', provider_response: tx }).eq('reference', reference);
    return { ok: false, status: 'failed', message: 'Payment amount mismatch. Please contact support.' };
  }

  await admin.rpc('apply_credits', { target: pay.user_id, change: pay.credits, why: 'purchase', ref: `paystack-${reference}`, memo: `${pay.credits} credits (${pay.pack_id})` });
  await admin.from('payments').update({ status: 'success', channel: tx.channel, provider_response: tx, paid_at: tx.paid_at ?? new Date().toISOString() }).eq('reference', reference);
  return { ok: true, status: 'success', credits: pay.credits };
}
