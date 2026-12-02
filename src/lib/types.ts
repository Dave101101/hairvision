export type Catalog = 'men' | 'women' | 'unisex';
export type CatalogPref = 'men' | 'women' | 'all';
export type HairLength = 'short' | 'medium' | 'long' | 'very_long';
export type HairTexture = 'straight' | 'wavy' | 'curly' | 'coily' | 'any';
export type Maintenance = 'low' | 'medium' | 'high';
export type FaceShape = 'oval' | 'round' | 'square' | 'rectangle' | 'heart' | 'diamond' | 'triangle';

export const FACE_SHAPES: FaceShape[] = ['oval', 'round', 'square', 'rectangle', 'heart', 'diamond', 'triangle'];

export interface Category {
  id: string;
  slug: string;
  name: string;
  catalog: Catalog;
  description: string | null;
  sort_order: number;
}

export interface Hairstyle {
  id: string;
  slug: string;
  name: string;
  category_id: string;
  catalog: Catalog;
  description: string;
  image_url: string | null;
  length: HairLength;
  texture: HairTexture;
  maintenance: Maintenance;
  tags: string[];
  suits_face_shapes: string[];
  region: string | null;
  prompt_hint: string | null;
  is_featured: boolean;
  is_active: boolean;
  popularity: number;
}

export interface Preferences {
  lengths?: HairLength[];
  textures?: HairTexture[];
  maintenance?: Maintenance[];
  vibes?: string[];
  natural_texture?: HairTexture;
}

export interface Profile {
  id: string;
  display_name: string | null;
  avatar_path: string | null;
  catalog_preference: CatalogPref;
  preferences: Preferences;
  face_consent: boolean;
  face_consent_at: string | null;
  keep_originals: boolean;
  onboarded: boolean;
}

export interface FaceMeasurements {
  faceLength: number; // normalised to cheekbone width = 1
  foreheadWidth: number;
  cheekboneWidth: number;
  jawWidth: number;
  chinWidth: number;
  lengthToWidth: number;
  jawAngle: number; // degrees, smaller = more angular
}

export interface FaceScan {
  id?: string;
  face_shape: FaceShape;
  confidence: number;
  measurements: FaceMeasurements & { scores: Record<FaceShape, number> };
  created_at?: string;
}

export interface Generation {
  id: string;
  user_id: string;
  kind: 'hairstyle' | 'colour';
  hairstyle_id: string | null;
  colour: { name: string; hex: string } | null;
  provider: string;
  model: string | null;
  status: 'pending' | 'succeeded' | 'failed';
  error: string | null;
  original_path: string | null;
  result_path: string | null;
  is_saved: boolean;
  duration_ms: number | null;
  created_at: string;
  hairstyles?: { name: string; slug: string } | null;
}

export interface Favourite {
  user_id: string;
  hairstyle_id: string;
  collection: string;
  note: string | null;
  created_at: string;
}

export interface WatermarkSettings {
  enabled: boolean;
  text: string;
  opacity: number;
  scale: number; // font size as fraction of image width
  margin: number; // fraction of image width
  color: string;
  shadow: boolean;
}

export interface GenerationLimits {
  daily_per_user: number;
  monthly_per_user: number;
  global_daily: number;
}

export const DEFAULT_WATERMARK: WatermarkSettings = {
  enabled: true,
  text: 'D³ — Dave the Developer',
  opacity: 0.55,
  scale: 0.026,
  margin: 0.025,
  color: '#ffffff',
  shadow: true,
};

export const LENGTH_LABEL: Record<HairLength, string> = { short: 'Short', medium: 'Medium', long: 'Long', very_long: 'Very long' };
export const TEXTURE_LABEL: Record<HairTexture, string> = { straight: 'Straight', wavy: 'Wavy', curly: 'Curly', coily: 'Coily / Kinky', any: 'Any texture' };
export const MAINT_LABEL: Record<Maintenance, string> = { low: 'Low', medium: 'Medium', high: 'High' };
export const CATALOG_LABEL: Record<Catalog, string> = { men: "Men's", women: "Women's", unisex: 'Unisex' };
