import { adminRoute, bodyOf } from '@/lib/admin';
import { addUser, listUsers, removeUser, updateUser } from '@/lib/adminUsers';

/** The admin panel's users. Owners only (see src/lib/adminUsers.ts). */

export const GET = adminRoute(async () => ({ users: await listUsers() }), { ownerOnly: true });

/** Adds a user: { email, name, access: 'view' | 'edit' }. */
export const POST = adminRoute(async (request) => ({ user: await addUser(await bodyOf(request)) }), { ownerOnly: true });

/** Renames a user or changes their access: { email, name?, access? }. */
export const PATCH = adminRoute(async (request) => ({ user: await updateUser(await bodyOf(request)) }), { ownerOnly: true });

/** Removes a user: { email }. */
export const DELETE = adminRoute(async (request) => { await removeUser(await bodyOf(request)); }, { ownerOnly: true });
