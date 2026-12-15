import { adminRoute, bodyOf } from '@/lib/admin';
import { addReview, braceletNames, listReviews, moveReview, removeReview, updateReview } from '@/lib/adminReviews';

/** The homepage's customer reviews (see src/lib/adminReviews.ts). */

/** Every review, and the pre-made bracelets for the "Wearing" choice. */
export const GET = adminRoute(async () => {
  const [reviews, bracelets] = await Promise.all([listReviews(), braceletNames()]);
  return { reviews, bracelets };
});

/** Adds a review: { name, quote?, wearing?, avatar_path?, video_path + poster_path or photo_path } (the files already uploaded). */
export const POST = adminRoute(async (request) => ({ review: await addReview(await bodyOf(request)) }));

/** Changes a review: { id, name?, quote?, wearing?, is_visible?, avatar_path?, video_path/poster_path/photo_path? }, or moves it: { id, direction: 'earlier' | 'later' }. */
export const PATCH = adminRoute(async (request) => {
  const body = await bodyOf(request);
  return 'direction' in body ? { reviews: await moveReview(body) } : { review: await updateReview(body) };
});

/** Removes a review and its files: { id }. */
export const DELETE = adminRoute(async (request) => { await removeReview(await bodyOf(request)); });
