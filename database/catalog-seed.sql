-- Fictional demonstration books. Safe to rerun: existing books and copy states are preserved.
BEGIN;
SELECT pg_advisory_xact_lock(846231002);
INSERT INTO books(isbn,title,page_count,publication_year,genre,description,price,publisher_id)
SELECT seed.*, (SELECT id FROM publishers ORDER BY id LIMIT 1) FROM (VALUES
 ('9782000000001','The Python Workshop',187,2023,'Programming','A fictional demonstration title with approachable explanations and practical examples.',52.00),
 ('9782000000002','Readable JavaScript',194,2024,'Programming','A fictional demonstration title with approachable explanations and practical examples.',59.00),
 ('9782000000003','Building Web Applications',201,2025,'Programming','A fictional demonstration title with approachable explanations and practical examples.',66.00),
 ('9782000000004','Practical TypeScript',208,2026,'Programming','A fictional demonstration title with approachable explanations and practical examples.',73.00),
 ('9782000000005','Testing Software Well',215,2022,'Programming','A fictional demonstration title with approachable explanations and practical examples.',80.00),
 ('9782000000006','Algorithms in Practice',222,2023,'Programming','A fictional demonstration title with approachable explanations and practical examples.',87.00),
 ('9782000000007','A Guide to Git',229,2024,'Programming','A fictional demonstration title with approachable explanations and practical examples.',94.00),
 ('9782000000008','Operating Systems Illustrated',236,2025,'Computer Science','A fictional demonstration title with approachable explanations and practical examples.',101.00),
 ('9782000000009','Designing Reliable Databases',243,2026,'Computer Science','A fictional demonstration title with approachable explanations and practical examples.',108.00),
 ('9782000000010','Computer Architecture Essentials',250,2022,'Computer Science','A fictional demonstration title with approachable explanations and practical examples.',115.00),
 ('9782000000011','Cloud Computing Fundamentals',257,2023,'Computer Science','A fictional demonstration title with approachable explanations and practical examples.',122.00),
 ('9782000000012','Introduction to Cybersecurity',264,2024,'Computer Science','A fictional demonstration title with approachable explanations and practical examples.',129.00),
 ('9782000000013','Understanding Machine Learning',271,2025,'Computer Science','A fictional demonstration title with approachable explanations and practical examples.',51.00),
 ('9782000000014','Distributed Systems Made Clear',278,2026,'Computer Science','A fictional demonstration title with approachable explanations and practical examples.',58.00),
 ('9782000000015','The Chemistry of Everyday Life',285,2022,'Science','A fictional demonstration title with approachable explanations and practical examples.',65.00),
 ('9782000000016','Exploring the Solar System',292,2023,'Science','A fictional demonstration title with approachable explanations and practical examples.',72.00),
 ('9782000000017','Physics Through Experiments',299,2024,'Science','A fictional demonstration title with approachable explanations and practical examples.',79.00),
 ('9782000000018','The Living Cell',306,2025,'Science','A fictional demonstration title with approachable explanations and practical examples.',86.00),
 ('9782000000019','An Ocean of Discovery',313,2026,'Science','A fictional demonstration title with approachable explanations and practical examples.',93.00),
 ('9782000000020','A Field Guide to Geology',320,2022,'Science','A fictional demonstration title with approachable explanations and practical examples.',100.00),
 ('9782000000021','The Nature of Light',327,2023,'Science','A fictional demonstration title with approachable explanations and practical examples.',107.00),
 ('9782000000022','Stories Along the Coast',334,2024,'Literature','A fictional demonstration title with approachable explanations and practical examples.',114.00),
 ('9782000000023','A Garden of Short Stories',341,2025,'Literature','A fictional demonstration title with approachable explanations and practical examples.',121.00),
 ('9782000000024','Reading World Literature',348,2026,'Literature','A fictional demonstration title with approachable explanations and practical examples.',128.00),
 ('9782000000025','The Poetry Notebook',355,2022,'Literature','A fictional demonstration title with approachable explanations and practical examples.',50.00),
 ('9782000000026','Letters from the Old City',362,2023,'Literature','A fictional demonstration title with approachable explanations and practical examples.',57.00),
 ('9782000000027','The Last Olive Tree',369,2024,'Literature','A fictional demonstration title with approachable explanations and practical examples.',64.00),
 ('9782000000028','An Introduction to Storytelling',376,2025,'Literature','A fictional demonstration title with approachable explanations and practical examples.',71.00),
 ('9782000000029','Calculus Step by Step',383,2026,'Mathematics','A fictional demonstration title with approachable explanations and practical examples.',78.00),
 ('9782000000030','The Geometry Handbook',390,2022,'Mathematics','A fictional demonstration title with approachable explanations and practical examples.',85.00),
 ('9782000000031','Linear Algebra in Action',397,2023,'Mathematics','A fictional demonstration title with approachable explanations and practical examples.',92.00),
 ('9782000000032','Probability for Beginners',404,2024,'Mathematics','A fictional demonstration title with approachable explanations and practical examples.',99.00),
 ('9782000000033','Patterns and Proofs',411,2025,'Mathematics','A fictional demonstration title with approachable explanations and practical examples.',106.00),
 ('9782000000034','Everyday Mathematics',418,2026,'Mathematics','A fictional demonstration title with approachable explanations and practical examples.',113.00),
 ('9782000000035','Discrete Mathematics Essentials',425,2022,'Mathematics','A fictional demonstration title with approachable explanations and practical examples.',120.00),
 ('9782000000036','Living with Renewable Energy',432,2023,'Environment','A fictional demonstration title with approachable explanations and practical examples.',127.00),
 ('9782000000037','The Urban Garden',439,2024,'Environment','A fictional demonstration title with approachable explanations and practical examples.',49.00),
 ('9782000000038','Understanding Climate',446,2025,'Environment','A fictional demonstration title with approachable explanations and practical examples.',56.00),
 ('9782000000039','Wildlife and Conservation',453,2026,'Environment','A fictional demonstration title with approachable explanations and practical examples.',63.00),
 ('9782000000040','Rethinking Water',460,2022,'Environment','A fictional demonstration title with approachable explanations and practical examples.',70.00),
 ('9782000000041','Designing Greener Buildings',467,2023,'Environment','A fictional demonstration title with approachable explanations and practical examples.',77.00),
 ('9782000000042','The Circular Economy',474,2024,'Environment','A fictional demonstration title with approachable explanations and practical examples.',84.00),
 ('9782000000043','Starting a Small Business',481,2025,'Business','A fictional demonstration title with approachable explanations and practical examples.',91.00),
 ('9782000000044','Principles of Marketing',488,2026,'Business','A fictional demonstration title with approachable explanations and practical examples.',98.00),
 ('9782000000045','Accounting Made Clear',495,2022,'Business','A fictional demonstration title with approachable explanations and practical examples.',105.00),
 ('9782000000046','Leading Better Teams',502,2023,'Business','A fictional demonstration title with approachable explanations and practical examples.',112.00),
 ('9782000000047','The Economics Companion',509,2024,'Business','A fictional demonstration title with approachable explanations and practical examples.',119.00),
 ('9782000000048','Managing Projects Well',516,2025,'Business','A fictional demonstration title with approachable explanations and practical examples.',126.00),
 ('9782000000049','Designing Useful Products',523,2026,'Business','A fictional demonstration title with approachable explanations and practical examples.',48.00),
 ('9782000000050','Learning How to Learn',530,2022,NULL,'A fictional demonstration title with approachable explanations and practical examples.',55.00),
 ('9782000000051','A Journey Through History',537,2023,NULL,'A fictional demonstration title with approachable explanations and practical examples.',62.00),
 ('9782000000052','The Everyday Design Book',544,2024,NULL,'A fictional demonstration title with approachable explanations and practical examples.',69.00),
 ('9782000000053','An Introduction to Philosophy',551,2025,NULL,'A fictional demonstration title with approachable explanations and practical examples.',76.00),
 ('9782000000054','Creative Thinking in Practice',558,2026,NULL,'A fictional demonstration title with approachable explanations and practical examples.',83.00),
 ('9782000000055','The Art of Observation',565,2022,NULL,'A fictional demonstration title with approachable explanations and practical examples.',90.00),
 ('9782000000056','Maps of the Ancient World',572,2023,NULL,'A fictional demonstration title with approachable explanations and practical examples.',97.00)
) AS seed(isbn,title,page_count,publication_year,genre,description,price)
ON CONFLICT(isbn) DO NOTHING;
INSERT INTO book_authors(book_id,author_id)
SELECT b.id,a.id FROM books b CROSS JOIN LATERAL (SELECT id FROM authors ORDER BY id LIMIT 1) a
WHERE b.isbn LIKE '978200000%' ON CONFLICT DO NOTHING;
INSERT INTO book_copies(book_id,shelf_id,copy_code,status)
SELECT b.id,s.id,'DEMO-' || b.isbn || '-' || n,'available'
FROM books b CROSS JOIN LATERAL (SELECT id FROM shelves ORDER BY id LIMIT 1) s CROSS JOIN generate_series(1,3) n
WHERE b.isbn LIKE '978200000%' ON CONFLICT(copy_code) DO NOTHING;
COMMIT;
