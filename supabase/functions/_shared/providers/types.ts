// Provider contract. To add a new AI image-editing service, implement this interface
// in a new file and register it in ./index.ts — nothing else in the app changes.
export interface EditRequest {
  imageBase64: string; // raw base64 (no data: prefix)
  mimeType: string; // image/jpeg | image/png | image/webp
  prompt: string;
  /** Small copy (≤ 508px) for providers with input size limits. */
  small?: { base64: string; mimeType: string; width: number; height: number };
}

export interface EditResult {
  bytes: Uint8Array;
  mimeType: string;
  model: string;
}

export interface ImageEditProvider {
  id: string;
  label: string;
  model: string;
  isConfigured(): boolean;
  /** Human-readable reason shown to admins when not configured. */
  missingConfig(): string[];
  edit(req: EditRequest, signal: AbortSignal): Promise<EditResult>;
  /** Text-to-image (used by admins to create catalogue preview photos). */
  generate(prompt: string, aspectRatio: string, signal: AbortSignal): Promise<EditResult>;
}

export class ProviderError extends Error {
  constructor(message: string, public status = 502, public retryable = true) {
    super(message);
  }
}
