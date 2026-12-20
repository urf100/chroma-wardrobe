/** Bilder laden, verkleinern und als Pixeldaten bereitstellen – alles lokal. */
export interface LoadedImage {
  canvas: HTMLCanvasElement;
  data: ImageData;
  width: number;
  height: number;
}

export async function loadImage(file: Blob, maxSize = 1280): Promise<LoadedImage> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions).catch(() => createImageBitmap(file));
  const scale = Math.min(1, maxSize / Math.max(bmp.width, bmp.height));
  const width = Math.round(bmp.width * scale);
  const height = Math.round(bmp.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0, width, height);
  bmp.close?.();
  return { canvas, data: ctx.getImageData(0, 0, width, height), width, height };
}

export function canvasToBlob(canvas: HTMLCanvasElement, type = 'image/jpeg', quality = 0.85): Promise<Blob> {
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('toBlob'))), type, quality));
}

/** Verkleinert ein Foto (z. B. für Kleidungsstücke), um Speicher zu sparen. */
export async function shrinkPhoto(file: Blob, maxSize = 900): Promise<Blob> {
  const img = await loadImage(file, maxSize);
  return canvasToBlob(img.canvas, 'image/jpeg', 0.82);
}

/** Pixelkoordinaten aus einem Klick auf ein skaliertes Bild. */
export function eventToImagePoint(e: React.MouseEvent<HTMLElement>, width: number, height: number) {
  const r = e.currentTarget.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * width, y: ((e.clientY - r.top) / r.height) * height };
}
