-- Run as database owner with CREATEROLE. Passwords are set separately with psql \password.
BEGIN;
DO $$ BEGIN
 IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='kiosk_reader') THEN CREATE ROLE kiosk_reader LOGIN; END IF;
 IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='kiosk_librarian') THEN CREATE ROLE kiosk_librarian LOGIN; END IF;
 IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='kiosk_admin') THEN CREATE ROLE kiosk_admin LOGIN; END IF;
 IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='kiosk_auth') THEN CREATE ROLE kiosk_auth LOGIN; END IF;
END $$;
DO $$ BEGIN
 IF EXISTS (SELECT FROM pg_roles r WHERE r.rolname IN ('kiosk_reader','kiosk_librarian','kiosk_admin','kiosk_auth')
 AND (r.rolsuper OR r.rolcreatedb OR r.rolcreaterole OR r.rolreplication OR r.rolbypassrls))
 OR EXISTS (SELECT FROM pg_auth_members m JOIN pg_roles r ON r.oid=m.member
 WHERE r.rolname IN ('kiosk_reader','kiosk_librarian','kiosk_admin','kiosk_auth'))
 THEN RAISE EXCEPTION 'Kiosk roles must not have elevated attributes or inherited role memberships'; END IF;
END $$;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM kiosk_reader,kiosk_librarian,kiosk_admin,kiosk_auth;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM kiosk_reader,kiosk_librarian,kiosk_admin,kiosk_auth;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM kiosk_reader,kiosk_librarian,kiosk_admin,kiosk_auth;
REVOKE ALL ON SCHEMA public FROM kiosk_reader,kiosk_librarian,kiosk_admin,kiosk_auth;
GRANT USAGE ON SCHEMA public TO kiosk_reader,kiosk_librarian,kiosk_admin,kiosk_auth;
GRANT SELECT ON public_catalog TO kiosk_reader,kiosk_librarian,kiosk_admin;
GRANT SELECT,INSERT,UPDATE,DELETE ON books,authors,book_authors,publishers,shelves,book_copies TO kiosk_librarian,kiosk_admin;
GRANT USAGE ON SEQUENCE books_id_seq,authors_id_seq,publishers_id_seq,shelves_id_seq,book_copies_id_seq TO kiosk_librarian;
GRANT SELECT,INSERT,UPDATE,DELETE ON employees,user_accounts,invoices,invoice_items TO kiosk_admin;
GRANT SELECT ON roles TO kiosk_admin;
GRANT SELECT,INSERT,UPDATE,DELETE ON clients TO kiosk_librarian,kiosk_admin;
GRANT SELECT ON borrowings,sales TO kiosk_librarian,kiosk_admin;
GRANT INSERT (client_id,book_copy_id,borrow_date,due_date,status) ON borrowings TO kiosk_librarian,kiosk_admin;
GRANT UPDATE (status,returned_date) ON borrowings TO kiosk_librarian,kiosk_admin;
GRANT INSERT (client_id,book_copy_id,sale_date) ON sales TO kiosk_librarian,kiosk_admin;
GRANT USAGE ON SEQUENCE clients_id_seq,borrowings_id_seq,sales_id_seq TO kiosk_librarian;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO kiosk_admin;
-- The login pool can only invoke these narrow, owner-executed functions.
CREATE OR REPLACE FUNCTION authenticate_staff(login_name text)
RETURNS TABLE(id integer,password_hash text,is_active boolean,role text)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT u.id,u.password_hash,u.is_active,r.name FROM public.user_accounts u
 JOIN public.employees e ON e.id=u.employee_id JOIN public.roles r ON r.id=e.role_id WHERE u.username=login_name;
$$;
CREATE OR REPLACE FUNCTION staff_identity(account_id integer)
RETURNS TABLE(id integer,role text)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT u.id,r.name FROM public.user_accounts u JOIN public.employees e ON e.id=u.employee_id
 JOIN public.roles r ON r.id=e.role_id WHERE u.id=account_id AND u.is_active;
$$;
REVOKE ALL ON FUNCTION authenticate_staff(text),staff_identity(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION authenticate_staff(text),staff_identity(integer) TO kiosk_auth;
GRANT EXECUTE ON FUNCTION complete_checkout(jsonb,uuid,text,text),checkout_receipt(text,text) TO kiosk_auth;
-- pg_trgm routines are needed to query the public view.
GRANT EXECUTE ON FUNCTION similarity(text,text),word_similarity(text,text) TO kiosk_reader,kiosk_librarian,kiosk_admin;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
GRANT SELECT ON public_products TO kiosk_reader;
GRANT SELECT,INSERT,UPDATE,DELETE ON products TO kiosk_librarian,kiosk_admin;
GRANT USAGE ON SEQUENCE products_id_seq TO kiosk_librarian;
GRANT SELECT (id,product_id,client_id,product_name,unit_price,quantity,payment_method,created_at,reference)
 ON product_sales TO kiosk_librarian,kiosk_admin;
CREATE OR REPLACE FUNCTION set_staff_session(account integer, token_hash text, verified_hash text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 UPDATE public.user_accounts SET session_hash=token_hash,session_until=now()+interval '8 hours'
 WHERE id=account AND is_active AND password_hash=verified_hash;
 RETURN FOUND;
END $$;
CREATE OR REPLACE FUNCTION session_identity(token_hash text)
RETURNS TABLE(id integer,role text) LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT u.id,r.name FROM public.user_accounts u JOIN public.employees e ON e.id=u.employee_id
 JOIN public.roles r ON r.id=e.role_id WHERE u.session_hash=token_hash AND u.session_until>now() AND u.is_active
$$;
CREATE OR REPLACE FUNCTION sign_out(token_hash text) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 UPDATE public.user_accounts SET session_hash=NULL,session_until=NULL WHERE session_hash=token_hash
$$;
CREATE OR REPLACE FUNCTION take_request(key text, maximum integer, seconds integer) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE used integer;
BEGIN
 DELETE FROM public.request_limits WHERE expires<=now();
 INSERT INTO public.request_limits AS b VALUES(key,1,now()+make_interval(secs=>seconds))
 ON CONFLICT(bucket) DO UPDATE SET hits=b.hits+1 RETURNING hits INTO used;
 RETURN used<=maximum;
END $$;
REVOKE ALL ON FUNCTION set_staff_session(integer,text,text), session_identity(text), sign_out(text), take_request(text,integer,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION set_staff_session(integer,text,text), session_identity(text), sign_out(text), take_request(text,integer,integer), expire_reservations() TO kiosk_auth;
-- A checkout token is allowed only while its short-lived entry exists.
-- Use the existing expiry index and cleanup instead of retaining visitor identities.
CREATE OR REPLACE FUNCTION checkout_session_valid(token_hash text) RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT EXISTS(SELECT FROM public.request_limits WHERE bucket='checkout-session:'||token_hash AND expires>now())
$$;
CREATE OR REPLACE FUNCTION close_checkout_session(token_hash text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 DELETE FROM public.request_limits WHERE bucket='checkout-session:'||token_hash
$$;
REVOKE ALL ON FUNCTION checkout_session_valid(text),close_checkout_session(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION checkout_session_valid(text),close_checkout_session(text) TO kiosk_auth;
COMMIT;
