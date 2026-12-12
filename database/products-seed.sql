-- Fictional store range. Run once when installing the demonstration catalog.
INSERT INTO products(name,category,description,location,price,stock) VALUES
('Tide Blue Gel Pen','Writing','Fine 0.5 mm tip with quick-drying blue ink and a soft grip.','Studio A1',4.50,42),
('Dune Graphite Pencils','Writing','Six HB pencils with natural cedar barrels for sketching and notes.','Studio A1',8.00,18),
('Cloud White Eraser','Writing','A soft, dust-free vinyl eraser with a paper sleeve.','Studio A2',2.50,35),
('Brass Pencil Sharpener','Writing','Single-hole metal sharpener for standard pencils.','Studio A2',6.00,15),
('Palm A5 Notebook','Paper','96 ruled pages, a linen cover and a ribbon marker.','Studio B1',19.50,24),
('Ivory Writing Paper','Paper','50 lined A4 sheets with a narrow left margin.','Studio B2',11.00,16),
('Bright A4 Printer Paper','Paper','500 sheets of white 80 gsm paper for double-sided printing.','Studio B2',24.00,12),
('Citrus Highlighters','Writing','Four pastel chisel-tip highlighters in a reusable case.','Studio A3',13.50,21),
('Slate Board Markers','Writing','Black, blue and red dry-erase markers for whiteboards.','Studio A3',15.00,9),
('Clear Metric Ruler','Tools','Transparent 30 cm ruler with millimetre markings.','Studio C1',3.50,32),
('Sand A4 Folder','Organizers','A translucent document folder with snap closure.','Studio C2',5.00,20),
('Indigo Ring Binder','Organizers','Two-ring A4 binder with a 35 mm spine and label pocket.','Studio C2',16.00,10),
('Apricot Sticky Notes','Paper','A pad of 100 removable 76 mm squares.','Studio B3',6.50,30),
('Crescent Brass Bookmark','Tools','Thin brushed brass page clip with a crescent cutout.','Studio C1',12.00,17),
('Oasis Watercolour Set','Art','Twelve watercolour pans, a mixing tray and a travel brush.','Studio D1',39.00,7),
('Charcoal Drawing Kit','Art','Three charcoal grades, a blending stump and a kneaded eraser.','Studio D1',26.00,0),
('Coast Sketchbook','Art','A4 spiral pad with 40 heavyweight drawing sheets.','Studio D2',28.00,14),
('Midnight Black Pen','Writing','Refillable black ballpoint pen with a fine steel tip.','Studio A1',7.50,19)
ON CONFLICT(name) DO NOTHING;
