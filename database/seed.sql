-- Fictional assessment catalog and people. No login credentials are seeded.
BEGIN;
-- This assessment fixture uses fixed identity references. Never merge it into
-- unrelated or partially populated data. Existing complete fixtures are preserved.
DO $seed$
BEGIN
 IF EXISTS (SELECT 1 FROM books) OR EXISTS (SELECT 1 FROM publishers)
    OR EXISTS (SELECT 1 FROM employees) OR EXISTS (SELECT 1 FROM roles)
    OR EXISTS (SELECT 1 FROM authors) OR EXISTS (SELECT 1 FROM book_authors)
    OR EXISTS (SELECT 1 FROM shelves) OR EXISTS (SELECT 1 FROM book_copies)
    OR EXISTS (SELECT 1 FROM user_accounts) OR EXISTS (SELECT 1 FROM invoices)
    OR EXISTS (SELECT 1 FROM invoice_items) THEN
   IF (SELECT count(*) FROM books WHERE isbn IN
       ('9781000000001','9781000000002','9781000000003','9781000000004','9781000000005',
        '9781000000006','9781000000007','9781000000008','9781000000009','9781000000010')) = 10 THEN
     RAISE NOTICE 'Assessment catalog already present; preserving all existing records.';
     RETURN;
   END IF;
   RAISE EXCEPTION 'Seed requires an empty database or the complete assessment catalog; existing data was preserved.';
 END IF;
INSERT INTO roles(name) VALUES ('admin'),('librarian');
INSERT INTO publishers(name,address) VALUES ('Northstar Academic Press','Fictional University Park'),('Cedar Learning','Fictional Cedar Lane'),('Orbit Science Press',NULL);
INSERT INTO authors(first_name,last_name) VALUES ('Maya','Bennett'),('Omar','Reed'),('Lina','Hart'),('Evan','Brooks'),('Nora','Santos'),('Adam','Chen');
INSERT INTO books(isbn,title,page_count,publication_year,genre,description,publisher_id) VALUES
 ('9781000000001','Python Programming',320,2024,'Programming','A practical introduction to Python for beginners.',1),
 ('9781000000002','Clean Code',280,2023,'Programming','Refactor everyday programs with focused functions, meaningful names and useful tests.',1),
 ('9781000000003','Database Systems',460,2025,'Computer Science','Relational design, SQL, and database transactions.',2),
 ('9781000000004','Artificial Intelligence Foundations',390,2024,'Computer Science','Search, learning, and responsible artificial intelligence.',3),
 ('9781000000005','A Brief History of Astronomy',240,2021,'Science','An illustrated journey through discoveries of the night sky.',3),
 ('9781000000006','Modern Arabic Literature',210,2022,'Literature','An English introduction to contemporary Arabic storytelling.',2),
 ('9781000000007','Practical Statistics',350,2025,'Mathematics','Probability and statistics with worked examples.',1),
 ('9781000000008','Sustainable Cities',260,2023,'Environment','Urban design, transport, and sustainable communities.',2),
 ('9781000000009','Networks Explained',300,2024,'Computer Science','A beginner guide to computer networks and protocols.',3),
 ('9781000000010','The Art of Learning',180,2020,NULL,'Study habits and independent learning.',2);
INSERT INTO book_authors(book_id,author_id) VALUES (1,1),(2,2),(3,3),(3,4),(4,4),(4,6),(5,5),(6,3),(7,6),(8,5),(9,2),(10,1);
INSERT INTO shelves(row_number,column_number) VALUES (1,1),(1,2),(2,1),(2,2),(3,1);
INSERT INTO book_copies(book_id,shelf_id,copy_code,status) VALUES
 (1,1,'PY-001','available'),(1,2,'PY-002','unavailable'),(1,1,'PY-003','available'),
 (2,1,'CC-001','available'),(2,2,'CC-002','unavailable'),(3,2,'DB-001','available'),(3,2,'DB-002','available'),
 (4,3,'AI-001','unavailable'),(5,3,'AS-001','available'),(6,4,'LI-001','available'),
 (7,3,'ST-001','available'),(8,5,'SC-001','unavailable'),(9,2,'NE-001','available'),(10,4,'AL-001','available');
INSERT INTO employees(first_name,last_name,email,salary,role_id) VALUES
 ('Amal','Morgan','amal@example.invalid',7000,1),('Sami','Taylor','sami@example.invalid',5000,2),('Rana','Lee',NULL,4800,2);
INSERT INTO invoices(publisher_id,invoice_date,payment_status,payment_method) VALUES
 (1,'2026-09-01','paid','bank_transfer'),(2,'2026-10-12','pending','bank_transfer'),(3,'2026-10-20','paid','card');
INSERT INTO invoice_items(invoice_id,book_id,quantity,unit_price) VALUES
 (1,1,3,45),(1,2,2,39.50),(1,7,1,55),(2,3,2,62),(2,6,1,30),(3,4,1,59),(3,5,1,35);
END;
$seed$;
COMMIT;
