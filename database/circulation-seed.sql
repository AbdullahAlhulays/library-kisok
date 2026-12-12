-- Fictional demonstration records, isolated from all existing copies.
-- Run only as part of the first circulation migration.
DO $$
DECLARE client integer; copy integer; book integer; shelf integer; borrowing integer;
BEGIN
 SELECT id INTO book FROM books ORDER BY id LIMIT 1;
 SELECT id INTO shelf FROM shelves ORDER BY id LIMIT 1;
 IF book IS NULL OR shelf IS NULL THEN RETURN; END IF;
 INSERT INTO clients(first_name,last_name,phone,email) VALUES
 ('Sara','Khalid','+966500000901','sara@example.invalid') RETURNING id INTO client;
 INSERT INTO clients(first_name,last_name,phone,email) VALUES
 ('Faisal','Hassan','+966500000902','faisal@example.invalid'),
 ('Noura','Ali','+966500000903','noura@example.invalid');
 INSERT INTO book_copies(book_id,shelf_id,copy_code) VALUES(book,shelf,'DEMO-BORROW-001') RETURNING id INTO copy;
 INSERT INTO borrowings(client_id,book_copy_id,borrow_date,due_date,status)
 VALUES(client,copy,CURRENT_DATE,CURRENT_DATE+3,'borrowed');
 INSERT INTO book_copies(book_id,shelf_id,copy_code) VALUES(book,shelf,'DEMO-RESERVE-001') RETURNING id INTO copy;
 INSERT INTO borrowings(client_id,book_copy_id,borrow_date,due_date)
 VALUES(client,copy,CURRENT_DATE+4,CURRENT_DATE+6);
 INSERT INTO book_copies(book_id,shelf_id,copy_code) VALUES(book,shelf,'DEMO-RETURN-001') RETURNING id INTO copy;
 INSERT INTO borrowings(client_id,book_copy_id,borrow_date,due_date,status)
 VALUES(client,copy,CURRENT_DATE,CURRENT_DATE+1,'borrowed') RETURNING id INTO borrowing;
 UPDATE borrowings SET status='returned',returned_date=CURRENT_DATE WHERE id=borrowing;
 -- Keep demo copies from changing the original public availability counts.
 UPDATE book_copies SET status='unavailable' WHERE id=copy;
 INSERT INTO book_copies(book_id,shelf_id,copy_code) VALUES(book,shelf,'DEMO-SALE-001') RETURNING id INTO copy;
 INSERT INTO sales(client_id,book_copy_id) VALUES(client,copy);
END $$;
