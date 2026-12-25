export function sanitizeText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

export function sanitizeRoomCode(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
}

export function normalizeFrenchWord(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, ' ')
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/-/g, ' ')
    .replace(/^(le|la|les|un|une|des|l|d)\s+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, (_, i) => [i]);
  for (let j = 1; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[m][n];
}

export function isCloseFrenchMatch(guess: string, target: string): boolean {
  const g = normalizeFrenchWord(guess);
  const t = normalizeFrenchWord(target);
  if (!g || !t) return false;
  if (g === t) return true;
  // Accept containing full target word only if lengths are close
  if (t.length >= 4 && Math.abs(g.length - t.length) <= 3 && (g.includes(t) || t.includes(g))) {
    return true;
  }
  const dist = levenshtein(g, t);
  if (t.length >= 9) return dist <= 2;
  if (t.length >= 5) return dist <= 1;
  return dist === 0;
}

const MAX_DATA_IMAGE_LENGTH = 360_000; // ~270 KB binary

export function validateImageUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;

  // Allow strictly raster data URLs produced by client-side canvas compression
  if (trimmed.startsWith('data:')) {
    if (trimmed.length > MAX_DATA_IMAGE_LENGTH) return undefined;
    const match = /^data:image\/(webp|jpeg|jpg|png|gif);base64,[A-Za-z0-9+/=]+$/.test(trimmed);
    return match ? trimmed : undefined;
  }

  // Allow only http(s) URLs with reasonable length
  if (trimmed.length > 1000) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return undefined;
    }
    return parsed.toString();
  } catch {
    return undefined;
  }
}

export function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

const MAX_AVATAR_DATA_LENGTH = 90_000; // ~67 KB binary max for 160x160 profile photo

export function validateAvatarPhoto(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (trimmed.length > MAX_AVATAR_DATA_LENGTH) return undefined;
  const ok = /^data:image\/(webp|jpeg|jpg|png);base64,[A-Za-z0-9+/=]+$/.test(trimmed);
  return ok ? trimmed : undefined;
}

export function extractTailSnippet(text: string, maxWords: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return '…';
  // Prefer the tail after the last strong punctuation if it still carries enough context
  const words = clean.split(' ');
  const count = Math.min(words.length, Math.max(3, Math.min(16, maxWords)));
  const snippet = words.slice(-count).join(' ');
  return words.length > count ? `… ${snippet}` : snippet;
}
