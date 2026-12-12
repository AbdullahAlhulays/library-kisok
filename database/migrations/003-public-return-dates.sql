-- Publish only an aggregate expected return date, never a borrower or transaction.
CREATE OR REPLACE VIEW public_catalog AS
 SELECT b.id,b.isbn,b.title,b.page_count,b.publication_year,b.genre,b.description,b.publisher_id,p.name AS publisher,
 COALESCE((SELECT jsonb_agg(a.first_name || ' ' || a.last_name ORDER BY a.id)
 FROM book_authors ba JOIN authors a ON a.id=ba.author_id WHERE ba.book_id=b.id),'[]'::jsonb) AS authors,
 (SELECT count(*)::integer FROM book_copies c WHERE c.book_id=b.id AND c.status='available') AS available_count,
 COALESCE((SELECT jsonb_agg(jsonb_build_object('copy_code',c.copy_code,'status',c.status,
 'row_number',s.row_number,'column_number',s.column_number) ORDER BY c.id)
 FROM book_copies c JOIN shelves s ON s.id=c.shelf_id WHERE c.book_id=b.id),'[]'::jsonb) AS copies,
 b.price,b.is_borrowable,b.is_sellable,
 (SELECT min(br.due_date)::text FROM borrowings br JOIN book_copies c ON c.id=br.book_copy_id
 WHERE c.book_id=b.id AND br.status='borrowed') AS next_return_date
 FROM books b LEFT JOIN publishers p ON p.id=b.publisher_id;
