import CharmEditorClient from "../components/CharmEditorClient";
import { getProducts } from "../lib/products";

export const revalidate = 0;

export default async function Page() {
  // Prices, sold out, hidden charms and pictures from Supabase (or the backup copy).
  // Only what the builder sells is sent to the browser.
  const products = (await getProducts()).filter(p => p.builder_category).map(p => ({ ...p, id: undefined }));

  return <CharmEditorClient products={products} />;
}
