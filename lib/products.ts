import "server-only";
import { database } from "./db";
import { productPattern } from "./search-language";
import type { Product } from "./types";

export type ProductSearch = {
  family?: string;
  shade?: string;
  size?: string;
  query?: string;
  category?: string;
  max_price?: number;
  available_only?: boolean;
  limit?: number;
  offset?: number;
  product_id?: number;
  cheapest?: boolean;
  minimum?: number;
  exclude?: string;
};
export async function findProducts(filters: ProductSearch = {}) {
  const query = filters.query?.trim().toLowerCase() ?? "";
  const { rows } = await database("public").query<Product>(
    `
    SELECT * FROM public_products
    WHERE ($1='' OR strpos(lower(concat_ws(' ',name,name_ar,category,description_ar,description)),$1)>0
      OR (length($1)>=4 AND word_similarity($1,lower(name))>0.78))
      AND ($14::text IS NULL OR lower(name) ~ $14)
      AND ($1 NOT IN ('pen','pencil','binder') OR lower(name) !~ '(pen cup|pencil case|pencil sharpener|binder clips)')
      AND ($11::text IS NULL OR family=$11)
      AND ($12::text IS NULL OR lower(shade)=lower($12) OR (shade IS NULL AND strpos(lower(name),lower($12))>0))
      AND ($13::text IS NULL OR strpos(lower(name),lower($13))>0)
      AND ($2::text IS NULL OR lower(category)=lower($2))
      AND ($3::numeric IS NULL OR price <= $3)
      AND (NOT $4 OR stock>0)
      AND ($5::int IS NULL OR id=$5)
      AND ($8::int IS NULL OR stock >= $8)
      AND ($9::text IS NULL OR strpos(lower(name),$9)=0)
    ORDER BY CASE WHEN $10 THEN price END, (lower(name)=$1) DESC,
        (lower(name_ar)=$1) DESC NULLS LAST, (strpos(lower(name),$1)>0) DESC,
        CASE WHEN strpos(lower(name),$1)=0 THEN word_similarity($1,lower(name)) END DESC NULLS LAST,id
    LIMIT $6 OFFSET $7`,
    [
      query,
      filters.category,
      filters.max_price,
      !!filters.available_only,
      filters.product_id,
      filters.limit ?? 50,
      filters.offset ?? 0,
      filters.minimum,
      filters.exclude,
      !!filters.cheapest,
      filters.family,
      filters.shade,
      filters.size,
      productPattern(query),
    ],
  );
  return rows;
}
