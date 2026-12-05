/*
 * Turns a drawn or scanned signature into a small PNG for the form, ported from the GAS app's
 * SignaturePage: at most 600 x 200 px, with near-white pixels made see-through so it sits on the line.
 */
export function toPng(source: CanvasImageSource, width: number, height: number): string {
  const scale = Math.min(1, 600 / width, 200 / height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext('2d');
  if (ctx === null) {
    return '';
  }
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < image.data.length; i += 4) {
    const white =
      (image.data[i] ?? 0) > 225 && (image.data[i + 1] ?? 0) > 225 && (image.data[i + 2] ?? 0) > 225;
    if (white) {
      image.data[i + 3] = 0;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas.toDataURL('image/png').split(',')[1] ?? '';
}

/** Sets up a canvas for drawing at twice its size, in dark blue ink. */
export function preparePad(canvas: HTMLCanvasElement): void {
  const box = canvas.getBoundingClientRect();
  canvas.width = box.width * 2;
  canvas.height = box.height * 2;
  const ctx = canvas.getContext('2d');
  if (ctx === null) {
    return;
  }
  ctx.scale(2, 2);
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#0b1f5c';
}
