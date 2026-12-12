import { adminRoute, bodyOf } from '@/lib/admin';
import { deleteOrder, listOrders, setOrderStatus } from '@/lib/adminOrders';

/** The latest orders (?status=… for only one status). */
export const GET = adminRoute(async (request) => ({ orders: await listOrders(request.nextUrl.searchParams.get('status')) }));

/** Changes an order's status: { id, status }. */
export const PATCH = adminRoute(async (request) => {
  const { id, status } = await bodyOf(request);
  return { order: await setOrderStatus(id, status) };
});

/** Deletes an order for good: { id }. */
export const DELETE = adminRoute(async (request) => {
  const { id } = await bodyOf(request);
  await deleteOrder(id);
});
