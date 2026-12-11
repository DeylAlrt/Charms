// Public on purpose: the publishable key only allows reading active products.
export const SUPABASE_URL = 'https://bdmblwuvbcfosadnmskv.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_pJ9zqlsj92-PfgkMmntg3w_6Zz3h588';

/** The product pictures (the public "charms" bucket - see supabase/migrations/20261211000000_product_pictures.sql). */
export const PICTURES_URL = `${SUPABASE_URL}/storage/v1/object/public/charms`;
