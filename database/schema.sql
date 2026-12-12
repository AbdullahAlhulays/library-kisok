-- Baseline schema. Run npm run db:migrate after seeding to apply circulation
-- and checkout migrations and permissions, completing the 17-table schema.
-- Run once on a fresh database as its non-application owner.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE TABLE publishers (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, name text NOT NULL CHECK (length(trim(name)) > 0),
 address text, phone text, email text
);
CREATE TABLE books (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, isbn text UNIQUE CHECK (isbn ~ '^[0-9Xx-]{10,17}$'),
 title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 300), page_count integer CHECK (page_count > 0),
 publication_year integer CHECK (publication_year BETWEEN 1 AND 2200), genre text, description text,
 publisher_id integer REFERENCES publishers ON DELETE RESTRICT
);
CREATE TABLE authors (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 first_name text NOT NULL CHECK (trim(first_name) <> ''), last_name text NOT NULL CHECK (trim(last_name) <> '')
);
CREATE TABLE book_authors (
 book_id integer REFERENCES books ON DELETE CASCADE, author_id integer REFERENCES authors ON DELETE RESTRICT,
 PRIMARY KEY (book_id, author_id)
);
CREATE TABLE shelves (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, row_number integer NOT NULL CHECK (row_number > 0),
 column_number integer NOT NULL CHECK (column_number > 0), UNIQUE (row_number, column_number)
);
CREATE TABLE book_copies (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, book_id integer NOT NULL REFERENCES books ON DELETE RESTRICT,
 shelf_id integer NOT NULL REFERENCES shelves ON DELETE RESTRICT,
 copy_code text NOT NULL UNIQUE CHECK (trim(copy_code) <> ''),
 status text NOT NULL DEFAULT 'available' CHECK (status IN ('available','unavailable'))
);
CREATE TABLE roles (id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, name text NOT NULL UNIQUE CHECK (name IN ('admin','librarian')));
CREATE TABLE employees (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, first_name text NOT NULL CHECK (trim(first_name) <> ''),
 last_name text NOT NULL CHECK (trim(last_name) <> ''), phone text, email text UNIQUE, address text,
 salary numeric(12,2) CHECK (salary >= 0), role_id integer NOT NULL REFERENCES roles ON DELETE RESTRICT
);
CREATE TABLE user_accounts (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, employee_id integer NOT NULL UNIQUE REFERENCES employees ON DELETE RESTRICT,
 username text NOT NULL UNIQUE CHECK (username ~ '^[a-z0-9_.-]{3,50}$'),
 password_hash text NOT NULL CHECK (password_hash LIKE 'scrypt$%'), is_active boolean NOT NULL DEFAULT true
);
CREATE TABLE invoices (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, publisher_id integer NOT NULL REFERENCES publishers ON DELETE RESTRICT,
 invoice_date date NOT NULL, payment_status text NOT NULL CHECK (payment_status IN ('pending','paid','cancelled')),
 payment_method text NOT NULL CHECK (payment_method IN ('bank_transfer','cash','card'))
);
CREATE TABLE invoice_items (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, invoice_id integer NOT NULL REFERENCES invoices ON DELETE RESTRICT,
 book_id integer NOT NULL REFERENCES books ON DELETE RESTRICT, quantity integer NOT NULL CHECK (quantity > 0),
 unit_price numeric(12,2) NOT NULL CHECK (unit_price >= 0), UNIQUE (invoice_id,book_id)
);
CREATE INDEX books_title_trgm ON books USING gin (lower(title) gin_trgm_ops);
CREATE INDEX books_genre_trgm ON books USING gin (lower(genre) gin_trgm_ops);
CREATE INDEX authors_name_trgm ON authors USING gin (lower(first_name || ' ' || last_name) gin_trgm_ops);
CREATE INDEX book_authors_author ON book_authors(author_id);
CREATE INDEX books_publisher ON books(publisher_id);
CREATE INDEX copies_book ON book_copies(book_id);
CREATE INDEX copies_shelf ON book_copies(shelf_id);
CREATE INDEX employees_role ON employees(role_id);
CREATE INDEX invoices_publisher ON invoices(publisher_id);
CREATE INDEX invoice_items_book ON invoice_items(book_id);
-- Owner-executed view intentionally exposes only public catalog fields.
CREATE VIEW public_catalog AS
 SELECT b.*, p.name AS publisher,
 COALESCE((SELECT jsonb_agg(a.first_name || ' ' || a.last_name ORDER BY a.id)
 FROM book_authors ba JOIN authors a ON a.id=ba.author_id WHERE ba.book_id=b.id), '[]'::jsonb) AS authors,
 (SELECT count(*)::integer FROM book_copies c WHERE c.book_id=b.id AND c.status='available') AS available_count,
 COALESCE((SELECT jsonb_agg(jsonb_build_object('copy_code',c.copy_code,'status',c.status,
 'row_number',s.row_number,'column_number',s.column_number) ORDER BY c.id)
 FROM book_copies c JOIN shelves s ON s.id=c.shelf_id WHERE c.book_id=b.id), '[]'::jsonb) AS copies
 FROM books b LEFT JOIN publishers p ON p.id=b.publisher_id;
COMMIT;
