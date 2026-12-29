import { adminRoute, bodyOf } from '@/lib/admin';
import { countToConfirm, deleteOrder, listOrders, setOrderStatus } from '@/lib/adminOrders';

/** The latest orders (?status=… for only one status), or ?count=1 for how many are to confirm. */
export const GET = adminRoute(async (request) => {
  const query = request.nextUrl.searchParams;
  if (query.get('count')) return { toConfirm: await countToConfirm() };
  return { orders: await listOrders(query.get('status')) };
});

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
