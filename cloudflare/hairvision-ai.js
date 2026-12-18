// Cloudflare Worker "hairvision-ai": runs FLUX.2 image models through the Workers AI binding.
// Bindings: AI (Workers AI) and HV_SHARED_SECRET (secret; same value as the Supabase secret CLOUDFLARE_WORKER_KEY).
export default {
  async fetch(request, env) {
    const json = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
    if (request.method !== 'POST') return json({ ok: true, service: 'hairvision-ai' });
    if (request.headers.get('x-hv-key') !== env.HV_SHARED_SECRET) return json({ success: false, errors: [{ message: 'unauthorized' }] }, 401);
    const model = new URL(request.url).searchParams.get('model') || '@cf/black-forest-labs/flux-2-klein-4b';
    if (!model.startsWith('@cf/black-forest-labs/flux-2')) return json({ success: false, errors: [{ message: 'model not allowed' }] }, 400);
    try {
      const out = await env.AI.run(model, { multipart: { body: request.body, contentType: request.headers.get('content-type') } });
      return json({ success: true, result: { image: out.image } });
    } catch (e) {
      const msg = String((e && e.message) || e);
      return json({ success: false, errors: [{ message: msg }] }, /neuron|limit|quota|exceed/i.test(msg) ? 429 : 502);
    }
  },
};
