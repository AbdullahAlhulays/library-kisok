-- Fictional demonstration books. Safe to rerun: existing books and copy states are preserved.
BEGIN;
SELECT pg_advisory_xact_lock(846231002);
INSERT INTO books(isbn,title,page_count,publication_year,genre,description,price,publisher_id)
SELECT seed.*, (SELECT id FROM publishers ORDER BY id OFFSET (right(seed.isbn,2)::int % (SELECT count(*) FROM publishers)) LIMIT 1) FROM (VALUES
 ('9782000000001','The Python Workshop',187,2023,'Programming','Build a command-line notebook while learning loops, functions and files.',52.00),
 ('9782000000002','Readable JavaScript',194,2024,'Programming','Small refactorings that make browser scripts easier to maintain.',59.00),
 ('9782000000003','Building Web Applications',201,2025,'Programming','From forms and routes to publishing a working web app.',66.00),
 ('9782000000004','Practical TypeScript',208,2026,'Programming','Use types to model orders, validate data and prevent mistakes.',73.00),
 ('9782000000005','Testing Software Well',215,2022,'Programming','Write a practical test plan for a changing codebase.',80.00),
 ('9782000000006','Algorithms in Practice',222,2023,'Programming','Trace sorting and pathfinding algorithms with visual examples.',87.00),
 ('9782000000007','A Guide to Git',229,2024,'Programming','Branch, review and merge a team project without losing work.',94.00),
 ('9782000000008','Operating Systems Illustrated',236,2025,'Computer Science','Diagrams reveal how processes share memory and processor time.',101.00),
 ('9782000000009','Designing Reliable Databases',243,2026,'Computer Science','Explore indexing, backups and recovery through a bookstore project.',108.00),
 ('9782000000010','Computer Architecture Essentials',250,2022,'Computer Science','Follow a single instruction through memory and the processor.',115.00),
 ('9782000000011','Cloud Computing Fundamentals',257,2023,'Computer Science','Plan compute, storage and network resources for a small service.',122.00),
 ('9782000000012','Introduction to Cybersecurity',264,2024,'Computer Science','A guide to protecting accounts and keeping software updated.',129.00),
 ('9782000000013','Understanding Machine Learning',271,2025,'Computer Science','Compare predictions and training data using small experiments.',51.00),
 ('9782000000014','Distributed Systems Made Clear',278,2026,'Computer Science','Why messages, timing and partial failures shape networked systems.',58.00),
 ('9782000000015','The Chemistry of Everyday Life',285,2022,'Science','Discover the reactions behind cooking, soap and rust.',65.00),
 ('9782000000016','Exploring the Solar System',292,2023,'Science','Maps and illustrated profiles of planets and their moons.',72.00),
 ('9782000000017','Physics Through Experiments',299,2024,'Science','Measure motion, light and sound with classroom activities.',79.00),
 ('9782000000018','The Living Cell',306,2025,'Science','An illustrated tour of cell structure and division.',86.00),
 ('9782000000019','An Ocean of Discovery',313,2026,'Science','Explore deep currents, coral reefs and changing shorelines.',93.00),
 ('9782000000020','A Field Guide to Geology',320,2022,'Science','Recognise common rocks and read the landscape around them.',100.00),
 ('9782000000021','The Nature of Light',327,2023,'Science','From reflections to rainbows, an introduction to optics.',107.00),
 ('9782000000022','Stories Along the Coast',334,2024,'Literature','Six families follow the changing fortunes of a harbour town.',114.00),
 ('9782000000023','A Garden of Short Stories',341,2025,'Literature','Short fiction about neighbours who share a walled courtyard.',121.00),
 ('9782000000024','Reading World Literature',348,2026,'Literature','Compare novels across languages, traditions and centuries.',128.00),
 ('9782000000025','The Poetry Notebook',355,2022,'Literature','Writing prompts for exploring rhythm and imagery.',50.00),
 ('9782000000026','Letters from the Old City',362,2023,'Literature','An archivist discovers a friendship in a bundle of letters.',57.00),
 ('9782000000027','The Last Olive Tree',369,2024,'Literature','Three generations return home to save a family orchard.',64.00),
 ('9782000000028','An Introduction to Storytelling',376,2025,'Literature','Craft characters, shape scenes and revise a first draft.',71.00),
 ('9782000000029','Calculus Step by Step',383,2026,'Mathematics','Worked examples of limits, differentiation and integration.',78.00),
 ('9782000000030','The Geometry Handbook',390,2022,'Mathematics','Explore angles, proofs and solids with labelled diagrams.',85.00),
 ('9782000000031','Linear Algebra in Action',397,2023,'Mathematics','Model transformations with vectors, matrices and systems of equations.',92.00),
 ('9782000000032','Probability for Beginners',404,2024,'Mathematics','Explore chance using cards, dice and everyday decisions.',99.00),
 ('9782000000033','Patterns and Proofs',411,2025,'Mathematics','Learn to reason from observations to rigorous arguments.',106.00),
 ('9782000000034','Everyday Mathematics',418,2026,'Mathematics','Useful calculations for travel, shopping and household planning.',113.00),
 ('9782000000035','Discrete Mathematics Essentials',425,2022,'Mathematics','Counting, graph theory and logic for computing students.',120.00),
 ('9782000000036','Living with Renewable Energy',432,2023,'Environment','Explore household solar, wind and battery systems.',127.00),
 ('9782000000037','The Urban Garden',439,2024,'Environment','Grow herbs and vegetables in small spaces in warm climates.',49.00),
 ('9782000000038','Understanding Climate',446,2025,'Environment','Read the evidence behind long-term weather trends.',56.00),
 ('9782000000039','Wildlife and Conservation',453,2026,'Environment','Tracking habitats and protecting vulnerable species in arid regions.',63.00),
 ('9782000000040','Rethinking Water',460,2022,'Environment','Freshwater planning for growing desert cities.',70.00),
 ('9782000000041','Designing Greener Buildings',467,2023,'Environment','How light, materials and ventilation shape efficient buildings.',77.00),
 ('9782000000042','The Circular Economy',474,2024,'Environment','Repair, reuse and design products for a longer life.',84.00),
 ('9782000000043','Starting a Small Business',481,2025,'Business','Test a business idea and plan the first year of trading.',91.00),
 ('9782000000044','Principles of Marketing',488,2026,'Business','Research audiences and build a campaign on a small budget.',98.00),
 ('9782000000045','Accounting Made Clear',495,2022,'Business','Follow a month of entries from receipts to financial statements.',105.00),
 ('9782000000046','Leading Better Teams',502,2023,'Business','Plan effective meetings and give constructive feedback.',112.00),
 ('9782000000047','The Economics Companion',509,2024,'Business','An introduction to markets, prices and public goods.',119.00),
 ('9782000000048','Managing Projects Well',516,2025,'Business','Turn a project brief into milestones and a delivery schedule.',126.00),
 ('9782000000049','Designing Useful Products',523,2026,'Business','Observe users and test a prototype before production.',48.00),
 ('9782000000050','Learning How to Learn',530,2022,NULL,'Build a study routine using recall and spaced practice.',55.00),
 ('9782000000051','A Journey Through History',537,2023,NULL,'Trace trade routes that connected distant communities.',62.00),
 ('9782000000052','The Everyday Design Book',544,2024,NULL,'Discover the thinking behind everyday objects.',69.00),
 ('9782000000053','An Introduction to Philosophy',551,2025,NULL,'An accessible discussion of knowledge, ethics and identity.',76.00),
 ('9782000000054','Creative Thinking in Practice',558,2026,NULL,'Exercises for generating and testing new ideas.',83.00),
 ('9782000000055','The Art of Observation',565,2022,NULL,'Train your eye with field notes and drawing exercises.',90.00),
 ('9782000000056','Maps of the Ancient World',572,2023,NULL,'Compare early maps of cities, coastlines and caravan routes.',97.00)
) AS seed(isbn,title,page_count,publication_year,genre,description,price)
ON CONFLICT(isbn) DO NOTHING;
INSERT INTO book_authors(book_id,author_id)
SELECT b.id,a.id FROM books b CROSS JOIN LATERAL (SELECT id FROM authors ORDER BY id OFFSET (right(b.isbn,2)::int % (SELECT count(*) FROM authors)) LIMIT 1) a
WHERE b.isbn LIKE '978200000%' ON CONFLICT DO NOTHING;
INSERT INTO book_copies(book_id,shelf_id,copy_code,status)
SELECT b.id,s.id,'DEMO-' || b.isbn || '-' || n,'available'
FROM books b CROSS JOIN LATERAL (SELECT id FROM shelves ORDER BY id OFFSET (right(b.isbn,2)::int % (SELECT count(*) FROM shelves)) LIMIT 1) s CROSS JOIN generate_series(1,3) n
WHERE b.isbn LIKE '978200000%' ON CONFLICT(copy_code) DO NOTHING;
COMMIT;
