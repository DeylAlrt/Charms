import { NextRequest, NextResponse } from 'next/server';
import { loadLiveProducts } from '@/lib/products';
import { createPaymentIntent } from '@/lib/ziina';
import { checkSpam, noteSend, text } from '@/lib/antiSpam';
import { publicOrigin } from '@/lib/siteUrls';
import { braceletRecord, readBraceletOrder } from '@/lib/builderOrder';
import { DiscountInvalidError, resolveDiscount, saveOrder } from '@/lib/orderStore';
import { checkPhotosUploaded } from '@/lib/photoUploads';

const PAYMENT = { method: 'ziina', label: 'Paid Online (Ziina)' } as const;

/**
 * Starts a Ziina payment for a charm builder order.
 *
 * The order is saved in Supabase as 'awaiting_payment'. /api/ziina-webhook marks it paid and emails the
 * shop once Ziina confirms the payment.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    // Price with the latest products from Supabase (prices, sold out, hidden).
    await loadLiveProducts();
    const spam = await checkSpam(request, body, 'builder-order');
    if (!spam.ok) {
      return spam.silent
        ? NextResponse.json({ success: false, error: 'Could not start online payment.' }, { status: 400 })
        : NextResponse.json({ success: false, error: spam.error }, { status: spam.status });
    }

    // The promo code is checked with Supabase (active, not expired or used up, first order only…)
    let discount;
    try {
      discount = await resolveDiscount(text(body.promoCode, 30).toUpperCase(), text(body.email, 254), text(body.phone, 30));
    } catch (err) {
      if (err instanceof DiscountInvalidError) return NextResponse.json({ success: false, error: err.message, promoInvalid: true }, { status: 400 });
      throw err;
    }

    let order;
    try {
      order = readBraceletOrder(body, discount);
      await checkPhotosUploaded(order.photos);
    } catch (err) {
      // Below the code's minimum spend: the cart takes the code off
      if (err instanceof DiscountInvalidError) return NextResponse.json({ success: false, error: err.message, promoInvalid: true }, { status: 400 });
      return NextResponse.json({ success: false, error: (err as Error).message }, { status: 400 });
    }

    const origin = publicOrigin(request);
    const intent = await createPaymentIntent({
      amountAed: order.priced.total,
      message: `Navillera Charm Bracelet for ${order.customer.name}`,
      successUrl: `${origin}/?ziina=success`,
      cancelUrl: `${origin}/?ziina=cancel`,
      failureUrl: `${origin}/?ziina=failed`,
    });

    const { record } = braceletRecord(order, PAYMENT, intent.id);
    try {
      await saveOrder(record, false);
    } catch (err) {
      if (err instanceof DiscountInvalidError) return NextResponse.json({ success: false, error: err.message, promoInvalid: true }, { status: 400 });
      // Without the saved order, a payment couldn't be matched to it - so don't send the customer to pay.
      console.error('Could not save the Ziina order in Supabase:', err);
      return NextResponse.json({ success: false, error: 'Online payment is unavailable right now. Please choose Cash on Delivery or Bank Transfer.' }, { status: 503 });
    }
    noteSend(request, 'builder-order');

    return NextResponse.json({ success: true, redirect_url: intent.redirect_url });
  } catch (error) {
    console.error('Error creating Ziina payment intent:', error);
    return NextResponse.json({ success: false, error: 'Something went wrong on our side. Please try again, or choose Cash on Delivery or Bank Transfer.' }, { status: 500 });
  }
}
