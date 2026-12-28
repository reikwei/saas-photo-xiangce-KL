export const CAPTCHA_CHARSET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const CAPTCHA_LENGTH = 4;

function randomInt(max: number): number {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return arr[0] % max;
}

export function generateCaptchaCode(length = CAPTCHA_LENGTH): string {
  let code = '';
  for (let i = 0; i < length; i++) {
    code += CAPTCHA_CHARSET[randomInt(CAPTCHA_CHARSET.length)];
  }
  return code;
}

export function generateCaptchaId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

const CHAR_COLORS = ['#b91c1c', '#1d4ed8', '#047857', '#7c3aed', '#c2410c', '#0f766e', '#be185d'];
const NOISE_COLORS = ['#fca5a5', '#93c5fd', '#86efac', '#c4b5fd', '#fdba74', '#5eead4', '#f9a8d4'];

export function renderCaptchaSvg(code: string): string {
  const width = 120;
  const height = 44;
  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="captcha">`,
  );
  parts.push(`<rect width="${width}" height="${height}" rx="8" fill="#faf9f6"/>`);
  for (let i = 0; i < 5; i++) {
    const x1 = randomInt(width);
    const y1 = randomInt(height);
    const x2 = randomInt(width);
    const y2 = randomInt(height);
    const color = NOISE_COLORS[randomInt(NOISE_COLORS.length)];
    const strokeWidth = 1 + randomInt(2);
    parts.push(
      `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${strokeWidth}" stroke-opacity="0.55" stroke-linecap="round"/>`,
    );
  }
  for (let i = 0; i < 24; i++) {
    const cx = randomInt(width);
    const cy = randomInt(height);
    const r = 1 + randomInt(2);
    const color = NOISE_COLORS[randomInt(NOISE_COLORS.length)];
    parts.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}" fill-opacity="0.6"/>`);
  }
  const step = width / (code.length + 1);
  for (let i = 0; i < code.length; i++) {
    const x = Math.round(step * (i + 1) + (randomInt(5) - 2));
    const y = 30 + (randomInt(5) - 2);
    const angle = randomInt(31) - 15;
    const color = CHAR_COLORS[randomInt(CHAR_COLORS.length)];
    parts.push(
      `<text x="${x}" y="${y}" fill="${color}" font-family="system-ui, -apple-system, 'Segoe UI', Arial, sans-serif" font-size="24" font-weight="700" text-anchor="middle" transform="rotate(${angle} ${x} ${y})">${code[i]}</text>`,
    );
  }
  parts.push('</svg>');
  return parts.join('');
}
