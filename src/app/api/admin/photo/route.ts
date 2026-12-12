import { adminRoute, AdminError } from '@/lib/admin';
import { readCharmPhoto } from '@/lib/photoCharms';
import { removeUnusedPhotos, signedPhotoUrl } from '@/lib/photoUploads';

/** A link to a customer's photo (?path=uploads/…), good for an hour. */
export const GET = adminRoute(async (request) => {
  const path = request.nextUrl.searchParams.get('path') ?? '';
  if (!readCharmPhoto({ path, crop: { x: 0, y: 0, w: 1, h: 1 } })) throw new AdminError('That is not a customer photo.');
  return { url: await signedPhotoUrl(path) };
});

/** Deletes customer photos that never ended up in an order (the Orders tab calls this). */
export const POST = adminRoute(async () => ({ removed: await removeUnusedPhotos() }));
