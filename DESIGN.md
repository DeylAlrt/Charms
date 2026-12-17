---
name: Navillera Charm Studio
description: Pastel, personal charm bracelets: where every piece is a piece of you.
colors:
  navy: "#1c2b4b"
  navy-deep: "#0f2a4f"
  ink: "#1a2a44"
  muted-slate: "#5a6b85"
  link-blue: "#2d79ba"
  powder-blue: "#a7c7e7"
  sky-wash: "#d6eaff"
  sky-mist: "#eaf4ff"
  bubblegum: "#ff9ec6"
  blush: "#ffe1e6"
  butter-cream: "#fcf5be"
  butter-ink: "#6b5b1e"
  gold-finish: "#e8c874"
  white: "#ffffff"
  success-green: "#2e7d4f"
  danger-red: "#d1293d"
  night-ground: "#0f172a"
  night-surface: "#16233d"
  night-text: "#e5e7eb"
typography:
  display:
    fontFamily: "KoPub Batang, serif"
    fontSize: "clamp(3rem, 10vw, 9rem)"
    fontWeight: 400
  headline-serif:
    fontFamily: "Source Serif 4, Georgia, serif"
    fontSize: "2.6rem"
    fontWeight: 700
  headline-sans:
    fontFamily: "Poppins, system-ui, sans-serif"
    fontSize: "clamp(2.1rem, 4.4vw, 3.8rem)"
    fontWeight: 700
    lineHeight: 1.05
  title:
    fontFamily: "Source Serif 4, Georgia, serif"
    fontSize: "1.5rem"
    fontWeight: 400
  story:
    fontFamily: "Source Serif 4, Georgia, serif"
    fontSize: "clamp(1.2rem, 2.3vw, 2rem)"
    fontWeight: 400
    lineHeight: 1.4
  body:
    fontFamily: "Poppins, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Poppins, system-ui, sans-serif"
    fontSize: "0.85rem"
    fontWeight: 600
rounded:
  tile: "12px"
  card: "16px"
  panel: "24px"
  navbar: "30px"
  keepsake: "70px"
  footer: "100px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "14px"
  lg: "24px"
  xl: "48px"
components:
  button-primary:
    backgroundColor: "{colors.butter-cream}"
    textColor: "{colors.navy}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "9px 22px"
  button-primary-hover:
    backgroundColor: "{colors.powder-blue}"
  button-dark:
    backgroundColor: "{colors.navy}"
    textColor: "{colors.white}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "8px 18px"
  button-secondary:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "13px"
  button-secondary-hover:
    backgroundColor: "{colors.sky-mist}"
  tab-chip:
    backgroundColor: "{colors.sky-mist}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "9px 20px"
    height: "44px"
  tab-chip-hover:
    backgroundColor: "{colors.sky-wash}"
  tab-chip-active:
    backgroundColor: "{colors.navy}"
    textColor: "{colors.white}"
  price-chip:
    backgroundColor: "{colors.butter-cream}"
    textColor: "{colors.butter-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "5px 14px"
  charm-tile:
    backgroundColor: "{colors.white}"
    rounded: "{rounded.tile}"
    padding: "6px 4px"
  navbar:
    backgroundColor: "{colors.navy-deep}"
    textColor: "{colors.white}"
    rounded: "{rounded.navbar}"
    height: "85px"
---

# Design System: Navillera Charm Studio

This file covers both sites: the main shop (NavilleraCharms) and the builder,
account and admin pages (Charms). They share one look; the builder states the
same colours as Tailwind theme tokens in `src/app/globals.css`, the shop as
plain values in `Css_Folder/`. Keep the two copies of this file identical.

## Overview

**Creative North Star: "Pastel Keepsake"**

Navillera looks like a keepsake you would want to keep: soft sky blues, baby
pink and butter cream, held in place by one deep navy. The pastels carry the
feeling (sweet, dreamy, a little playful); the navy carries the structure
(navbar, headings, the active choice, the footer). Real photographs of real
bracelets on real wrists do the selling, so the page around them stays calm
and lets the charms shine.

The mood is sweet and playful, dreamy and soft, and still polished enough to
give as a present. Playfulness lives in the details (a script flourish, an
italic "Hey bestie", a price tag on a string, a charm that tilts when tapped),
never in clutter. Two things are ruled out: the busy marketplace (banners,
badges and discounts shouting over each other) and the generic tech look
(grey cards, gradients, dashboard chrome).

**Key Characteristics:**
- Pastel grounds (sky, blush, cream) with deep navy for structure and type.
- Two voices in type: italic Source Serif 4 for feeling, Poppins for doing.
- Soft, round shapes: pill buttons and chips, rounded tiles, big curved panels.
- Real product and customer photography, shown large.
- Gentle, eased motion that settles rather than bounces.

## Colors

A pastel palette held together by one deep navy.

### Primary
- **Navy** (#1c2b4b): headings, active tabs and chips, dark buttons, the
  footer; the anchor colour of the whole system.
- **Navy Deep** (#0f2a4f): the navbar and the "Worn by you" reviews panel,
  where the page needs its darkest ground.

### Secondary
- **Butter Cream** (#fcf5be): the main call to action ("Build Now", "Charm
  Collection", "Create Yours") and price chips; text on its price chips is
  **Butter Ink** (#6b5b1e).
- **Bubblegum** (#ff9ec6): the playful highlight (the pink "PIECE" block,
  accents, small hearts); used in small doses.
- **Blush** (#ffe1e6): whole pink fields such as the photo-charm panel and the
  first-order offer card.

### Tertiary
- **Powder Blue** (#a7c7e7): soft outlines, quiet borders, the promo-code
  chip, button hover.
- **Sky Wash** (#d6eaff) and **Sky Mist** (#eaf4ff): hover fills, chip and
  tab grounds, selected states, loading tiles.
- **Link Blue** (#2d79ba): links and keyboard focus rings.
- **Gold Finish** (#e8c874): only for the Gold / Silver finish switch, the
  colour of the metal itself.

### Neutral
- **White** (#ffffff): page and card ground.
- **Ink** (#1a2a44): running text and labels.
- **Muted Slate** (#5a6b85): secondary text, captions, helper lines.
- **Success Green** (#2e7d4f) and **Danger Red** (#d1293d): order states,
  errors, "Sold out".
- Dark mode: **Night Ground** (#0f172a) page, **Night Surface** (#16233d)
  panels and chips, **Night Text** (#e5e7eb).

### Named Rules
**The One Navy Rule.** Navy is the only dark colour on a light page. Structure,
headings and the selected state use it; pastels never become dark and navy
never becomes a pastel.

**The Cream Means Go Rule.** Butter Cream marks the main thing to do (build,
shop, create) and prices. If two cream buttons compete on one screen, one of
them is wrong.

## Typography

**Display Font:** KoPub Batang (serif fallback) for the oversized homepage word.
**Serif Font:** Source Serif 4, usually italic: headings, section titles, story
lines and the footer links; it is the brand's handwriting.
**Sans Font:** Poppins (400 to 700): navigation, buttons, chips, prices, forms
and all working text; it is the brand's speaking voice.

### Hierarchy
- **Display** (400, clamp(3rem, 10vw, 9rem)): one oversized word on the
  homepage, in Powder Blue; decoration, not information.
- **Headline Serif** (italic 700, 2.6rem): page titles such as "Bracelets";
  the homepage "Worn by you" uses Source Serif 4 at 500, much larger.
- **Headline Sans** (700, clamp(2.1rem, 4.4vw, 3.8rem), line-height 1.05):
  bold product statements such as "Photo Charm".
- **Title** (italic, 1.5rem): section headers in the catalogue ("Letter
  Charms", "Classic Bracelet").
- **Story** (italic, clamp(1.2rem, 2.3vw, 2rem), line-height 1.4): short
  persuasive lines next to product photos.
- **Body** (400, 1rem, line-height 1.5): descriptions, cart and order text.
- **Label** (600, 0.8 to 0.95rem): buttons, chips, tabs, prices.

### Named Rules
**The Two Voices Rule.** Italic serif says how it feels; Poppins says what to
do. Buttons, prices and form fields are always Poppins; a page or section
title is always the serif.

## Layout

- Container: content sits within about 6% side padding on the shop and
  `min(1320px, 100% - 2 × clamp(20px, 4.2vw, 64px))` in the reviews; product
  grids run edge to edge inside it.
- Charm grid: auto-fill columns of at least 104px with 14px gaps; product
  cards for bracelets are four across on desktop.
- Breakpoints: 768px is the main phone switch (menu-button navbar, stacked
  layouts); 640px and 480px refine phones; 1024px marks small laptops in the
  builder and reviews.
- Rhythm: 4, 8, 14 and 24px inside components; generous section spacing
  (clamp values up to about 110px) between homepage sections.
- The homepage has one stacking moment: the bracelet features stick and the
  reviews slide over them. On computers the navbar slides away while
  scrolling down; on phones it stays.

## Elevation & Depth

Mostly soft and low: surfaces separate by a tint step or a small, diffuse
shadow, never a hard edge.

**Shadow Vocabulary:**
- `0 2px 6px rgba(0, 0, 0, 0.08)`: charm tiles at rest.
- `0 6px 16px rgba(167, 199, 231, 0.45)`: a Powder Blue glow on hover for
  cards and chips.
- `0 4px 12px rgba(0, 0, 0, 0.2)`: the cream "Build Now" button in the navbar.
- `0 10px 30px rgba(15, 42, 79, 0.3)`: the navbar, a navy-tinted float.
- `-10px 0 40px rgba(0, 0, 0, 0.25)`: drawers (cart, phone menu) sliding over
  the page.

### Named Rules
**The Tinted Shadow Rule.** Shadows lean blue (Powder Blue or Navy tints) or
stay very light black; never heavy grey drop shadows.

## Shapes

Round everywhere. Buttons, tabs, chips and the price tag are full pills
(999px); avatars and quantity buttons are circles. Charm tiles use 12px
corners, cards and media 16 to 18px, sheets and panels 24px. The big pieces
curve the most: the navbar has 30px bottom corners, the offer card 70px, the
footer a 100px top curve (50px on phones). Photos keep their rounded frames;
borders are rare and thin (1px Powder Blue) when used.

## Components

### Buttons
Soft pills that feel like sweets.
- **Primary (Butter Cream):** Navy Poppins 600 text on cream, pill, 9px 22px;
  lifts 2px on hover and shifts to Powder Blue; presses in slightly.
- **Dark (Navy):** white text on navy, pill; used for "Apply", active tabs and
  the Custom Charms switch when on.
- **Secondary:** white with a 1px Powder Blue border and Ink text; hover fills
  Sky Mist.
- **Focus:** a 2px Link Blue outline with a small offset.
- **Disabled / sold out:** faded to about half opacity with a "Sold out" pill.

### Tabs and Chips
Sky Mist pills (44px tall, 9px 20px) with Ink text; hover to Sky Wash; the
active one turns Navy with white text. The builder's category chips add a
small charm picture and a count.

### Price Chip
Butter Cream pill with Butter Ink text, "12.00 AED · each charm", set at the
right end of a section header.

### Charm Tile
A white square with 12px corners and a soft resting shadow; the charm picture
centred, its name beneath when it has one, and a small navy round "+" badge
(green with a count once added). Tapping gives a quick squeeze.

### Navigation
A Navy Deep bar with 30px rounded bottom corners, the white butterfly
wordmark on the left, centred Poppins links, and a cream "Build Now" pill with
account and cart icons on the right. On phones a menu button opens a side
drawer.

### Signature: Worn by You reviews
A Navy Deep panel with a large cream serif heading and upright 9:13.5 photo or
video cards with 18px corners, a pink words-only card, round avatars and a
"Wearing …" pill linking to the bracelet.

### Signature: Pink keepsake cards
Blush fields with very round corners (70px) for the offer and the photo charm:
italic serif greeting, a bold sans number, a pastel code chip.

## Do's and Don'ts

### Do:
- **Do** keep pages on white or pastel grounds with Navy (#1c2b4b) for headings
  and the selected state.
- **Do** use Butter Cream (#fcf5be) pills for the main action and for prices.
- **Do** set page and section titles in italic Source Serif 4, and every
  button, price and form field in Poppins.
- **Do** use pill shapes (999px) for buttons, tabs and chips, and 12px corners
  for charm tiles.
- **Do** show real product and customer photos large, in rounded frames.
- **Do** keep motion eased and settling (cubic-bezier(0.22, 1, 0.36, 1)), and
  keep it smooth even when a device asks for less motion, except for large
  travel or zooms.

### Don't:
- **Don't** build a busy marketplace: no stacked promo banners, flashing
  badges or crowded discount labels.
- **Don't** drift into a generic tech look: no grey card grids, gradient
  hero backgrounds or dashboard chrome on customer pages.
- **Don't** add heavy grey drop shadows; keep shadows light or Powder Blue
  tinted.
- **Don't** use Bubblegum (#ff9ec6) for large text or whole sections; it is a
  highlight, and Blush (#ffe1e6) is the pink for fields.
- **Don't** introduce new dark colours beside Navy, or new typefaces beside
  Poppins and Source Serif 4.
