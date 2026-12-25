const MAX_DIM = 500;
const MAX_DATA_LENGTH = 340_000;

export function isSafeImageUrl(url: string | undefined): boolean {
  if (!url) return false;
  if (url.startsWith('/api/avatars/') || url.startsWith('/api/station-avatars/')) {
    return /^\/api\/(?:station-)?avatars\/[A-Z0-9]{4}\/[A-Za-z0-9_-]+(\?v=\d+)?$/.test(url);
  }
  if (url.startsWith('data:image/')) {
    return /^data:image\/(webp|jpeg|jpg|png|gif);base64,[A-Za-z0-9+/=]+$/.test(url);
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export async function compressImageFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Sélectionne un fichier image valide (JPG, PNG, WebP, GIF).');
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('L’image est trop lourde (12 Mo max avant compression).');
  }

  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Impossible de lire cette image.'));
      el.src = bitmapUrl;
    });

    const scale = Math.min(1, MAX_DIM / Math.max(img.width, img.height));
    const targetW = Math.max(1, Math.round(img.width * scale));
    const targetH = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Compression indisponible sur ce navigateur.');
    ctx.drawImage(img, 0, 0, targetW, targetH);

    // Prefer WebP quality 0.7, fallback to JPEG if too large or unsupported
    let dataUrl = canvas.toDataURL('image/webp', 0.7);
    if (!dataUrl.startsWith('data:image/webp') || dataUrl.length > MAX_DATA_LENGTH) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.7);
    }
    if (dataUrl.length > MAX_DATA_LENGTH) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.52);
    }
    if (dataUrl.length > MAX_DATA_LENGTH) {
      throw new Error('Image encore trop volumineuse après compression. Essaie une image plus simple.');
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

const AVATAR_SIZE = 128;
const MAX_AVATAR_LENGTH = 70_000;

export async function compressAvatarFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Sélectionne une photo valide (JPG, PNG, WebP).');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('La photo est trop lourde (15 Mo max).');
  }

  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Impossible de lire cette photo.'));
      el.src = bitmapUrl;
    });

    // Center-crop square
    const side = Math.min(img.width, img.height);
    const sx = (img.width - side) / 2;
    const sy = (img.height - side) / 2;

    const canvas = document.createElement('canvas');
    canvas.width = AVATAR_SIZE;
    canvas.height = AVATAR_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Compression indisponible sur ce navigateur.');
    ctx.drawImage(img, sx, sy, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);

    let dataUrl = canvas.toDataURL('image/webp', 0.68);
    if (!dataUrl.startsWith('data:image/webp') || dataUrl.length > MAX_AVATAR_LENGTH) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.68);
    }
    if (dataUrl.length > MAX_AVATAR_LENGTH) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.5);
    }
    if (dataUrl.length > MAX_AVATAR_LENGTH) {
      throw new Error('Photo trop volumineuse après compression.');
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}
