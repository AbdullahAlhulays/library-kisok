import { titles } from "./arabic";
import { normalize, topics } from "./search-language";
import "server-only";
import { database } from "./db";
import type { Book } from "./types";

export type CatalogSearch = {
  query?: string;
  title?: string;
  author?: string;
  genre?: string;
  publisher?: string;
  exclude_genre?: string;
  available_only?: boolean;
  page_count?: number;
  limit?: number;
  offset?: number;
  is_borrowable?: boolean;
  is_sellable?: boolean;
  max_price?: number;
};

// All filters intersect. Trigrams allow approximate matches for misspellings.
export async function findBooks(filters: CatalogSearch): Promise<Book[]> {
  const values: unknown[] = [];
  const param = (value: unknown) => {
    values.push(value);
    return `$${values.length}`;
  };
  const conditions: string[] = [];
  if (filters.available_only) conditions.push("available_count > 0");
  for (const field of ["is_borrowable", "is_sellable"] as const)
    if (filters[field] !== undefined) conditions.push(`${field} = ${param(filters[field])}`);
  if (filters.max_price !== undefined) conditions.push(`price <= ${param(filters.max_price)}`);
  const q = param((filters.query || "").trim().toLowerCase());
  conditions.push(`(${q} = '' OR isbn = ${q}
    OR strpos(lower(title), ${q}) > 0 OR strpos(lower(authors::text), ${q}) > 0
    OR strpos(lower(genre), ${q}) > 0 OR strpos(lower(description), ${q}) > 0
    OR strpos(lower(publisher), ${q}) > 0
    OR (length(${q})>=4 AND (similarity(lower(title), ${q}) > 0.35 OR word_similarity(${q}, lower(title)) > 0.65
    OR word_similarity(${q}, lower(authors::text)) > 0.50 OR word_similarity(${q}, lower(genre)) > 0.50)))`);
  // SQL identifiers are constant backend expressions, never model input.
  for (const [field, expression] of [
    ["title", "lower(title)"],
    ["author", "lower(authors::text)"],
    ["publisher", "lower(publisher)"],
  ] as const) {
    if (filters[field]) {
      const p = param(filters[field]!.toLowerCase());
      conditions.push(
        `(strpos(${expression}, ${p}) > 0 OR (length(${p})>=4 AND word_similarity(${p}, ${expression}) > 0.50))`,
      );
    }
  }
  if (filters.genre) conditions.push(`lower(genre) = ${param(filters.genre.toLowerCase())}`);
  if (filters.exclude_genre)
    conditions.push(`(genre IS NULL OR lower(genre) <> ${param(filters.exclude_genre.toLowerCase())})`);
  if (filters.page_count !== undefined) conditions.push(`page_count = ${param(filters.page_count)}`);
  const limit = param(filters.limit ?? 12);
  const offset = param(filters.offset ?? 0);
  return (
    await database("public").query<Book>(
      `
    SELECT * FROM public_catalog WHERE ${conditions.join(" AND ")}
    ORDER BY (isbn = ${q}) DESC NULLS LAST, (lower(title) = ${q}) DESC NULLS LAST,
      greatest(similarity(lower(title), ${q}), word_similarity(${q}, lower(title)),
        word_similarity(${q}, lower(authors::text))) DESC, id
    LIMIT ${limit} OFFSET ${offset}`,
      values,
    )
  ).rows;
}

// Retain the existing public catalog API.
export async function searchBooks(query: string) {
  const text = normalize(query);
  const matches =
    /[؀-ۿ]/.test(text) && Object.entries(titles).filter(([, title]) => normalize(title).includes(text));
  if (matches && matches.length && !Object.hasOwn(topics, text))
    return (
      await database("public").query<Book>(
        "SELECT * FROM public_catalog WHERE title=ANY($1) ORDER BY id LIMIT 50",
        [matches.map(([name]) => name)],
      )
    ).rows;
  return findBooks({ query: Object.hasOwn(topics, text) ? topics[text] : query });
}
export async function getBook(id: number): Promise<Book | undefined> {
  return (await database("public").query<Book>("SELECT * FROM public_catalog WHERE id=$1", [id])).rows[0];
}
export async function catalogGenres(): Promise<string[]> {
  const { rows } = await database("public").query<{ genre: string }>(
    "SELECT DISTINCT genre FROM public_catalog WHERE genre IS NOT NULL AND trim(genre) <> $1 ORDER BY genre",
    [""],
  );
  return rows.map((row) => row.genre);
}

export async function availableCatalog(): Promise<Book[]> {
  return (
    await database("public").query<Book>(
      "SELECT * FROM public_catalog WHERE available_count > 0 ORDER BY id",
    )
  ).rows;
}

export type CopyCounts = {
  total_copies: number;
  held_copies: number;
  available_copies: number;
  borrowed_copies: number;
  reserved_copies: number;
  unavailable_copies: number;
  sold_copies: number;
};
export type CatalogCounts = CopyCounts & {
  total_titles: number;
  titles: (CopyCounts & { id: number; title: string })[];
  next_offset: number | null;
};

// Count the entire public view, never a limited search or truncated model payload.
export async function catalogCounts(offset = 0, limit = 20): Promise<CatalogCounts> {
  const { rows } = await database("public").query<{ counts: CatalogCounts }>(
    `
    WITH title_counts AS (
      SELECT p.id, p.title, jsonb_array_length(p.copies) AS total_copies,
        count(*) FILTER (WHERE c.value->>'status' <> 'sold')::integer AS held_copies,
        count(*) FILTER (WHERE c.value->>'status' = 'available')::integer AS available_copies,
        count(*) FILTER (WHERE c.value->>'status' = 'borrowed')::integer AS borrowed_copies,
        count(*) FILTER (WHERE c.value->>'status' = 'reserved')::integer AS reserved_copies,
        count(*) FILTER (WHERE c.value->>'status' = 'unavailable')::integer AS unavailable_copies,
        count(*) FILTER (WHERE c.value->>'status' = 'sold')::integer AS sold_copies
      FROM public_catalog p LEFT JOIN LATERAL jsonb_array_elements(p.copies) c(value) ON true
      GROUP BY p.id, p.title, p.copies
    ), page AS (SELECT * FROM title_counts ORDER BY id LIMIT $2 OFFSET $1)
    SELECT jsonb_build_object(
      'total_titles', count(*),
      'total_copies', coalesce(sum(total_copies), 0),
      'held_copies', coalesce(sum(held_copies), 0),
      'available_copies', coalesce(sum(available_copies), 0),
      'borrowed_copies', coalesce(sum(borrowed_copies), 0),
      'reserved_copies', coalesce(sum(reserved_copies), 0),
      'unavailable_copies', coalesce(sum(unavailable_copies), 0),
      'sold_copies', coalesce(sum(sold_copies), 0),
      'titles', coalesce((SELECT jsonb_agg(to_jsonb(page) ORDER BY id) FROM page), '[]'::jsonb),
      'next_offset', CASE WHEN count(*) > $1 + $2 THEN $1 + $2 ELSE NULL END
    ) AS counts FROM title_counts`,
    [offset, limit],
  );
  return rows[0].counts;
}
