import { adminRoute, bodyOf } from '@/lib/admin';
import { uploadLink } from '@/lib/adminProducts';

/** A one-time link to upload a photo to: { contentType } → { uploadUrl, original }. */
export const POST = adminRoute(async (request) => uploadLink(String((await bodyOf(request)).contentType)));
