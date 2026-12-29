import CharmEditorClient from "../components/CharmEditorClient";
import { getProducts } from "../lib/products";
import { saleEndsAt } from "../lib/sale";

export const revalidate = 0;

export default async function Page() {
  // Prices, sold out, hidden charms and pictures from Supabase (or the backup copy).
  // Only what the builder sells is sent to the browser.
  const all = await getProducts();
  const products = all.filter(p => p.builder_category).map(p => ({ ...p, id: undefined }));

  // While a sale is on (src/lib/sale.ts): when it ends, for the sale strip
  return <CharmEditorClient products={products} saleEndsAt={saleEndsAt(all)} />;
}
