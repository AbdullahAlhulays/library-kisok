ALTER TABLE products ADD COLUMN name_ar text, ADD COLUMN description_ar text,
  ADD COLUMN family text, ADD COLUMN shade text;
CREATE OR REPLACE VIEW public_products AS
 SELECT id,name,category,description,location,price,stock,name_ar,description_ar,family,shade FROM products;

-- Snapshot the translated name at sale time, even if staff rename the item later.
ALTER TABLE product_sales ADD COLUMN product_name_ar text;
CREATE FUNCTION snapshot_product_translation() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 SELECT name_ar INTO NEW.product_name_ar FROM public.products WHERE id=NEW.product_id;
 RETURN NEW;
END $$;
CREATE TRIGGER snapshot_name BEFORE INSERT ON product_sales FOR EACH ROW EXECUTE FUNCTION snapshot_product_translation();
REVOKE EXECUTE ON FUNCTION snapshot_product_translation() FROM PUBLIC;
CREATE OR REPLACE FUNCTION checkout_receipt(transaction_reference text,access_hash text)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT coalesce(public.book_receipt(transaction_reference,access_hash),(
   SELECT jsonb_build_object('reference',reference,'type','purchase','created_at',created_at,
   'client',jsonb_build_object('full_name',full_name,'phone',phone,'email',email,'address',address),
   'product_name',product_name,'product_name_ar',product_name_ar,'unit_price',unit_price::text,'quantity',quantity,
   'total',(unit_price*quantity)::text,'payment_method',payment_method,'status','confirmed')
   FROM public.product_sales WHERE reference=transaction_reference AND receipt_access_hash=access_hash
    AND created_at > now() - interval '1 hour'))
$$;

UPDATE products p SET name_ar=t.ar,description_ar=t.details,family=t.family,shade=t.shade
FROM (VALUES
('Tide Blue Gel Pen','قلم تايد جل أزرق','حبر أزرق سريع الجفاف وسن دقيق 0.5 مم مع مسكة مريحة.','Tide Gel Pen','Blue'),
('Dune Graphite Pencils','أقلام ديون رصاص','ستة أقلام رصاص HB من خشب الأرز للرسم والتدوين.','Dune Graphite Pencils',NULL),
('Cloud White Eraser','ممحاة كلاود بيضاء','ممحاة فينيل ناعمة بغلاف ورقي لا تترك فتاتًا.','Cloud White Eraser',NULL),
('Brass Pencil Sharpener','براية نحاسية','براية معدنية بفتحة واحدة للأقلام العادية.','Brass Pencil Sharpener',NULL),
('Palm A5 Notebook','دفتر بالم A5','96 صفحة مسطرة بغلاف كتّاني وشريط لتحديد الصفحة.','Palm A5 Notebook',NULL),
('Ivory Writing Paper','ورق كتابة عاجي','50 ورقة مسطرة A4 بهامش جانبي ضيق.','Ivory Writing Paper',NULL),
('Bright A4 Printer Paper','ورق طباعة برايت A4','رزمة 500 ورقة بيضاء بوزن 80 جم للطباعة على الوجهين.','Bright A4 Printer Paper',NULL),
('Citrus Highlighters','أقلام تحديد سيتروس','أربعة أقلام تظليل بألوان هادئة وسن مشطوف في علبة عملية.','Citrus Highlighters',NULL),
('Slate Board Markers','أقلام سبورة سلايت','ثلاثة أقلام للسبورة البيضاء سهلة المسح بالأسود والأزرق والأحمر.','Slate Board Markers',NULL),
('Clear Metric Ruler','مسطرة شفافة مدرّجة','مسطرة بطول 30 سم مدرّجة بالملليمتر.','Clear Metric Ruler',NULL),
('Sand A4 Folder','ملف ساند A4','حافظة مستندات شبه شفافة بإغلاق كبس.','Sand A4 Folder',NULL),
('Indigo Ring Binder','ملف إنديغو بحلقتين','ملف A4 بعرض 35 مم مع جيب لبطاقة التعريف.','Indigo Ring Binder',NULL),
('Apricot Sticky Notes','ملاحظات لاصقة مشمشية','100 ورقة مربعة قابلة للإزالة بطول ضلع 76 مم.','Apricot Sticky Notes',NULL),
('Crescent Brass Bookmark','فاصل كتاب نحاسي هلال','مشبك رقيق من النحاس المصقول مفرّغ بشكل هلال.','Crescent Brass Bookmark',NULL),
('Oasis Watercolour Set','طقم ألوان مائية واحة','12 لونًا مائيًا مع صينية مزج وفرشاة للسفر.','Oasis Watercolour Set',NULL),
('Charcoal Drawing Kit','عدة الرسم بالفحم','ثلاث درجات من الفحم مع قلم دمج وممحاة عجينية.','Charcoal Drawing Kit',NULL),
('Coast Sketchbook','كراسة رسم كوست','كراسة حلزونية A4 تضم 40 ورقة سميكة للرسم.','Coast Sketchbook',NULL),
('Midnight Black Pen','قلم ميدنايت أسود','قلم حبر جاف أسود بسن فولاذي دقيق قابل لإعادة التعبئة.','Midnight Black Pen',NULL)
) AS t(name,ar,details,family,shade) WHERE t.name=p.name;
UPDATE product_sales s SET product_name_ar=p.name_ar FROM products p WHERE p.id=s.product_id AND p.name=s.product_name;
