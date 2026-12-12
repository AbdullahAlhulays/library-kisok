import "server-only";
import { database } from "./db";
import type { Product } from "./types";

export type ProductSearch = {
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
    SELECT id,name,category,description,location,price,stock FROM public_products
    WHERE ($1='' OR strpos(lower(name||' '||category||' '||description),$1)>0
      OR (length($1)>=4 AND word_similarity($1,lower(name))>0.60))
      AND ($1<>'paper' OR lower(name) LIKE '%paper%')
      AND ($1<>'pencil' OR lower(name) LIKE '%pencils%' OR lower(name) NOT LIKE '%sharpener%')
      AND ($1<>'pen' OR 'pen'=ANY(string_to_array(lower(name),' ')))
      AND ($2::text IS NULL OR lower(category)=lower($2))
      AND ($3::numeric IS NULL OR price <= $3)
      AND (NOT $4 OR stock>0)
      AND ($5::int IS NULL OR id=$5)
      AND ($8::int IS NULL OR stock >= $8)
      AND ($9::text IS NULL OR strpos(lower(name),$9)=0)
    ORDER BY CASE WHEN $10 THEN price END, (lower(name)=$1) DESC,word_similarity($1,lower(name)) DESC,id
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
    ],
  );
  return rows;
}
