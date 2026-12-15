import { adminRoute, bodyOf } from '@/lib/admin';
import { discardUploads, reviewUploadLink } from '@/lib/adminReviews';

/**
 * A one-time link to upload a review's file to → { uploadUrl, path }:
 * { kind: 'video', contentType } for a clip, { kind: 'poster' | 'photo' | 'avatar' } for a JPEG.
 */
export const POST = adminRoute(async (request) => reviewUploadLink(await bodyOf(request)));

/** Removes files uploaded for a review that wasn't added after all: { paths }. */
export const DELETE = adminRoute(async (request) => { await discardUploads(await bodyOf(request)); });
