/** Pictures in the admin panel: made into JPEGs in the browser, then uploaded to one-time links. */

/**
 * Turns a picture into a JPEG: at most `side` pixels across, or, with `square`,
 * cut to a square from its middle. Phone photos come out the right way up.
 */
export async function readPicture(file: File, side: number, square = false): Promise<Blob> {
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const crop = Math.min(image.width, image.height);
  const sw = square ? crop : image.width;
  const sh = square ? crop : image.height;
  const scale = Math.min(1, side / Math.max(sw, sh));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(sw * scale);
  canvas.height = Math.round(sh * scale);
  const g = canvas.getContext('2d');
  if (!g) throw new Error('no canvas');
  g.fillStyle = '#fff';   // a see-through PNG gets a white ground, not black
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2, sw, sh, 0, 0, canvas.width, canvas.height);
  image.close();
  return new Promise((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error('no jpeg'))), 'image/jpeg', 0.86));
}

export const PICTURE_ERROR = 'This picture can’t be opened here. Please save it as a JPEG or PNG (sending it to yourself on WhatsApp and saving it from there does this).';

/** Uploads a file to a one-time link, telling `onProgress` how far it is (0–1). */
export function put(url: string, file: Blob, type: string, onProgress?: (part: number) => void): Promise<boolean> {
  return new Promise(resolve => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.setRequestHeader('Content-Type', type);
    xhr.upload.onprogress = e => e.lengthComputable && onProgress?.(e.loaded / e.total);
    xhr.onload = () => resolve(xhr.status >= 200 && xhr.status < 300);
    xhr.onerror = () => resolve(false);
    xhr.send(file);
  });
}
