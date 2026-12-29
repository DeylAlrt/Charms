# Product

<!-- impeccable:product-schema 1 -->

This file covers both parts of Navillera Charm Studio: the main shop
(NavilleraCharms, www.navilleracharms.com) and the bracelet builder with its
account and admin pages (Charms, builder.navilleracharms.com). The same file sits in
both projects; keep the two copies identical.

## Platform

web

## Users

- **Students and teens** in the UAE (school and university) buying for
  themselves, often on a phone, often with a set budget.
- **Young women in their 20s** buying an everyday piece that says something
  about them.
- **Gift buyers** choosing for a friend, sister, partner or child.
- **Parents with kids** making matching or children's bracelets together.

Their job: put together a bracelet that feels personal (their initials,
favourite things, a photo of someone they love) at a price they can afford,
and get it quickly within the UAE.

## Product Purpose

Navillera sells Italian-style charm bracelets made of interlocking links,
single charms to add to them, ready-made bracelets, keychains and Apple Watch
connectors. Its tagline is "Where every piece is a piece of you": charms are
self-expression and storytelling. Success means a customer designs or picks
a bracelet that feels like theirs, orders it without friction, and comes back
for more charms.

## Positioning

- **Design-your-own builder:** customers build a bracelet charm by charm and
  see it before they order (builder.navilleracharms.com).
- **Photo charms:** Custom Charms (photo charms and a heart locket) carry the
  customer's own picture, uploaded when they order.
- **Student-founded and affordable:** founded in December 2024 by an
  18-year-old university student who worked full-time to fund it; prices are
  student-friendly, and the brand supports students, creatives and young
  entrepreneurs (school events, projects, research, partnerships).
- **Local UAE service:** pick-up, metro meet-ups and home delivery across the
  UAE, with orders arranged personally over WhatsApp.

## Operating Context

- Customers browse on Instagram (@navilleracharms.ae) and the website, mostly
  on phones, then order through the shop's cart or the builder.
- Delivery: free pick-up in Barsha Heights (Tecom), metro meet-up (free to
  9 AED), or home delivery anywhere in the UAE via Jeebly (20 AED). Dates are
  arranged on WhatsApp.
- Payment: online with Ziina (card, Apple Pay, Google Pay), cash on delivery,
  or bank transfer (details sent on WhatsApp).
- Each order emails the customer and the owner; the owner runs everything
  else in the admin panel (orders, customer photos, products and stock,
  promo codes, homepage reviews) and messages customers on WhatsApp.
- The brand also appears at pop-ups and school events.

## Capabilities and Constraints

- **Terminology:** the pieces that make up a bracelet are "charms" in all
  customer-facing words ("Concave Charms", "each charm", "free Classic
  charms"). "Links" only describes the bracelet itself ("18 links", "made of
  interlocking links"). Customised items are "Custom Charms"; the locket is
  the "Locket Charm".
- **Ranges:** Classic and Premium bracelets; Plain, Concave, Letter, Number,
  Gold Outline, Colored, Premium, Dangling and Twin Chain charms; Flags,
  Characters, Animals, Cars, Sports, Magnet Hearts; most come in silver and
  gold. Bracelet sizes are counted in links.
- **Offers:** buying Premium charms unlocks free Classic charms (the bundle);
  promo codes are once per customer (first order: 5% off with NEWBABE).
- **Prices** are in AED. Products, prices and stock live in Supabase and are
  edited in the admin panel; both sites read them from there.
- **Stack:** the main shop is plain HTML, CSS and JavaScript on Vercel; the
  builder, account and admin are Next.js on Vercel; data and pictures in
  Supabase; order emails through EmailJS; product pictures also on ImageKit.
- **Returns:** only for damaged or incorrect items, reported within 48 hours
  with a photo; one replacement request within 3 days of delivery.
- Both sites have a dark mode.

## Brand Commitments

- Name: Navillera Charm Studio (NavilleraCharms). Existing logo (butterfly
  wordmark) and tagline "Where every piece is a piece of you".
- **Voice: playful bestie.** Friendly, casual and warm, the way a close friend
  talks ("Hey bestie, it's your first time here!", "Take 5% off your first
  order"). Clear and plain where it matters: prices, sizes, delivery and
  payment.

## Evidence on Hand

- Real product photos of every charm and bracelet (Supabase storage and
  ImageKit), product videos, and the founder's story on the About Us page.
- Customer reviews: the homepage "Worn by you" section shows real reviews
  (video or photo, words, profile picture, what they're wearing) that the
  owner adds in the admin panel. It stays hidden until the owner has added them.
  Never invent reviews, quotes, customer counts, ratings or press.
- No press coverage, sales figures or partner logos are on file.

## Product Principles

1. **Personal first:** every surface helps the customer make it theirs
   (initials, favourites, their own photo) and shows them the result.
2. **Easy on a phone:** most customers shop on a phone; picking, previewing
   and ordering must be quick and obvious there.
3. **Honest and clear about money:** prices, offers, delivery fees and
   payment options are visible before checkout, in AED.
4. **A friend, not a store:** the playful bestie voice and personal WhatsApp
   service are part of the product; keep them human.
5. **Owner-run:** the owner updates products, stock, reviews and offers
   in the admin panel without help, so content must not need code changes.
