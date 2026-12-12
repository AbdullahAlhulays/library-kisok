-- Guest checkout uses narrow owner-executed functions, never table access.
ALTER TABLE clients ADD COLUMN address text CHECK (length(address) <= 500);
ALTER TABLE sales
 ADD COLUMN reference text NOT NULL UNIQUE DEFAULT ('PUR-' || gen_random_uuid()),
 ADD COLUMN created_at timestamptz NOT NULL DEFAULT now(),
 ADD COLUMN payment_method text CHECK (payment_method IN ('visa_mastercard','apple_pay','mada','cash')),
 ADD COLUMN client_details jsonb,
 ADD COLUMN receipt_access_hash text CHECK (receipt_access_hash ~ '^[0-9a-f]{64}$'),
 ADD COLUMN checkout_key uuid UNIQUE,
 ADD COLUMN request_hash text;
ALTER TABLE borrowings
 ADD COLUMN reference text NOT NULL UNIQUE DEFAULT ('BRW-' || gen_random_uuid()),
 ADD COLUMN created_at timestamptz NOT NULL DEFAULT now(),
 ADD COLUMN client_details jsonb,
 ADD COLUMN receipt_access_hash text CHECK (receipt_access_hash ~ '^[0-9a-f]{64}$'),
 ADD COLUMN checkout_key uuid UNIQUE,
 ADD COLUMN request_hash text;

CREATE FUNCTION complete_checkout(payload jsonb, request_id uuid, access_hash text, fingerprint text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public SET timezone='Asia/Riyadh' AS $$
DECLARE previous record; selected_copy integer; selected_book public.books;
 client integer; details jsonb; result text; starts date; ends date;
BEGIN
 IF current_setting('transaction_isolation') <> 'read committed'
   OR request_id IS NULL OR access_hash IS NULL OR access_hash !~ '^[0-9a-f]{64}$'
   OR fingerprint IS NULL OR fingerprint !~ '^[0-9a-f]{64}$' THEN
   RAISE EXCEPTION 'Invalid checkout' USING ERRCODE='23514';
 END IF;
 -- One lock covers retries of either transaction type, including simultaneous requests.
 PERFORM pg_advisory_xact_lock(hashtextextended(request_id::text,0));
 SELECT reference,receipt_access_hash,request_hash INTO previous FROM (
   SELECT reference,receipt_access_hash,request_hash FROM public.sales WHERE checkout_key=request_id
   UNION ALL SELECT reference,receipt_access_hash,request_hash FROM public.borrowings WHERE checkout_key=request_id
 ) transactions LIMIT 1;
 IF FOUND THEN
   IF previous.receipt_access_hash<>access_hash OR previous.request_hash<>fingerprint THEN
     RAISE EXCEPTION 'Checkout key already used' USING ERRCODE='23514';
   END IF;
   RETURN previous.reference;
 END IF;
 IF payload->>'type' NOT IN ('purchase','borrowing') OR payload->>'type' IS NULL THEN
   RAISE EXCEPTION 'Invalid checkout type' USING ERRCODE='23514';
 END IF;
 IF payload->>'type'='borrowing' THEN
   starts := (payload->>'borrow_date')::date; ends := (payload->>'due_date')::date;
   IF starts IS NULL OR ends IS NULL OR NOT isfinite(starts) OR NOT isfinite(ends)
     OR starts<CURRENT_DATE OR ends<=starts OR ends>starts+3 THEN
     RAISE EXCEPTION 'Invalid borrowing dates' USING ERRCODE='23514';
   END IF;
 ELSIF payload->>'payment_method' IS NULL OR payload->>'payment_method' NOT IN ('visa_mastercard','apple_pay','mada','cash') THEN
   RAISE EXCEPTION 'Choose a simulated payment method' USING ERRCODE='23514';
 END IF;
 SELECT c.id INTO selected_copy FROM public.book_copies c
 WHERE c.book_id=(payload->>'book_id')::integer
 AND ((payload->>'type'='purchase' AND c.status='available')
   OR (payload->>'type'='borrowing' AND c.status IN ('available','reserved')))
 AND NOT EXISTS(SELECT FROM public.sales WHERE book_copy_id=c.id)
 AND NOT EXISTS(SELECT FROM public.borrowings WHERE book_copy_id=c.id AND
   ((payload->>'type'='purchase' AND status IN ('reserved','borrowed'))
     OR (payload->>'type'='borrowing' AND status IN ('reserved','borrowed') AND
       daterange(borrow_date,due_date,'[)') && daterange(starts,ends,'[)'))))
 ORDER BY c.id FOR UPDATE OF c SKIP LOCKED LIMIT 1;
 IF selected_copy IS NULL THEN RAISE EXCEPTION 'No eligible copy available' USING ERRCODE='23514'; END IF;
 SELECT * INTO selected_book FROM public.books WHERE id=(payload->>'book_id')::integer FOR SHARE;
 IF (payload->>'type'='purchase' AND (NOT selected_book.is_sellable
     OR (payload->>'quoted_price') IS NULL OR selected_book.price<>(payload->>'quoted_price')::numeric))
   OR (payload->>'type'='borrowing' AND NOT selected_book.is_borrowable) THEN
   RAISE EXCEPTION 'Book eligibility or price changed' USING ERRCODE='23514';
 END IF;
 -- A phone number is not proof of identity: preserve an existing client's profile.
 INSERT INTO public.clients(first_name,last_name,phone,email,address)
 VALUES(payload->>'first_name',payload->>'last_name',payload->>'phone',payload->>'email',payload->>'address')
 ON CONFLICT(phone) DO NOTHING RETURNING id INTO client;
 IF client IS NULL THEN SELECT id INTO client FROM public.clients WHERE phone=payload->>'phone'; END IF;
 details := jsonb_build_object('full_name',payload->>'first_name' || ' ' || (payload->>'last_name'),
   'email',payload->>'email','phone',payload->>'phone','address',payload->>'address','book_title',selected_book.title);
 IF payload->>'type'='purchase' THEN
   INSERT INTO public.sales(client_id,book_copy_id,payment_method,client_details,receipt_access_hash,checkout_key,request_hash)
   VALUES(client,selected_copy,payload->>'payment_method',details,access_hash,request_id,fingerprint) RETURNING reference INTO result;
 ELSE
   INSERT INTO public.borrowings(client_id,book_copy_id,borrow_date,due_date,status,client_details,receipt_access_hash,checkout_key,request_hash)
   VALUES(client,selected_copy,starts,ends,CASE WHEN starts=CURRENT_DATE THEN 'borrowed' ELSE 'reserved' END,
     details,access_hash,request_id,fingerprint) RETURNING reference INTO result;
 END IF;
 RETURN result;
END $$;

CREATE FUNCTION checkout_receipt(transaction_reference text, access_hash text)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT jsonb_build_object('reference',reference,'type','purchase','created_at',created_at,
   'client',client_details,'total',sale_price::text,'payment_method',payment_method,'status','confirmed')
 FROM public.sales WHERE reference=transaction_reference AND receipt_access_hash=access_hash AND client_details IS NOT NULL
 AND created_at > now() - interval '1 hour'
 UNION ALL
 SELECT jsonb_build_object('reference',reference,'type','borrowing','created_at',created_at,
   'client',client_details,'total','0.00','borrow_date',borrow_date,'due_date',due_date,'status',status)
 FROM public.borrowings WHERE reference=transaction_reference AND receipt_access_hash=access_hash AND client_details IS NOT NULL
 AND created_at > now() - interval '1 hour';
$$;
REVOKE ALL ON FUNCTION complete_checkout(jsonb,uuid,text,text),checkout_receipt(text,text) FROM PUBLIC;
