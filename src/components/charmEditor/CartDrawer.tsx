"use client";

import Image from "next/image";
import { getPrice, getWasPrice, type Charm } from '../charmEditorUtils';
import type { useCheckout } from './useCheckout';
import { DELIVERY_METHODS, DELIVERY_OPTIONS, PAYMENT_OPTIONS, formatFee } from './orderOptions';
import { thumbUrl } from './stripImages';
import HumanCheck, { HoneypotField } from './HumanCheck';
import Icon, { type IconName } from './Icon';
import { bundleMessage } from '@/lib/linkBundle';
import { photoFrameFor, photoKindOf } from '@/lib/photoCharms';
import { PhotoCharmPicture } from './PhotoSheet';
import { SpotifyCharmArt } from './SpotifyCharm';

// 16px+ text on form fields keeps iOS Safari from zooming in when they're tapped.
const LABEL = 'flex flex-col gap-1.5 text-base font-semibold text-gray-700';
const INPUT = 'min-h-[50px] px-4 border-2 border-navy rounded-xl text-base font-normal text-navy outline-none focus:border-accent-blue';

function StepHeading({ number, title }: { number: number; title: string }) {
  return (
    <h3 className="flex items-center gap-2.5 text-navy text-lg font-bold">
      <span className="w-8 h-8 flex-shrink-0 rounded-full bg-navy text-white flex items-center justify-center text-base">{number}</span>
      {title}
    </h3>
  );
}

type OptionCardProps = {
  selected: boolean;
  onClick?: () => void;
  icon?: IconName;
  title: string;
  detail: string;
  price?: string;
  disabled?: boolean;
};

/** A big tap-to-choose card that behaves like a radio button. */
function OptionCard({ selected, onClick, icon, title, detail, price, disabled }: OptionCardProps) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      onClick={onClick}
      className={`w-full min-h-16 flex items-center gap-3 px-4 py-3 rounded-2xl border-2 text-left transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
        selected ? 'border-navy bg-sky-tint-light' : 'border-sky-tint bg-white hover:border-pastel-blue'
      }`}
    >
      {icon && (
        <span className={`w-10 h-10 flex-shrink-0 rounded-xl flex items-center justify-center ${selected ? 'bg-white text-navy' : 'bg-sky-tint-light text-navy'}`}>
          <Icon name={icon} className="w-6 h-6" />
        </span>
      )}
      <span className="flex-1 min-w-0 flex flex-col">
        <span className="font-bold text-navy text-base">{title}</span>
        <span className="text-sm text-muted">{detail}</span>
      </span>
      {price && <span className={`flex-shrink-0 font-bold text-base ${price === 'FREE' ? 'text-success' : 'text-navy'}`}>{price}</span>}
      <span
        aria-hidden
        className={`w-6 h-6 flex-shrink-0 rounded-full border-2 flex items-center justify-center ${selected ? 'bg-navy border-navy text-white' : 'border-sky-tint'}`}
      >
        {selected && <Icon name="check" className="w-3.5 h-3.5" strokeWidth={3} />}
      </span>
    </button>
  );
}

/** Progress towards (or use of) the bundle offer: 10 Premium links → 8 free Classic links. */
function BundleProgress({ text, unlocked }: { text: string; unlocked: boolean }) {
  return (
    <p role="status" className={`flex items-start gap-2 rounded-2xl px-4 py-3 text-sm font-semibold text-navy ${unlocked ? 'bg-pink-soft' : 'bg-sky-tint'}`}>
      <Icon name="sparkles" className="w-4 h-4 mt-0.5 flex-shrink-0 text-accent-blue" />
      <span>{text}</span>
    </p>
  );
}

/** "Free Classic links (8)  -28.00 AED" in the price details, once some are free. */
function BundleRow({ saving, count }: { saving: number; count: number }) {
  if (saving <= 0) return null;
  return (
    <div className="flex justify-between text-navy mb-1.5">
      <span>Free Classic charms ({count})</span>
      <span className="text-success font-semibold">-{saving.toFixed(2)} AED</span>
    </div>
  );
}

/** A photo charm's picture with the customer's photo in it. */
function CartPhotoThumb({ charm }: { charm: Charm }) {
  const kind = photoKindOf(charm.category);
  if (!kind || !charm.photo) return null;
  return <PhotoCharmPicture kind={kind} frame={photoFrameFor(kind, charm.filename)} src={charm.photo.preview} crop={{ x: 0, y: 0, w: 1, h: 1 }} className="w-full" />;
}

type CartDrawerProps = {
  checkout: ReturnType<typeof useCheckout>;
  bracelet: Charm[];
  subtotal: number;
  onDecrement: (filename: string) => void;
  onIncrement: (charm: Charm) => void;
  onRemoveAll: (filename: string) => void;
  /** Takes off one exact charm (a photo charm). */
  onRemoveOne: (id: string) => void;
};

/** Groups the bracelet's charms by filename with counts, for the cart's quantity view. */
function groupCartItems(bracelet: Charm[]) {
  const cartItems: Record<string, { item: Charm; count: number }> = {};
  bracelet.forEach(item => {
    // A twin chain is one item in the cart (sold as a pair), counted on its first half
    // A watch is one item too (it covers 6 spots), counted on its first part
    if (!item || item.half === 1 || (item.watchPart ?? 0) > 0) return;
    // Every photo charm is its own line (its own photo), and every Spotify charm (its own song)
    const key = item.photo ? `photo:${item.id}` : item.spotify ? `spotify:${item.pairId}` : item.filename;
    if (cartItems[key]) {
      cartItems[key].count++;
    } else {
      cartItems[key] = { item, count: 1 };
    }
  });
  return Object.values(cartItems);
}

/**
 * The cart, as a single right-side sliding drawer with two views (items,
 * then the order form) - the same structure as the drawer on
 * navilleracharms.com's collection page (Css_Folder/cart.css,
 * Js_Folder/cart.js), rather than two separate centered popups.
 */
export default function CartDrawer({ checkout, bracelet, subtotal, onDecrement, onIncrement, onRemoveAll, onRemoveOne }: CartDrawerProps) {
  const items = groupCartItems(bracelet).filter(({ item }) => !item.isPlaceholder);
  const isEmpty = items.length === 0;
  const { bundle } = checkout;
  const bundleText = bundleMessage(bundle);

  return (
    <>
      <div
        className={`fixed inset-0 bg-navy/45 backdrop-blur-sm z-40 transition-opacity duration-300 ${checkout.drawerOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
        onClick={checkout.closeDrawer}
      />
      <aside
        aria-label="Shopping cart"
        className={`fixed top-0 right-0 h-full w-full max-w-[400px] bg-white shadow-2xl z-50 flex flex-col transition-[translate,visibility] duration-300 ease-in-out ${checkout.drawerOpen ? 'translate-x-0' : 'translate-x-full invisible'}`}
      >
        <div className="flex items-center justify-between px-5 pt-5 pb-4 bg-navy text-white flex-shrink-0">
          <h2 className="text-xl font-serif italic">My Cart</h2>
          <button
            type="button"
            onClick={checkout.closeDrawer}
            aria-label="Close cart"
            className="w-11 h-11 rounded-full flex items-center justify-center text-2xl hover:bg-white/10 transition-colors"
          >
            &times;
          </button>
        </div>

        {checkout.view === 'items' ? (
          <>
            {isEmpty ? (
              <p className="flex-1 flex items-center justify-center text-center px-6 text-muted text-sm">
                Your cart is empty. Tap a charm below to add it to your bracelet.
              </p>
            ) : (
              <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 flex flex-col gap-3.5">
                {bundleText && <BundleProgress text={bundleText} unlocked={bundle.unlocked} />}
                {items.map(({ item, count }) => {
                  const free = bundle.freeQty.get(item.filename) ?? 0;
                  const was = item.watchPart === undefined ? getWasPrice(item.filename) : undefined;
                  const own = item.photo || item.spotify;   // one of a kind: its own line, taken off on its own
                  return (
                  <div key={own ? item.id : item.filename} className="cart-line-in relative flex items-center gap-4 p-4 rounded-2xl bg-sky-tint-light">
                    <button
                      onClick={() => (own ? onRemoveOne(item.id) : onRemoveAll(item.filename))}
                      aria-label={`Remove ${item.displayName}`}
                      className="pop absolute top-3 right-3.5 text-muted hover:text-danger text-xl leading-none"
                    >
                      &times;
                    </button>
                    <div className="w-[72px] h-[72px] flex-shrink-0 rounded-xl bg-white flex items-center justify-center overflow-hidden">
                      {item.spotify ? <SpotifyCharmArt filename={item.filename} pick={item.spotify} className="w-[64px]" /> : item.photo ? <CartPhotoThumb charm={item} /> : (
                        <Image src={thumbUrl(item.filename)} alt="" width={60} height={60} className="w-full h-full object-contain" unoptimized />
                      )}
                    </div>
                    <div className="flex-1 min-w-0 pr-6 flex flex-col gap-0.5">
                      <span className="font-bold text-navy truncate">{item.displayName}</span>
                      {item.category && <span className="text-sm text-muted truncate">{item.category}</span>}
                      {item.watchPart !== undefined ? (
                        // Only ever one watch, so no quantity buttons (× above takes it off)
                        <span className="text-sm text-muted mt-1.5">In the middle of your bracelet</span>
                      ) : item.spotify ? (
                        // Its own song: no quantity buttons (add another from the list)
                        <span className="text-sm text-navy mt-1.5 truncate">
                          <span className="font-semibold">{item.spotify.song}</span>
                          <span className="text-muted"> · {item.spotify.artist}</span>
                        </span>
                      ) : item.photo ? (
                        // Each photo charm has its own photo: no quantity buttons (add another from the list)
                        <span className="text-sm text-muted mt-1.5">With your photo</span>
                      ) : (
                      <div className="flex items-center gap-2.5 mt-1.5">
                        <span className="text-sm text-muted">Qty:</span>
                        <button
                          onClick={() => onDecrement(item.filename)}
                          aria-label={`One less ${item.displayName}`}
                          className="pop w-8 h-8 rounded-full border border-pastel-blue bg-white text-navy flex items-center justify-center hover:bg-sky-tint-light"
                        >
                          &minus;
                        </button>
                        <span className="min-w-[20px] text-center font-bold text-navy">{count}</span>
                        <button
                          onClick={() => onIncrement(item)}
                          aria-label={`One more ${item.displayName}`}
                          className="pop w-8 h-8 rounded-full border border-pastel-blue bg-white text-navy flex items-center justify-center hover:bg-sky-tint-light"
                        >
                          +
                        </button>
                      </div>
                      )}
                      {/* On sale: the normal price crossed out (src/lib/sale.ts); free bundle charms the same way */}
                      <span className="mt-1.5 flex flex-wrap items-baseline gap-x-2 font-bold text-navy">
                        {(free > 0 || was !== undefined) && <s className="text-sm font-normal text-muted">{((was ?? getPrice(item.filename)) * count).toFixed(2)} AED</s>}
                        <span>{(getPrice(item.filename) * (count - free)).toFixed(2)} AED</span>
                        {free > 0 ? <span className="text-xs font-bold uppercase tracking-wide text-success">{free === count ? 'Free' : `${free} free`}</span>
                          : was !== undefined && <span className="sale-tag">Sale</span>}
                      </span>
                    </div>
                  </div>
                  );
                })}
              </div>
            )}

            {!isEmpty && (
              <div className="flex-shrink-0 px-5 pt-4 pb-5 border-t border-navy/10">
                <h3 className="font-serif italic text-navy mb-2.5">Price Details</h3>
                <div className="flex justify-between text-navy mb-1.5">
                  <span>Total Product Price</span>
                  <span>{subtotal.toFixed(2)} AED</span>
                </div>
                <BundleRow saving={bundle.saving} count={bundle.freeUsed} />

                <div className="flex gap-2 my-2.5">
                  <input
                    type="text"
                    value={checkout.promo.input}
                    onChange={(e) => checkout.promo.setInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); checkout.promo.apply(); } }}
                    placeholder='Promo code'
                    autoComplete="off"
                    className="flex-1 min-w-0 min-h-10 px-3.5 border-2 border-pastel-blue rounded-full text-sm uppercase placeholder:normal-case outline-none focus:border-accent-blue text-navy disabled:opacity-60"
                  />
                  <button
                    type="button"
                    onClick={checkout.promo.apply}
                    disabled={checkout.promo.checking}
                    className="flex-shrink-0 min-h-10 px-4 rounded-full bg-navy text-white text-sm font-bold hover:bg-accent-blue transition-colors disabled:opacity-60"
                  >
                    Apply
                  </button>
                </div>
                {checkout.promo.message && (
                  <p className={`text-xs font-semibold mb-1.5 ${checkout.promo.message.type === 'success' ? 'text-success' : 'text-danger'}`}>
                    {checkout.promo.message.text}
                  </p>
                )}

                {checkout.discount > 0 && (
                  <div className="flex justify-between text-navy mb-1.5">
                    <span>Discount</span>
                    <span className="text-success font-semibold">-{checkout.discount.toFixed(2)} AED</span>
                  </div>
                )}

                <div className="flex justify-between font-bold text-lg text-navy border-t border-navy/10 pt-2.5 mt-2">
                  <span>Order Total</span>
                  <span>{checkout.subtotalAfterDiscount.toFixed(2)} AED</span>
                </div>

                <div className="flex gap-3 mt-4">
                  <button onClick={checkout.closeDrawer} className="lift flex-1 min-h-12 rounded-full border border-pastel-blue bg-white text-navy font-semibold hover:bg-sky-tint-light">
                    Back
                  </button>
                  <button onClick={checkout.goToCheckout} className="lift flex-[2] min-h-12 rounded-full bg-navy text-white font-bold uppercase tracking-wide hover:bg-pastel-blue hover:text-navy">
                    Proceed Order
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          <form onSubmit={checkout.handleFormSubmit} noValidate className="flex-1 min-h-0 overflow-y-auto px-5 pt-4 pb-6 flex flex-col gap-5">
            <p className="flex items-center gap-1.5 text-navy text-base">Just 3 easy steps <Icon name="sparkles" className="w-4 h-4 text-accent-blue" /></p>

            <section className="flex flex-col gap-3.5">
              <StepHeading number={1} title="Your details" />
              <label className={LABEL}>
                Email address
                <input type="email" autoComplete="email" value={checkout.form.email} onChange={e => checkout.form.setEmail(e.target.value)} placeholder="you@example.com" className={INPUT} required />
              </label>
              <label className={LABEL}>
                Mobile number (WhatsApp)
                <input
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel"
                  value={checkout.form.phoneNumber}
                  onChange={(e) => {
                    const onlyNums = e.target.value.replace(/[^0-9]/g, '');
                    if (onlyNums.length <= 15) checkout.form.setPhoneNumber(onlyNums);
                  }}
                  placeholder="971 5X XXX XXXX"
                  className={INPUT}
                  required
                />
                <span className="flex items-center gap-1.5 font-normal text-muted text-sm">We&apos;ll message you on WhatsApp <Icon name="message" className="w-4 h-4" /></span>
              </label>
              <label className={LABEL}>
                Your name
                <input type="text" autoComplete="name" value={checkout.form.customerName} onChange={e => checkout.form.setCustomerName(e.target.value)} className={INPUT} required />
              </label>
            </section>

            <section className="flex flex-col gap-3">
              <StepHeading number={2} title="How do you want to get it?" />
              <div role="radiogroup" aria-label="Delivery option" className="flex flex-col gap-2.5">
                {DELIVERY_METHODS.map(m => (
                  <OptionCard
                    key={m.method}
                    selected={checkout.form.deliveryMethod === m.method}
                    onClick={() => checkout.form.setDeliveryMethod(m.method)}
                    icon={m.icon}
                    title={m.title}
                    detail={m.detail}
                    price={m.price}
                  />
                ))}
                <OptionCard selected={false} disabled icon="plane" title="International shipping" detail="Coming soon" />
              </div>

              {checkout.form.deliveryMethod === 'metro' && (
                <div className="flex flex-col gap-2 pl-3 border-l-4 border-sky-tint">
                  <span className={LABEL}>Pick a metro station</span>
                  <div role="radiogroup" aria-label="Metro station" className="flex flex-col gap-2">
                    {DELIVERY_OPTIONS.filter(o => o.method === 'metro').map(o => (
                      <OptionCard
                        key={o.id}
                        selected={checkout.form.deliveryOptionId === o.id}
                        onClick={() => checkout.form.setDeliveryOptionId(o.id)}
                        title={o.title}
                        detail={o.detail}
                        price={formatFee(o.fee)}
                      />
                    ))}
                  </div>
                </div>
              )}

              {checkout.form.deliveryOption?.needsAddress && (
                <label className={LABEL}>
                  Your home address
                  <textarea value={checkout.form.address} onChange={e => checkout.form.setAddress(e.target.value)} placeholder="Building, street, area, emirate" rows={3} className={`${INPUT} py-3 resize-none`} required />
                </label>
              )}

            </section>

            <section className="flex flex-col gap-3">
              <StepHeading number={3} title="How do you want to pay?" />
              <div role="radiogroup" aria-label="Payment option" className="flex flex-col gap-2.5">
                {PAYMENT_OPTIONS.map(p => (
                  <OptionCard
                    key={p.id}
                    selected={checkout.paymentMethod === p.id}
                    onClick={() => checkout.setPaymentMethod(p.id)}
                    icon={p.icon}
                    title={p.title}
                    detail={p.detail}
                  />
                ))}
              </div>
            </section>

            <label className={LABEL}>
              <span>Anything else? <span className="font-normal text-muted text-sm">(optional)</span></span>
              <textarea value={checkout.form.notes} onChange={e => checkout.form.setNotes(e.target.value)} placeholder="e.g. a gift message" rows={2} className={`${INPUT} py-3 resize-none`} />
            </label>

            <p className="flex items-start gap-2.5 rounded-2xl bg-sky-tint-light text-navy text-base px-4 py-3">
              <Icon name="phone" className="w-5 h-5 mt-0.5" />
              <span><strong>Note:</strong> Further details will be sent to your WhatsApp number.</span>
            </p>

            <div className="border-t border-navy/10 pt-3.5">
              <h3 className="font-serif italic text-navy mb-2.5">Price Details</h3>
              <div className="flex justify-between text-navy mb-1.5">
                <span>Charms</span>
                <span>{subtotal.toFixed(2)} AED</span>
              </div>
              <BundleRow saving={bundle.saving} count={bundle.freeUsed} />
              {checkout.discount > 0 && (
                <div className="flex justify-between text-navy mb-1.5">
                  <span>Discount</span>
                  <span className="text-success font-semibold">-{checkout.discount.toFixed(2)} AED</span>
                </div>
              )}
              <div className="flex justify-between text-navy mb-1.5">
                <span>Delivery</span>
                <span>{checkout.form.deliveryOption ? formatFee(checkout.deliveryFee) : 'Not chosen'}</span>
              </div>
              <div className="flex justify-between font-bold text-xl text-navy border-t border-navy/10 pt-2.5 mt-1">
                <span>Total to pay</span>
                <span>{(checkout.subtotalAfterDiscount + checkout.deliveryFee).toFixed(2)} AED</span>
              </div>
            </div>

            <HoneypotField value={checkout.spamGuard.website} onChange={checkout.spamGuard.setWebsite} />
            <HumanCheck onToken={checkout.spamGuard.setHumanToken} resetKey={checkout.spamGuard.humanCheckKey} />

            {checkout.orderStatus && (
              <p role="status" className={`flex items-start justify-center gap-2 text-base font-semibold text-center ${checkout.orderStatus.type === 'success' ? 'text-success' : 'text-danger'}`}>
                <Icon name={checkout.orderStatus.type === 'success' ? 'success' : 'alert'} className="w-5 h-5 mt-0.5" />
                <span>{checkout.orderStatus.text}</span>
              </p>
            )}

            <div className="flex gap-3">
              <button type="button" onClick={checkout.backToItems} className="lift flex-1 min-h-14 rounded-full border border-pastel-blue bg-white text-navy font-semibold hover:bg-sky-tint-light">
                Back
              </button>
              <button type="submit" disabled={checkout.submitting} className="lift flex-[2] min-h-14 rounded-full bg-navy text-white text-lg font-bold hover:bg-pastel-blue hover:text-navy disabled:opacity-70">
                {checkout.submitting
                  ? checkout.paymentMethod === 'ziina' ? 'Opening payment...' : 'Sending...'
                  : checkout.paymentMethod === 'ziina' ? 'Continue to payment' : 'Place my order'}
              </button>
            </div>
          </form>
        )}
      </aside>

      {checkout.ziinaResult && (
        <div className="fixed inset-0 flex items-center justify-center z-[60]">
          <div className="absolute inset-0 bg-navy/60" onClick={checkout.closeZiinaResult} />
          <div className="relative bg-white rounded-lg shadow-lg p-6 w-80 text-center">
            {checkout.ziinaResult === 'success' ? (
              <>
                <p className="text-lg font-semibold text-success mb-2">Payment successful!</p>
                <p className="text-sm text-navy mb-4">Your order has been confirmed. If you have any concerns, DM us on Instagram: @navilleracharms.ae</p>
              </>
            ) : (
              <>
                <p className="text-lg font-semibold text-danger mb-2">
                  {checkout.ziinaResult === 'canceled' ? 'Payment canceled' : 'Payment failed'}
                </p>
                <p className="text-sm text-navy mb-4">You can try again, or choose Cash on Delivery or Bank Transfer instead.</p>
              </>
            )}
            <button
              type="button"
              onClick={checkout.closeZiinaResult}
              className="lift bg-navy hover:bg-pastel-blue hover:text-navy text-white px-4 py-2 rounded-full font-semibold"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </>
  );
}
