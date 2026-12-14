import { getPaymentIntent } from './ziina';
import { sendOrderNotificationEmail } from './emailNotify';
import { markEmailSent, markOrderPaid, orderLinkToken, withOrderNumber } from './orderStore';
import { supabase } from './supabaseServer';

/**
 * Confirming Ziina payments. The payment's status always comes from Ziina
 * itself (server to server, with the secret key), never from a request.
 * A completed payment marks its order 'paid' and sends the order email, once.
 */

export type Confirmation =
  | { action: 'ignored'; status: string }        // not paid (yet)
  | { action: 'no_order' }                       // paid, but no order has this payment
  | { action: 'already_processed' }
  | { action: 'order_confirmed'; orderNumber: number };

/** Asks Ziina about a payment; if it's completed, marks its order paid and emails it. Safe to repeat. */
export async function confirmZiinaPayment(paymentIntentId: string): Promise<Confirmation> {
  const intent = await getPaymentIntent(paymentIntentId);
  if (intent.status !== 'completed') return { action: 'ignored', status: intent.status };

  const order = await markOrderPaid(paymentIntentId);
  if (!order) return { action: 'no_order' };
  if (order.email_sent) return { action: 'already_processed' };

  const token = await orderLinkToken(order.id).catch(() => null);
  await sendOrderNotificationEmail(withOrderNumber(order.email_params, order.order_number, token), order.email_template);
  await markEmailSent(order.id);
  return { action: 'order_confirmed', orderNumber: order.order_number };
}

const RECENT_DAYS = 3;   // card payments older than this that never went through are left alone
const AT_MOST = 15;

/**
 * For the admin's Orders list: asks Ziina about the recent card orders that
 * aren't confirmed yet, so paid ones show as Paid even if Ziina's own call
 * (the webhook) never arrived. Never throws.
 */
export async function settleRecentZiinaOrders(): Promise<void> {
  try {
    const since = new Date(Date.now() - RECENT_DAYS * 86_400_000).toISOString();
    const waiting = await supabase<{ ziina_payment_id: string }[]>(
      `/rest/v1/orders?select=ziina_payment_id&status=eq.awaiting_payment&payment_method=eq.ziina&ziina_payment_id=not.is.null&created_at=gte.${since}&order=created_at.desc&limit=${AT_MOST}`,
    );
    const results = await Promise.allSettled(waiting.map(o => confirmZiinaPayment(o.ziina_payment_id)));
    results.forEach(r => { if (r.status === 'rejected') console.error('Could not check a Ziina payment:', r.reason); });
  } catch (err) {
    console.error('Could not check the waiting Ziina payments:', err);
  }
}
