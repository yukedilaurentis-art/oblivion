export interface ProcessedImageResult {
  dataUrl: string;
  isAnimatedGif: boolean;
  sizeBytes: number;
}

const ALLOWED_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Falha ao ler a imagem.'));
      }
    };
    reader.onerror = () => reject(new Error('Falha ao ler a imagem.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Não foi possível carregar a imagem.'));
    img.src = src;
  });
}

function estimateBase64Bytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl.length;
  return dataUrl.length;
}

/**
 * Processes a gallery image for profile avatar or banner storage in Firestore.
 * - Preserves animated GIFs untouched if within maxDataUrlLength.
 * - Compresses JPG/JPEG/PNG/WEBP via canvas to fit cleanly under Firestore limits.
 */
export async function processProfileImage(
  file: File,
  kind: 'avatar' | 'banner'
): Promise<ProcessedImageResult> {
  const mime = (file.type || '').toLowerCase();
  if (!ALLOWED_TYPES.has(mime)) {
    throw new Error('Formato inválido. Use JPG, PNG, WEBP ou GIF.');
  }

  const maxDataUrlLength = kind === 'avatar' ? 340000 : 440000;

  // Preserve animated GIFs directly without canvas flattening
  if (mime === 'image/gif') {
    if (file.size > Math.floor((maxDataUrlLength * 3) / 4)) {
      throw new Error(
        kind === 'avatar'
          ? 'GIF muito grande para avatar (máx. ~245 KB).'
          : 'GIF muito grande para banner (máx. ~320 KB).'
      );
    }
    const headerBytes = new Uint8Array(await file.slice(0, 6).arrayBuffer());
    const signature = String.fromCharCode(...headerBytes);
    if (signature !== 'GIF87a' && signature !== 'GIF89a') {
      throw new Error('Arquivo GIF inválido.');
    }
    const rawDataUrl = await readFileAsDataUrl(file);
    if (!/^data:image\/gif;base64,R0lGOD/.test(rawDataUrl)) {
      throw new Error('Arquivo GIF inválido.');
    }
    const normalized = rawDataUrl;
    if (normalized.length > maxDataUrlLength) {
      throw new Error('GIF excede o limite de armazenamento.');
    }
    return {
      dataUrl: normalized,
      isAnimatedGif: true,
      sizeBytes: estimateBase64Bytes(normalized),
    };
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImage(rawDataUrl);

  const targetMaxW = kind === 'avatar' ? 512 : 960;
  const targetMaxH = kind === 'avatar' ? 512 : 420;
  const qualitySteps = [0.84, 0.72, 0.6, 0.48, 0.36];
  const scaleSteps = [1, 0.85, 0.7, 0.55];

  const baseScale = Math.min(1, targetMaxW / img.width, targetMaxH / img.height);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Falha ao processar imagem.');
  }

  for (const s of scaleSteps) {
    const w = Math.max(64, Math.round(img.width * baseScale * s));
    const h = Math.max(64, Math.round(img.height * baseScale * s));
    canvas.width = w;
    canvas.height = h;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    for (const q of qualitySteps) {
      let out = canvas.toDataURL('image/webp', q);
      if (!out.startsWith('data:image/webp')) {
        out = canvas.toDataURL('image/jpeg', q);
      }
      if (out.length <= maxDataUrlLength) {
        return {
          dataUrl: out,
          isAnimatedGif: false,
          sizeBytes: estimateBase64Bytes(out),
        };
      }
    }
  }

  throw new Error('Não foi possível comprimir a imagem o suficiente.');
}
