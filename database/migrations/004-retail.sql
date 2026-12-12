CREATE TABLE products (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 name text NOT NULL UNIQUE CHECK(length(trim(name)) BETWEEN 1 AND 150),
 category text NOT NULL CHECK(length(trim(category)) BETWEEN 1 AND 60),
 description text NOT NULL CHECK(length(trim(description)) BETWEEN 1 AND 1000),
 location text NOT NULL CHECK(length(trim(location)) BETWEEN 1 AND 100),
 price numeric(10,2) NOT NULL CHECK(price > 0 AND price <> 'NaN'),
 stock integer NOT NULL CHECK(stock >= 0)
);
CREATE VIEW public_products AS SELECT id,name,category,description,location,price,stock FROM products;

CREATE TABLE product_sales (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 product_id integer NOT NULL REFERENCES products,
 client_id integer NOT NULL REFERENCES clients,
 product_name text NOT NULL,
 unit_price numeric(10,2) NOT NULL CHECK(unit_price > 0 AND unit_price <> 'NaN'),
 quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 99),
 payment_method text NOT NULL CHECK(payment_method IN ('visa_mastercard','apple_pay','mada','cash')),
 created_at timestamptz NOT NULL DEFAULT now(),
 reference text NOT NULL UNIQUE DEFAULT ('POS-' || gen_random_uuid()),
 checkout_key uuid NOT NULL UNIQUE,
 receipt_access_hash text NOT NULL CHECK(receipt_access_hash ~ '^[0-9a-f]{64}$'),
 request_hash text NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),
 full_name text NOT NULL, phone text NOT NULL, email text NOT NULL, address text NOT NULL
);
CREATE INDEX product_sales_client ON product_sales(client_id);
CREATE INDEX product_sales_product ON product_sales(product_id);

-- Preserve the existing checkout contract. The original functions become owner-only.
ALTER FUNCTION complete_checkout(jsonb,uuid,text,text) RENAME TO checkout_book;
ALTER FUNCTION checkout_receipt(text,text) RENAME TO book_receipt;
CREATE FUNCTION complete_checkout(payload jsonb, request_id uuid, access_hash text, fingerprint text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public SET timezone='Asia/Riyadh' AS $$
DECLARE previous public.product_sales; item public.products; units integer; buyer integer; result text;
BEGIN
 IF current_setting('transaction_isolation') <> 'read committed' OR request_id IS NULL
    OR access_hash IS NULL OR fingerprint IS NULL THEN
   RAISE EXCEPTION 'Invalid checkout' USING ERRCODE='23514';
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(request_id::text,0));
 SELECT * INTO previous FROM public.product_sales WHERE checkout_key=request_id;
 IF FOUND THEN
   IF previous.receipt_access_hash<>access_hash OR previous.request_hash<>fingerprint OR NOT payload ? 'product_id' THEN
     RAISE EXCEPTION 'Checkout key reused' USING ERRCODE='23514';
   END IF;
   RETURN previous.reference;
 END IF;
 IF NOT payload ? 'product_id' THEN
   RETURN public.checkout_book(payload,request_id,access_hash,fingerprint);
 END IF;
 IF payload->>'type' IS DISTINCT FROM 'purchase' OR payload ?| ARRAY['book_id','borrow_date','due_date']
    OR EXISTS(SELECT FROM public.sales WHERE checkout_key=request_id)
    OR EXISTS(SELECT FROM public.borrowings WHERE checkout_key=request_id) THEN
   RAISE EXCEPTION 'Invalid retail checkout' USING ERRCODE='23514';
 END IF;
 units := (payload->>'quantity')::integer;
 -- The row lock forces a concurrent buyer to recheck stock and price after waiting.
 UPDATE public.products SET stock=stock-units WHERE id=(payload->>'product_id')::integer
   AND units BETWEEN 1 AND 99 AND stock>=units AND price=(payload->>'quoted_price')::numeric
   RETURNING * INTO item;
 IF NOT FOUND THEN RAISE EXCEPTION 'Stock or price changed' USING ERRCODE='23514'; END IF;
 INSERT INTO public.clients(first_name,last_name,phone,email,address)
 VALUES(payload->>'first_name',payload->>'last_name',payload->>'phone',payload->>'email',payload->>'address')
 ON CONFLICT(phone) DO NOTHING RETURNING id INTO buyer;
 IF buyer IS NULL THEN SELECT id INTO buyer FROM public.clients WHERE phone=payload->>'phone'; END IF;
 INSERT INTO public.product_sales(product_id,client_id,product_name,unit_price,quantity,payment_method,
   checkout_key,receipt_access_hash,request_hash,full_name,phone,email,address)
 VALUES(item.id,buyer,item.name,item.price,units,payload->>'payment_method',request_id,access_hash,fingerprint,
   (payload->>'first_name') || ' ' || (payload->>'last_name'),payload->>'phone',payload->>'email',payload->>'address')
 RETURNING reference INTO result;
 RETURN result;
END $$;

CREATE FUNCTION checkout_receipt(transaction_reference text,access_hash text)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT coalesce(public.book_receipt(transaction_reference,access_hash),(
   SELECT jsonb_build_object('reference',reference,'type','purchase','created_at',created_at,
   'client',jsonb_build_object('full_name',full_name,'phone',phone,'email',email,'address',address),
   'product_name',product_name,'unit_price',unit_price::text,'quantity',quantity,
   'total',(unit_price*quantity)::text,'payment_method',payment_method,'status','confirmed')
   FROM public.product_sales WHERE reference=transaction_reference AND receipt_access_hash=access_hash
    AND created_at > now() - interval '1 hour'))
$$;

CREATE FUNCTION expire_reservations() RETURNS void LANGUAGE sql SECURITY DEFINER
 SET search_path=pg_catalog,public SET timezone='Asia/Riyadh' AS $$
 UPDATE public.borrowings SET status='cancelled' WHERE status='reserved' AND due_date<=CURRENT_DATE
$$;
CREATE INDEX pending_expiry ON borrowings(due_date) WHERE status='reserved';

-- One active session per staff account. Password resets and deactivation revoke it.
ALTER TABLE user_accounts ADD COLUMN session_hash text UNIQUE, ADD COLUMN session_until timestamptz;
CREATE FUNCTION revoke_session() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 NEW.session_hash:=NULL;
 NEW.session_until:=NULL;
 RETURN NEW;
END $$;
CREATE TRIGGER revoke_login BEFORE UPDATE OF password_hash,is_active,employee_id ON user_accounts
 FOR EACH ROW EXECUTE FUNCTION revoke_session();

-- Fixed windows survive restarts. No IP addresses, chat text or usernames are stored.
CREATE TABLE request_limits (
 bucket text PRIMARY KEY, hits integer NOT NULL, expires timestamptz NOT NULL
);
CREATE INDEX limits_expiry ON request_limits(expires);
REVOKE EXECUTE ON FUNCTION complete_checkout(jsonb,uuid,text,text),checkout_receipt(text,text),expire_reservations() FROM PUBLIC;
