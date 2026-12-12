-- Applied once, in an owner transaction by scripts/migrate.ts.
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE books ADD COLUMN price numeric(10,2) NOT NULL DEFAULT 49.00 CHECK (price >= 0 AND price <> 'NaN'),
 ADD COLUMN is_borrowable boolean NOT NULL DEFAULT true,
 ADD COLUMN is_sellable boolean NOT NULL DEFAULT true;
UPDATE books SET price = CASE isbn
 WHEN '9781000000001' THEN 79 WHEN '9781000000002' THEN 69
 WHEN '9781000000003' THEN 109 WHEN '9781000000004' THEN 99
 WHEN '9781000000005' THEN 59 WHEN '9781000000006' THEN 49
 WHEN '9781000000007' THEN 89 WHEN '9781000000008' THEN 65
 WHEN '9781000000009' THEN 75 WHEN '9781000000010' THEN 39
 ELSE greatest(39, least(149, round(coalesce(page_count,200) * 0.22))) END;
ALTER TABLE book_copies DROP CONSTRAINT book_copies_status_check;
ALTER TABLE book_copies ADD CONSTRAINT book_copies_status_check CHECK (status IN ('available','reserved','borrowed','sold','unavailable'));

CREATE TABLE clients (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 first_name text NOT NULL CHECK (length(trim(first_name)) BETWEEN 1 AND 100),
 last_name text NOT NULL CHECK (length(trim(last_name)) BETWEEN 1 AND 100),
 phone text NOT NULL UNIQUE CHECK (phone ~ '^\+[1-9][0-9]{7,14}$'),
 email text CHECK (length(email) <= 254), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE borrowings (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 client_id integer NOT NULL REFERENCES clients ON DELETE RESTRICT,
 book_copy_id integer NOT NULL REFERENCES book_copies ON DELETE RESTRICT,
 borrow_date date NOT NULL, due_date date NOT NULL, returned_date date,
 status text NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved','borrowed','returned','cancelled')),
 CHECK (isfinite(borrow_date) AND isfinite(due_date) AND due_date > borrow_date AND due_date <= borrow_date + 3),
 CHECK ((status = 'returned') = (returned_date IS NOT NULL)),
 CHECK (returned_date IS NULL OR (isfinite(returned_date) AND returned_date >= borrow_date)),
 -- Return day is exclusive: another reservation may start on that day.
 EXCLUDE USING gist (book_copy_id WITH =, daterange(borrow_date,due_date,'[)') WITH &&)
 WHERE (status IN ('reserved','borrowed'))
);
CREATE UNIQUE INDEX one_checkout_per_copy ON borrowings(book_copy_id) WHERE status='borrowed';
CREATE INDEX borrowings_client ON borrowings(client_id);
CREATE INDEX borrowings_copy ON borrowings(book_copy_id);
CREATE TABLE sales (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 client_id integer NOT NULL REFERENCES clients ON DELETE RESTRICT,
 book_copy_id integer NOT NULL UNIQUE REFERENCES book_copies ON DELETE RESTRICT,
 sale_price numeric(10,2) NOT NULL CHECK (sale_price >= 0 AND sale_price <> 'NaN'),
 sale_date date NOT NULL DEFAULT CURRENT_DATE CHECK (isfinite(sale_date))
);
CREATE INDEX sales_client ON sales(client_id);

-- Every transaction locks the physical copy before checking competing activity.
-- READ COMMITTED is required so a waiter sees the preceding committed operation.
CREATE FUNCTION guard_circulation() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE copy public.book_copies; book public.books;
BEGIN
 IF current_setting('transaction_isolation') <> 'read committed' THEN
   RAISE EXCEPTION 'Circulation requires read committed isolation' USING ERRCODE='23514';
 END IF;
 IF TG_OP='DELETE' OR (TG_TABLE_NAME='sales' AND TG_OP='UPDATE') THEN
   RAISE EXCEPTION 'Transaction history is immutable' USING ERRCODE='23514';
 END IF;
 IF TG_OP='UPDATE' THEN
   IF (NEW.client_id,NEW.book_copy_id,NEW.borrow_date,NEW.due_date) IS DISTINCT FROM
      (OLD.client_id,OLD.book_copy_id,OLD.borrow_date,OLD.due_date)
      OR OLD.status IN ('returned','cancelled')
      OR (OLD.status='reserved' AND NEW.status NOT IN ('reserved','borrowed','cancelled'))
      OR (OLD.status='borrowed' AND NEW.status NOT IN ('borrowed','returned')) THEN
     RAISE EXCEPTION 'Only checkout, return or reservation cancellation is allowed' USING ERRCODE='23514';
   END IF;
 END IF;
 SELECT * INTO copy FROM public.book_copies WHERE id=NEW.book_copy_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Copy not found' USING ERRCODE='23503'; END IF;
 SELECT * INTO book FROM public.books WHERE id=copy.book_id FOR SHARE;
 IF TG_TABLE_NAME='sales' THEN
   IF NOT book.is_sellable OR copy.status <> 'available'
     OR EXISTS(SELECT FROM public.borrowings WHERE book_copy_id=copy.id AND status IN ('reserved','borrowed'))
     OR EXISTS(SELECT FROM public.sales WHERE book_copy_id=copy.id) THEN
     RAISE EXCEPTION 'Copy cannot be sold' USING ERRCODE='23514';
   END IF;
   IF NEW.sale_date <> CURRENT_DATE THEN RAISE EXCEPTION 'Sales use today''s date' USING ERRCODE='23514'; END IF;
   -- Snapshot the catalog price; callers cannot overwrite historical prices.
   NEW.sale_price := book.price;
 ELSE
   IF TG_OP='INSERT' AND NEW.status NOT IN ('reserved','borrowed') THEN
     RAISE EXCEPTION 'New borrowing must be reserved or borrowed' USING ERRCODE='23514';
   END IF;
   IF NEW.status IN ('reserved','borrowed') THEN
     IF NOT book.is_borrowable OR copy.status IN ('unavailable','sold')
       OR EXISTS(SELECT FROM public.sales WHERE book_copy_id=copy.id) THEN
       RAISE EXCEPTION 'Copy cannot be borrowed' USING ERRCODE='23514';
     END IF;
     IF NEW.status='reserved' AND NEW.borrow_date < CURRENT_DATE THEN
       RAISE EXCEPTION 'Reservation starts in the past' USING ERRCODE='23514';
     END IF;
     IF NEW.status='borrowed' AND (NEW.borrow_date > CURRENT_DATE OR NEW.due_date <= CURRENT_DATE
       OR EXISTS(SELECT FROM public.borrowings WHERE book_copy_id=copy.id AND status='borrowed' AND id<>NEW.id)) THEN
       RAISE EXCEPTION 'Copy is not ready for checkout' USING ERRCODE='23514';
     END IF;
   END IF;
   IF NEW.returned_date > CURRENT_DATE THEN RAISE EXCEPTION 'Return cannot be in the future' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER borrowing_guard BEFORE INSERT OR UPDATE OR DELETE ON borrowings FOR EACH ROW EXECUTE FUNCTION guard_circulation();
CREATE TRIGGER sale_guard BEFORE INSERT OR UPDATE OR DELETE ON sales FOR EACH ROW EXECUTE FUNCTION guard_circulation();

CREATE FUNCTION sync_copy_status() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 UPDATE public.book_copies SET status=CASE
   WHEN EXISTS(SELECT FROM public.sales WHERE book_copy_id=NEW.book_copy_id) THEN 'sold'
   WHEN EXISTS(SELECT FROM public.borrowings WHERE book_copy_id=NEW.book_copy_id AND status='borrowed') THEN 'borrowed'
   WHEN EXISTS(SELECT FROM public.borrowings WHERE book_copy_id=NEW.book_copy_id AND status='reserved') THEN 'reserved'
   ELSE 'available' END WHERE id=NEW.book_copy_id;
 RETURN NEW;
END $$;
CREATE TRIGGER borrowing_sync AFTER INSERT OR UPDATE ON borrowings FOR EACH ROW EXECUTE FUNCTION sync_copy_status();
CREATE TRIGGER sale_sync AFTER INSERT ON sales FOR EACH ROW EXECUTE FUNCTION sync_copy_status();

-- Catalog editors cannot bypass transaction rules by changing copy metadata/status.
CREATE FUNCTION guard_copy_status() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE expected text;
BEGIN
 expected := CASE
 WHEN EXISTS(SELECT FROM public.sales WHERE book_copy_id=NEW.id) THEN 'sold'
 WHEN EXISTS(SELECT FROM public.borrowings WHERE book_copy_id=NEW.id AND status='borrowed') THEN 'borrowed'
 WHEN EXISTS(SELECT FROM public.borrowings WHERE book_copy_id=NEW.id AND status='reserved') THEN 'reserved'
 ELSE NULL END;
 IF (expected IS NOT NULL AND NEW.status<>expected)
   OR (expected IS NULL AND NEW.status NOT IN ('available','unavailable'))
   OR (TG_OP='UPDATE' AND NEW.book_id<>OLD.book_id AND EXISTS(
     SELECT FROM public.borrowings WHERE book_copy_id=NEW.id UNION ALL SELECT FROM public.sales WHERE book_copy_id=NEW.id)) THEN
   RAISE EXCEPTION 'Copy status and identity must match its transaction history' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER copy_guard BEFORE INSERT OR UPDATE ON book_copies FOR EACH ROW EXECUTE FUNCTION guard_copy_status();

-- Append columns to preserve the existing view signature and all its grants.
CREATE OR REPLACE VIEW public_catalog AS
 SELECT b.id,b.isbn,b.title,b.page_count,b.publication_year,b.genre,b.description,b.publisher_id,p.name AS publisher,
 COALESCE((SELECT jsonb_agg(a.first_name || ' ' || a.last_name ORDER BY a.id)
 FROM book_authors ba JOIN authors a ON a.id=ba.author_id WHERE ba.book_id=b.id),'[]'::jsonb) AS authors,
 (SELECT count(*)::integer FROM book_copies c WHERE c.book_id=b.id AND c.status='available') AS available_count,
 COALESCE((SELECT jsonb_agg(jsonb_build_object('copy_code',c.copy_code,'status',c.status,
 'row_number',s.row_number,'column_number',s.column_number) ORDER BY c.id)
 FROM book_copies c JOIN shelves s ON s.id=c.shelf_id WHERE c.book_id=b.id),'[]'::jsonb) AS copies,
 b.price,b.is_borrowable,b.is_sellable FROM books b LEFT JOIN publishers p ON p.id=b.publisher_id;

REVOKE ALL ON clients,borrowings,sales FROM PUBLIC;
REVOKE ALL ON FUNCTION guard_circulation(),sync_copy_status(),guard_copy_status() FROM PUBLIC;
