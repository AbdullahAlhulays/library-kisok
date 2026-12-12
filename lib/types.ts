export type Book = {
  id: number;
  isbn: string | null;
  title: string;
  page_count: number | null;
  publication_year: number | null;
  genre: string | null;
  description: string | null;
  publisher_id: number | null;
  publisher: string | null;
  price: string; // PostgreSQL NUMERIC, in SAR; retain decimal precision.
  is_borrowable: boolean;
  is_sellable: boolean;
  authors: string[];
  available_count: number;
  next_return_date: string | null;
  copies: {
    copy_code: string;
    status: "available" | "reserved" | "borrowed" | "sold" | "unavailable";
    row_number: number;
    column_number: number;
  }[];
};

export type Product = {
  name_ar: string | null;
  description_ar: string | null;
  family: string | null;
  shade: string | null;
  id: number;
  name: string;
  category: string;
  description: string;
  location: string;
  price: string;
  stock: number;
};
