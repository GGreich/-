export const DEFAULT_FONT_COLOR_LIGHT = '#6D28D9';
export const DEFAULT_FONT_COLOR_DARK = '#A78BFA';

export const ALLOWED_FONT_SWATCHES: { name: string; hex: string; premiumOnly?: boolean }[] = [
  { name: 'Фиолетовый', hex: '#8B5CF6' },
  { name: 'Насыщенный фиолетовый', hex: '#6D28D9' },
  { name: 'Светло-фиолетовый', hex: '#C084FC' },
  { name: 'Индиго', hex: '#6366F1' },
  { name: 'Синий', hex: '#3B82F6' },
  { name: 'Голубой', hex: '#06B6D4' },
  { name: 'Изумрудный', hex: '#10B981' },
  { name: 'Золотой', hex: '#F59E0B', premiumOnly: true },
  { name: 'Белый', hex: '#FFFFFF' },
  { name: 'Чёрный', hex: '#111111' },
];

const BLOCKED_EXACT_REDS = new Set([
  '#ff0000',
  '#ef4444',
  '#dc2626',
  '#b91c1c',
  '#991b1b',
  '#f87171',
  '#e11d48',
  '#be123c',
]);

export function isForbiddenRedColor(hex: string): boolean {
  const normalized = hex.trim().toLowerCase();
  if (!/^#[0-9a-f]{6}$/.test(normalized)) return true;
  if (BLOCKED_EXACT_REDS.has(normalized)) return true;

  const r = parseInt(normalized.slice(1, 3), 16);
  const g = parseInt(normalized.slice(3, 5), 16);
  const b = parseInt(normalized.slice(5, 7), 16);

  const rNorm = r / 255;
  const gNorm = g / 255;
  const bNorm = b / 255;
  const max = Math.max(rNorm, gNorm, bNorm);
  const min = Math.min(rNorm, gNorm, bNorm);
  const delta = max - min;
  const lightness = (max + min) / 2;

  if (delta === 0) return false;

  const saturation =
    lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min);

  let hue = 0;
  if (max === rNorm) {
    hue = ((gNorm - bNorm) / delta + (gNorm < bNorm ? 6 : 0)) * 60;
  } else if (max === gNorm) {
    hue = ((bNorm - rNorm) / delta + 2) * 60;
  } else {
    hue = ((rNorm - gNorm) / delta + 4) * 60;
  }

  // Block crimson / scarlet / red-rose tones
  const isRedHue = hue <= 18 || hue >= 342;
  if (isRedHue && saturation >= 0.28 && lightness <= 0.78) {
    return true;
  }
  if (r >= 165 && r > g * 1.45 && r > b * 1.45) {
    return true;
  }
  return false;
}
