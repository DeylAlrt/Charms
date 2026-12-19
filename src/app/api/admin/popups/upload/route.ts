import { adminRoute, bodyOf } from '@/lib/admin';
import { discardPopupUploads, popupUploadLink } from '@/lib/adminPopups';

/** A one-time link to upload a pop-up's photo (a JPEG) to → { uploadUrl, path }. */
export const POST = adminRoute(async () => popupUploadLink());

/** Removes photos uploaded for a pop-up that wasn't saved after all: { paths }. */
export const DELETE = adminRoute(async (request) => { await discardPopupUploads(await bodyOf(request)); });
