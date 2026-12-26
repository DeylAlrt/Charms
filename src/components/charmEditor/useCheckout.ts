import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getPrice, plainCharmFile, type BaseColor, type Charm } from '../charmEditorUtils';
import { getCatalogueEntry } from '../charmCatalogue';
import { workOutBundle, type BundleItem } from '@/lib/linkBundle';
import { minSpendProblem } from '@/lib/promoRules';
import { isTwinChain } from './twinChains';
import { DELIVERY_OPTIONS, getDeliveryOption, type DeliveryMethod, type PaymentMethod } from './orderOptions';
import { TURNSTILE_SITE_KEY } from './HumanCheck';

/** Extracts a human-readable message from a caught value of unknown shape. */
const getErrorMessage = (err: unknown, fallback = 'Unknown error'): string => {
  if (err && typeof err === 'object') {
    const { text, message } = err as { text?: unknown; message?: unknown };
    if (typeof text === 'string') return text;
    if (typeof message === 'string') return message;
  }
  return typeof err === 'string' ? err : fallback;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

/** The bracelet's single links (not twin chains or the watch), for the bundle offer - priced the same way as on the server (orderPricing.ts).
 *  A Spotify charm counts once (its first half), though it takes two spots. */
function bundleItems(bracelet: Charm[]): BundleItem[] {
  const byFile = new Map<string, BundleItem>();
  for (const item of bracelet) {
    if (!item || item.watchPart !== undefined || isTwinChain(item.filename) || (item.spotify && item.half === 1)) continue;
    const seen = byFile.get(item.filename);
    if (seen) seen.qty += 1;
    else byFile.set(item.filename, { key: item.filename, group: getCatalogueEntry(item.filename)?.category, price: getPrice(item.filename), qty: 1 });
  }
  return [...byFile.values()];
}

type CheckoutContext = {
  bracelet: Charm[];
  maxSlots: number;
  selectedBaseColor: BaseColor;
  subtotal: number;
  /** Called once an order has gone through, to start a fresh bracelet. */
  onOrderPlaced: () => void;
};

/**
 * The cart drawer's full lifecycle: which of its two views is showing,
 * the checkout form's fields, the promo code, and submitting the finished
 * order - mirrors the drawer on navilleracharms.com's collection page
 * (Js_Folder/cart.js). The order is sent to the server, which works out the
 * price and the order email from the bracelet itself.
 */
export function useCheckout({ bracelet, maxSlots, selectedBaseColor, subtotal, onOrderPlaced }: CheckoutContext) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [view, setView] = useState<'items' | 'form'>('items');

  const [email, setEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [deliveryMethod, setDeliveryMethodState] = useState<DeliveryMethod | null>(null);
  const [deliveryOptionId, setDeliveryOptionId] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | null>(null);

  /** Picking pick-up or home delivery settles the option; metro still needs a station. */
  const setDeliveryMethod = (method: DeliveryMethod) => {
    setDeliveryMethodState(method);
    setDeliveryOptionId(method === 'metro' ? '' : DELIVERY_OPTIONS.find(o => o.method === method)!.id);
  };
  const deliveryOption = getDeliveryOption(deliveryOptionId);
  const deliveryFee = deliveryOption?.fee ?? 0;

  const [promoInput, setPromoInput] = useState('');
  const [promoMessage, setPromoMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  // A code with a minimum spend stays here while the cart is below it, and works once it's reached
  const [appliedPromo, setAppliedPromo] = useState<{ code: string; percent: number; minSpend: number | null } | null>(null);
  const [promoChecking, setPromoChecking] = useState(false);

  const [orderStatus, setOrderStatus] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Spam protection: the "I'm human" check and a hidden field only bots fill in.
  const [humanToken, setHumanToken] = useState('');
  const [humanCheckKey, setHumanCheckKey] = useState(0);
  const [website, setWebsite] = useState('');

  // Ziina is paid on Ziina's own page; Cash on Delivery and Bank Transfer
  // just send the order, and the details follow on WhatsApp.
  const [ziinaResult, setZiinaResult] = useState<'success' | 'failed' | 'canceled' | null>(null);

  // The latest onOrderPlaced, for the effect below (which runs once)
  const onOrderPlacedRef = useRef(onOrderPlaced);
  onOrderPlacedRef.current = onOrderPlaced;

  // Back from Ziina's payment page (?ziina=success / cancel / failed): show
  // the result and tidy the address bar. The order itself is only confirmed
  // by the Ziina webhook, which re-checks the payment with Ziina, so editing
  // this address can't create a paid order.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const outcome = params.get('ziina');
    if (!outcome) return;
    if (outcome === 'success') {
      setZiinaResult('success');
      onOrderPlacedRef.current();
    } else if (outcome === 'cancel') {
      setZiinaResult('canceled');
    } else if (outcome === 'failed') {
      setZiinaResult('failed');
    }
    params.delete('ziina');
    const query = params.toString();
    window.history.replaceState(null, '', window.location.pathname + (query ? '?' + query : '') + window.location.hash);
  }, []);

  const openCart = () => {
    setView('items');
    setOrderStatus(null);
    setDrawerOpen(true);
  };
  const closeDrawer = () => setDrawerOpen(false);
  const goToCheckout = () => setView('form');
  const backToItems = () => setView('items');

  /** Checks the code with the server (Supabase). "First order only" is checked again when the order is placed. */
  const applyPromoCode = async () => {
    const code = promoInput.trim().toUpperCase();
    if (!code) {
      setPromoMessage({ text: 'Enter a promo code.', type: 'error' });
      return;
    }
    if (promoChecking) return;
    setPromoChecking(true);
    try {
      const res = await fetch('/api/check-promo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, email, phone: phoneNumber }),
      });
      const data = await res.json().catch(() => ({ success: false }));
      if (!data.success) {
        setAppliedPromo(null);
        setPromoMessage({ text: data.error || "That code isn't valid.", type: 'error' });
        return;
      }
      setAppliedPromo({ code: data.code, percent: data.percent, minSpend: data.minSpend ?? null });
      setPromoMessage(null);
    } catch {
      setPromoMessage({ text: "We couldn't check the code right now. Please try again.", type: 'error' });
    } finally {
      setPromoChecking(false);
    }
  };

  /** The server turned the code down when placing the order: take it off, so the next try goes through without it. */
  const dropPromo = (message: string) => {
    setAppliedPromo(null);
    setPromoInput('');
    setPromoMessage({ text: message, type: 'error' });
  };

  // Bundle offer: 10 Premium links → up to 8 Classic links free (linkBundle.ts)
  const bundle = useMemo(() => workOutBundle(bundleItems(bracelet)), [bracelet]);
  const itemsTotal = round2(subtotal - bundle.saving);

  // The code only takes effect while the items (delivery not counted) reach its minimum spend
  const promoProblem = appliedPromo ? minSpendProblem(appliedPromo.code, appliedPromo.minSpend, itemsTotal) : null;
  const activePromo = appliedPromo && !promoProblem ? appliedPromo : null;
  const shownPromoMessage = appliedPromo
    ? (promoProblem
      ? { text: promoProblem, type: 'error' as const }
      : { text: `"${appliedPromo.code}" applied: ${Math.round(appliedPromo.percent * 100)}% off!`, type: 'success' as const })
    : promoMessage;

  const discount = round2(itemsTotal * (activePromo?.percent ?? 0));
  const subtotalAfterDiscount = round2(itemsTotal - discount);

  // A one-time popup when the 10th Premium link goes on
  const [bundleJustUnlocked, setBundleJustUnlocked] = useState(false);
  const wasUnlocked = useRef(false);
  useEffect(() => {
    if (bundle.unlocked && !wasUnlocked.current) setBundleJustUnlocked(true);
    if (!bundle.unlocked) setBundleJustUnlocked(false);
    wasUnlocked.current = bundle.unlocked;
  }, [bundle.unlocked]);
  const dismissBundleNotice = useCallback(() => setBundleJustUnlocked(false), []);

  const resetForm = () => {
    setEmail('');
    setPhoneNumber('');
    setCustomerName('');
    setDeliveryMethodState(null);
    setDeliveryOptionId('');
    setAddress('');
    setNotes('');
    setPaymentMethod(null);
  };

  /** Plain-language reason the form can't be sent yet, or null when it's complete. */
  const findMissingStep = (): string | null => {
    if (!email || !phoneNumber || !customerName) return 'Please fill in your email, WhatsApp number and name (step 1).';
    if (phoneNumber.length < 7) return 'Please type your full WhatsApp number with the country code (step 1), e.g. 971 50 123 4567.';
    if (!deliveryMethod) return 'Please choose how you want to get your order (step 2).';
    if (!deliveryOption) return 'Please choose a metro station (step 2).';
    if (deliveryOption.needsAddress && !address.trim()) return 'Please type your home address (step 2).';
    if (!paymentMethod) return 'Please choose how you want to pay (step 3).';
    if (TURNSTILE_SITE_KEY && !humanToken) return 'Please tick the "I\'m human" check.';
    return null;
  };

  /** Sends the order to the server; it works out the price and the order email from the bracelet itself. */
  const postOrder = async (url: string): Promise<{ success: boolean; error?: string; redirect_url?: string; orderNumber?: number | null; promoInvalid?: boolean }> => {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName,
          phone: phoneNumber,
          email,
          deliveryOptionId,
          address,
          notes,
          paymentMethod,
          baseColor: selectedBaseColor,
          slots: Array.from({ length: maxSlots }, (_, i) => bracelet[i]?.filename ?? plainCharmFile(selectedBaseColor)),
          // The photo charms' photos, by spot: { "3": { path, crop } }
          photos: Object.fromEntries(bracelet.flatMap((c, i) => (c?.photo ? [[String(i), { path: c.photo.path, crop: c.photo.crop }]] : []))),
          // The Spotify charms' songs, by the spot of their left half: { "5": { track, song, artist, colour, ink } }
          spotify: Object.fromEntries(bracelet.flatMap((c, i) => (c?.spotify && c.half === 0
            ? [[String(i), { track: c.spotify.track, song: c.spotify.song, artist: c.spotify.artist, colour: c.spotify.colour, ink: c.spotify.ink }]]
            : []))),
          promoCode: activePromo?.code ?? '',
          website,
          turnstileToken: humanToken,
        }),
      });
      return await response.json().catch(() => ({ success: false, error: 'No answer from the server. Please try again.' }));
    } finally {
      // Each "I'm human" pass is good for one send.
      setHumanToken('');
      setHumanCheckKey(k => k + 1);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const missing = findMissingStep();
    if (missing || !deliveryOption || !paymentMethod) {
      setOrderStatus({ text: missing ?? 'Please complete every step.', type: 'error' });
      return;
    }

    setSubmitting(true);
    setOrderStatus(null);

    if (paymentMethod === 'ziina') {
      try {
        const data = await postOrder('/api/create-payment-intent');
        if (data.promoInvalid) {
          dropPromo(data.error ?? "That code can't be used.");
          setOrderStatus({ text: `${data.error} The code has been removed. Press the button again to continue without it.`, type: 'error' });
          return;
        }
        if (!data.success || !data.redirect_url) {
          setOrderStatus({ text: 'Could not start online payment: ' + (data.error ?? 'please try again.'), type: 'error' });
          return;
        }
        // Go to Ziina's secure payment page; Ziina sends the customer back to
        // ?ziina=success / cancel / failed (handled in the effect above).
        window.location.assign(data.redirect_url);
        return;
      } catch (error) {
        setOrderStatus({ text: 'Could not start online payment: ' + getErrorMessage(error), type: 'error' });
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // --- Cash on Delivery / Bank Transfer: send the order now, details follow on WhatsApp ---
    try {
      const data = await postOrder('/api/place-order');
      if (data.promoInvalid) {
        dropPromo(data.error ?? "That code can't be used.");
        setOrderStatus({ text: `${data.error} The code has been removed. Press the button again to continue without it.`, type: 'error' });
        return;
      }
      if (!data.success) {
        setOrderStatus({ text: data.error || 'Sorry, something went wrong sending your order. Please try again.', type: 'error' });
        return;
      }
      setOrderStatus({
        text: data.orderNumber
          ? `Thank you! Your order #${data.orderNumber} is sent. We'll message you on WhatsApp soon.`
          : "Thank you! Your order is sent. We'll message you on WhatsApp soon.",
        type: 'success',
      });
      setAppliedPromo(null);
      setPromoInput('');
      setPromoMessage(null);
      resetForm();
      // Leave the thank-you showing for a moment, then close and start a fresh bracelet
      setTimeout(() => {
        setDrawerOpen(false);
        onOrderPlacedRef.current();
      }, 3500);
    } catch (error) {
      console.error('Sending the order failed:', error);
      setOrderStatus({ text: 'Sorry, something went wrong sending your order: ' + getErrorMessage(error), type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const closeZiinaResult = () => {
    const wasSuccess = ziinaResult === 'success';
    setZiinaResult(null);
    if (wasSuccess) {
      resetForm();
      setDrawerOpen(false);
    }
  };

  return {
    drawerOpen,
    view,
    openCart,
    closeDrawer,
    goToCheckout,
    backToItems,
    paymentMethod,
    setPaymentMethod,
    ziinaResult,
    closeZiinaResult,
    form: {
      customerName, setCustomerName,
      phoneNumber, setPhoneNumber,
      email, setEmail,
      deliveryMethod, setDeliveryMethod,
      deliveryOptionId, setDeliveryOptionId,
      deliveryOption,
      address, setAddress,
      notes, setNotes,
    },
    deliveryFee,
    promo: {
      input: promoInput, setInput: setPromoInput,
      message: shownPromoMessage,
      checking: promoChecking,
      apply: applyPromoCode,
    },
    bundle,
    bundleJustUnlocked,
    dismissBundleNotice,
    itemsTotal,
    discount,
    subtotalAfterDiscount,
    orderStatus,
    submitting,
    handleFormSubmit,
    spamGuard: { setHumanToken, humanCheckKey, website, setWebsite },
  };
}
