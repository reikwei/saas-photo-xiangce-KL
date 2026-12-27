import { RESERVED_SLUGS, SLUG_MAX_LENGTH, SLUG_MIN_LENGTH } from './constants';

export type SlugCheckReason = 'invalid' | 'reserved' | 'taken';

export function normalizeSlug(input: string): string {
  return input.trim().toLowerCase();
}

export function isValidSlugFormat(slug: string): boolean {
  if (slug.length < SLUG_MIN_LENGTH || slug.length > SLUG_MAX_LENGTH) return false;
  if (!/^[a-z0-9-]+$/.test(slug)) return false;
  if (slug.startsWith('-') || slug.endsWith('-')) return false;
  if (slug.includes('--')) return false;
  return true;
}

export function isReservedSlug(slug: string): boolean {
  return RESERVED_SLUGS.has(slug);
}

export function validateSlug(input: string): { ok: true; slug: string } | { ok: false; reason: 'invalid' | 'reserved' } {
  const slug = normalizeSlug(input);
  if (isReservedSlug(slug)) return { ok: false, reason: 'reserved' };
  if (!isValidSlugFormat(slug)) return { ok: false, reason: 'invalid' };
  return { ok: true, slug };
}

const RANDOM_SLUG_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

export function generateRandomSlug(length = 6): string {
  for (let attempt = 0; attempt < 20; attempt++) {
    const bytes = crypto.getRandomValues(new Uint8Array(length));
    let out = '';
    for (let i = 0; i < length; i++) out += RANDOM_SLUG_ALPHABET[bytes[i] % RANDOM_SLUG_ALPHABET.length];
    if (isValidSlugFormat(out) && !isReservedSlug(out)) return out;
  }
  return `shop${Date.now().toString(36).slice(-4)}`;
}
