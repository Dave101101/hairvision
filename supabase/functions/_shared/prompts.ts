// Prompts are built server-side from catalogue data so users cannot inject instructions.

const IDENTITY_RULES = [
  'This is a photo edit, not a new image: keep the exact same person.',
  "Do NOT change the person's face, facial structure, eyes, nose, lips, skin tone, complexion, age, expression, makeup, ears, head pose, body, clothing, jewellery, background or lighting.",
  'Only the hair region may change. Keep the same camera angle, framing, resolution and photographic style.',
  'The result must be photorealistic: natural hairline, believable individual strands, correct shadows and consistent lighting.',
  'Do not add text, logos, borders or watermarks.',
].join(' ');

const LENGTH: Record<string, string> = { short: 'short', medium: 'medium length (around ear to shoulder)', long: 'long (past the shoulders)', very_long: 'very long (mid-back or longer)' };

export interface StyleForPrompt {
  name: string;
  description: string;
  length: string;
  texture: string;
  tags: string[];
  region: string | null;
  prompt_hint: string | null;
}

export interface ColourForPrompt {
  name: string;
  hex: string;
}

export function buildPrompt(style: StyleForPrompt | null, colour: ColourForPrompt | null): string {
  const parts: string[] = [];
  if (style) {
    parts.push(`Change the person's hairstyle to "${style.name}": ${style.description}`);
    parts.push(`Hair length: ${LENGTH[style.length] ?? style.length}.`);
    if (style.texture !== 'any') parts.push(`Hair texture: ${style.texture}.`);
    if (style.region) parts.push(`This is a style associated with ${style.region}; render it authentically.`);
    if (style.prompt_hint) parts.push(style.prompt_hint);
    parts.push('Fit the hairstyle naturally to the person’s head shape and hairline.');
  }
  if (colour) {
    if (style) parts.push(`Colour the new hair ${colour.name} (approximately ${colour.hex}), with natural dimension and highlights.`);
    else parts.push(`Recolour ONLY the person's existing hair to ${colour.name} (approximately ${colour.hex}). Keep the exact same hairstyle, cut, length, curl pattern, texture and volume. Keep natural dimension and highlights; do not tint skin, eyebrows or background.`);
  }
  parts.push(IDENTITY_RULES);
  return parts.join(' ');
}

export interface PreviewStyle extends StyleForPrompt {
  catalog: 'men' | 'women' | 'unisex';
}

/** Catalogue preview photo: a fictional model wearing the style, studio lit, hair fully visible. */
export function buildPreviewPrompt(style: PreviewStyle): string {
  const person = style.catalog === 'men' ? 'a young adult Black African man' : style.catalog === 'women' ? 'a young adult Black African woman' : 'a young adult Black African person';
  const parts = [
    `Professional salon lookbook photograph of ${person} wearing the hairstyle "${style.name}": ${style.description}`,
    `Hair length: ${LENGTH[style.length] ?? style.length}.`,
  ];
  if (style.texture !== 'any') parts.push(`Hair texture: ${style.texture}.`);
  if (style.region) parts.push(`This is a style associated with ${style.region}; render it authentically and respectfully.`);
  if (style.prompt_hint) parts.push(style.prompt_hint);
  parts.push(
    'Head-and-shoulders portrait, slight three-quarter angle so the shape of the cut and its sides are clearly visible. The entire hairstyle must be in frame and in sharp focus, it is the subject of the photo.',
    'Soft warm studio lighting, plain warm dark brown seamless backdrop, simple neutral top, natural relaxed expression, realistic skin texture.',
    'Photorealistic, high-end editorial quality, 85mm lens look. The person is fictional, not a celebrity. No text, logos, watermarks, borders or collage: a single photo.',
  );
  return parts.join(' ');
}
