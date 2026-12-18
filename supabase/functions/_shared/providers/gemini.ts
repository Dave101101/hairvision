import { EditRequest, EditResult, ImageEditProvider, ProviderError } from './types.ts';
import { decodeBase64 } from 'jsr:@std/encoding@1/base64';

// Google Gemini native image editing ("Nano Banana" family).
// Docs: https://ai.google.dev/gemini-api/docs/image-generation
export function geminiProvider(): ImageEditProvider {
  const key = Deno.env.get('GEMINI_API_KEY') ?? '';
  const model = Deno.env.get('GEMINI_MODEL') || 'gemini-2.5-flash-image';
  // deno-lint-ignore no-explicit-any
  async function call(parts: any[], aspectRatio: string | undefined, signal: AbortSignal): Promise<EditResult> {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      signal,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: { responseModalities: ['TEXT', 'IMAGE'], ...(aspectRatio ? { imageConfig: { aspectRatio } } : {}) },
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = json?.error?.message ?? `Gemini error ${res.status}`;
      if (res.status === 429) throw new ProviderError(`Gemini quota or rate limit reached: ${msg}`, 429, true);
      if (res.status === 400 || res.status === 403) throw new ProviderError(`Gemini rejected the request: ${msg}`, 502, false);
      throw new ProviderError(msg, 502, true);
    }
    // deno-lint-ignore no-explicit-any
    const out: any[] = json?.candidates?.[0]?.content?.parts ?? [];
    const img = out.find((p) => p.inlineData?.data || p.inline_data?.data);
    if (!img) {
      const reason = json?.candidates?.[0]?.finishReason ?? json?.promptFeedback?.blockReason;
      const text = out.find((p) => p.text)?.text;
      throw new ProviderError(`Gemini returned no image${reason ? ` (${reason})` : ''}${text ? `: ${String(text).slice(0, 200)}` : ''}`, 502, true);
    }
    const data = img.inlineData ?? img.inline_data;
    return { bytes: decodeBase64(data.data), mimeType: data.mimeType ?? data.mime_type ?? 'image/png', model };
  }

  return {
    id: 'gemini',
    label: 'Google Gemini',
    model,
    isConfigured: () => key.length > 0,
    missingConfig: () => (key ? [] : ['GEMINI_API_KEY']),
    edit(req: EditRequest, signal: AbortSignal): Promise<EditResult> {
      return call([{ inline_data: { mime_type: req.mimeType, data: req.imageBase64 } }, { text: req.prompt }], undefined, signal);
    },
    generate(prompt: string, aspectRatio: string, signal: AbortSignal): Promise<EditResult> {
      return call([{ text: prompt }], aspectRatio, signal);
    },
  };
}
