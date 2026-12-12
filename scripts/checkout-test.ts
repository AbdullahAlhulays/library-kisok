import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium, type Page } from "playwright";
import jsQR from "jsqr";
import type { Pool } from "pg";

export async function testCheckout(base: string, owner: Pool, auth: Pool, reader: Pool, staffCookie: string) {
  await mkdir("reports", { recursive: true });
  const book = (await owner.query("INSERT INTO books(title,price) VALUES('The Checkout Handbook',64.50) RETURNING id")).rows[0].id;
  await owner.query("INSERT INTO book_copies(book_id,shelf_id,copy_code) SELECT $1,1,'CHECKOUT-'||n FROM generate_series(1,15) n",[book]);
  const date = (await owner.query("SELECT day::text AS today,(day+2)::text AS due,(day+4)::text AS invalid,(day+1)::text AS tomorrow FROM (SELECT (now() AT TIME ZONE 'Asia/Riyadh')::date AS day) dates")).rows[0];
  const session = await fetch(base+"/api/checkout/session", {method:"POST",headers:{Origin:base}});
  const cookie = session.headers.getSetCookie().map(value=>value.split(';')[0]).join('; ');
  assert.match(session.headers.get('set-cookie')!,/HttpOnly/i);
  assert.match(session.headers.get('set-cookie')!,/SameSite=strict/i);
  const payload = { type:'purchase',book_id:book,full_name:'Checkout Client',email:'checkout@example.invalid',phone:'+966500008801',address:'12 Library Street\nRiyadh',quoted_price:'64.50',payment_method:'mada',request_id:randomUUID() };
  const api = (body: object, token = cookie, origin = base) => fetch(base+'/api/checkout',{method:'POST',headers:{Origin:origin,Cookie:token,'Content-Type':'application/json'},body:JSON.stringify(body)});
  assert.equal((await api(payload,'')).status,401);
  assert.equal((await api(payload,cookie,'https://other.invalid')).status,403);
  for(const invalid of [{email:'invalid'},{phone:'0401234567'},{address:''},{full_name:'One'},{payment_method:'real_card'},{card_number:'1234'},{quoted_price:'0.01'}])
    assert.ok([400,409].includes((await api({...payload,...invalid,request_id:randomUUID()})).status));
  const [first,second] = await Promise.all([api(payload),api(payload)]);
  assert.equal(first.status,200); assert.equal(second.status,200);
  const sale = await first.json(); assert.deepEqual(await second.json(),sale);
  assert.equal((await owner.query('SELECT count(*)::int AS n FROM sales WHERE checkout_key=$1',[payload.request_id])).rows[0].n,1);
  assert.equal((await owner.query('SELECT c.status FROM sales s JOIN book_copies c ON c.id=s.book_copy_id WHERE s.reference=$1',[sale.reference])).rows[0].status,'sold');
  assert.equal((await api({...payload,payment_method:'cash'})).status,409);
  assert.equal((await api(payload,'checkout_session='+ 'a'.repeat(64))).status,409);
  for (const payment_method of ['apple_pay','cash']) assert.equal((await api({...payload,payment_method,request_id:randomUUID()})).status,200);
  assert.equal((await fetch(base+sale.receipt_url)).status,404);
  assert.equal((await fetch(base+sale.receipt_url+'/pdf')).status,404);
  assert.equal((await fetch(base+sale.receipt_url,{headers:{Cookie:'checkout_session='+'b'.repeat(64)}})).status,404);
  const privateHtml = await (await fetch(base+sale.receipt_url,{headers:{Cookie:cookie}})).text();
  assert.match(privateHtml,/Checkout Client/); assert.match(privateHtml,/64.50/);
  assert.doesNotMatch(privateHtml,/receipt_access_hash|request_hash/);
  const records = await fetch(base+'/api/admin/sales',{headers:{Cookie:staffCookie}});
  assert.equal(records.status,200); assert.doesNotMatch(await records.text(),/receipt_access_hash|checkout_key|request_hash/);
  await assert.rejects(reader.query("SELECT complete_checkout('{}',$1,$2,$3)",[randomUUID(),'a'.repeat(64),'b'.repeat(64)]),{code:'42501'});
  await assert.rejects(auth.query('SELECT * FROM sales'),{code:'42501'});
  // Submitting an existing phone cannot overwrite the stored client or prior invoice.
  const profile = (await owner.query('SELECT * FROM clients WHERE phone=$1',[payload.phone])).rows[0];
  const borrowing = { type:'borrowing',book_id:book,full_name:'Another Name',email:'another@example.invalid',phone:payload.phone,address:'Another address',borrow_date:date.today,due_date:date.due,request_id:randomUUID() };
  assert.equal((await api({...borrowing,due_date:date.invalid})).status,400);
  assert.equal((await api({...borrowing,borrow_date:'2026-02-30'})).status,400);
  assert.equal((await api({...borrowing,payment_method:'cash'})).status,400);
  const borrowResponse = await api(borrowing); assert.equal(borrowResponse.status,200);
  const borrowed = await borrowResponse.json();
  assert.deepEqual(await (await api(borrowing)).json(),borrowed);
  assert.equal((await owner.query('SELECT count(*)::int AS n FROM borrowings WHERE checkout_key=$1',[borrowing.request_id])).rows[0].n,1);
  assert.deepEqual((await owner.query('SELECT * FROM clients WHERE phone=$1',[payload.phone])).rows[0],profile);
  assert.equal((await owner.query('SELECT status FROM borrowings WHERE reference=$1',[borrowed.reference])).rows[0].status,'borrowed');
  const future = await api({...borrowing,borrow_date:date.tomorrow,request_id:randomUUID()});
  assert.equal(future.status,200);
  assert.equal((await owner.query('SELECT status FROM borrowings WHERE reference=$1',[(await future.json()).reference])).rows[0].status,'reserved');
  await owner.query('UPDATE books SET price=70 WHERE id=$1',[book]);
  assert.match(await (await fetch(base+sale.receipt_url,{headers:{Cookie:cookie}})).text(),/64.50/);

  for (const type of ['purchase','borrowing'] as const) {
    const lastBook = (await owner.query('INSERT INTO books(title,price) VALUES($1,64.50) RETURNING id',[`Last Copy ${type}`])).rows[0].id;
    await owner.query('INSERT INTO book_copies(book_id,shelf_id,copy_code) VALUES($1,1,$2)',[lastBook,`LAST-${type}`]);
    const catalog = async () => (await (await fetch(base+'/api/catalog')).json()).books as {id:number}[];
    assert.ok((await catalog()).some(book=>book.id===lastBook));
    const response = await api({...(type==='purchase'?payload:borrowing),book_id:lastBook,request_id:randomUUID()});
    assert.equal(response.status,200);
    const transaction = await response.json();
    assert.ok(!(await catalog()).some(book=>book.id===lastBook),'Last available copy disappears from shelves');
    const details = (await (await fetch(`${base}/api/books/${lastBook}`)).json()).book;
    assert.equal(details.available_count,0);
    assert.equal(details.next_return_date,type==='borrowing'?date.due:null);
    assert.doesNotMatch(JSON.stringify(details),/client_id|client_details|receipt_access|Checkout Client|Another Name/);
    if(type==='borrowing') {
      await owner.query("UPDATE borrowings SET status='returned',returned_date=$1 WHERE reference=$2",[date.today,transaction.reference]);
      assert.ok((await catalog()).some(book=>book.id===lastBook),'Returned copy reappears on shelves');
      assert.equal((await reader.query('SELECT next_return_date FROM public_catalog WHERE id=$1',[lastBook])).rows[0].next_return_date,null);
    }
  }

  const browser = await chromium.launch({channel:'chrome',headless:true});
  try {
    async function fillClient(page: Page, phone: string) {
      await page.getByLabel('Full name',{exact:true}).fill('Browser \u0627\u0644\u0639\u0645\u064a\u0644');
      await page.getByLabel('Email address',{exact:true}).fill('browser@example.invalid');
      await page.getByLabel('Phone number',{exact:true}).fill(phone);
      await page.getByLabel('Address',{exact:true}).fill('24 University Road, Riyadh');
    }
    for(const type of ['purchase','borrowing'] as const) {
      const context = await browser.newContext({viewport:{width:1280,height:1000}});
      const page = await context.newPage();
      // Only the model answer is mocked here. Cards use real public records;
      // checkout, permissions, stock changes and receipts use the real backend.
      await page.route('**/api/chat',async route=>{
        const body=route.request().postDataJSON();
        const books=(await reader.query('SELECT * FROM public_catalog WHERE id=$1 OR id IN (SELECT id FROM public_catalog WHERE available_count>0 AND id<>$1 ORDER BY id LIMIT 3) ORDER BY id DESC',[book])).rows;
        await route.fulfill({json:{answer:'Choose a book to view its details.',books:body.selectedBookId?books.filter(value=>value.id===body.selectedBookId):books}});
      });
      let confirmations = 0;
      page.on('request',request=>{if(request.url()===base+'/api/checkout' && request.method()==='POST') confirmations++;});
      await page.goto(base);
      await page.getByRole('button',{name:'Ask the library',exact:true}).click();
      await page.getByLabel('Your library question').fill('Find available books');
      await page.getByRole('button',{name:'Send',exact:true}).click();
      await page.locator('.book-card').nth(1).waitFor();
      for(const width of [1280,390]) {
        await page.setViewportSize({width,height:1000});
        const first=await page.locator('.book-card').nth(0).boundingBox(),second=await page.locator('.book-card').nth(1).boundingBox();
        assert.ok(first && second && Math.abs(first.y-second.y)<2 && first.x<second.x,'Two compact book cards share a row');
        assert.ok(first.height<260,'Chat cards stay compact');
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      }
      await page.setViewportSize({width:1280,height:1000});
      await page.screenshot({path:'reports/chat-compact-cards.png',fullPage:true});
      await page.locator('.book-card').filter({has:page.getByRole('heading',{name:'The Checkout Handbook',exact:true})}).getByRole('button',{name:'Select book',exact:true}).click();
      await page.getByRole('dialog',{name:'The Checkout Handbook',exact:true}).waitFor();
      await page.getByRole('link',{name:type==='purchase'?/^Buy ?/:/^Borrow$/}).click();
      await page.waitForURL(`**/checkout/${book}?type=${type}`);
      await fillClient(page,type==='purchase'?'0500008802':'0500008803');
      if(type==='purchase') {
        await page.getByRole('button',{name:'Continue to payment'}).click();
        for(const label of ['Visa / Mastercard','Apple Pay','Mada','Cash']) await page.getByText(label,{exact:true}).waitFor();
        assert.equal(await page.locator('input[type="text"]').count(),0);
        await page.getByLabel('Visa / Mastercard',{exact:true}).check();
        await page.screenshot({path:'reports/checkout-payment.png',fullPage:true});
      } else {
        await page.getByLabel('Borrowing date',{exact:true}).fill(date.today);
        await page.getByLabel('Return date',{exact:true}).fill(date.due);
        assert.equal(await page.locator('[name="payment_method"]').count(),0);
        await page.screenshot({path:'reports/checkout-borrowing.png',fullPage:true});
      }
      const started = Date.now();
      await page.getByRole('button',{name:type==='purchase'?'Confirm simulated purchase':'Confirm borrowing',exact:true}).click();
      await page.getByRole('status').waitFor();
      assert.equal(await page.getByRole('button',{name:/Confirm simulated purchase|Confirm borrowing/}).count(),0);
      await page.waitForURL('**/receipts/*',{timeout:30000});
      assert.ok(Date.now()-started>=2900,'Processing state must last three seconds');
      assert.equal(confirmations,1);
      assert.equal(page.url(),base+'/receipts/current');
      const reference = await page.locator('.receipt-reference').innerText();
      await page.getByRole('heading',{name:'Client information',exact:true}).waitFor();
      await page.getByText('Browser \u0627\u0644\u0639\u0645\u064a\u0644',{exact:false}).waitFor();
      assert.ok((await owner.query(`SELECT 1 FROM ${type==='purchase'?'sales':'borrowings'} WHERE reference=$1`,[reference])).rowCount);
      const image = page.getByAltText('QR code containing the transaction reference');
      const pixels = await image.evaluate(async (element: HTMLImageElement) => {
        await element.decode(); const canvas=document.createElement('canvas'); canvas.width=element.naturalWidth; canvas.height=element.naturalHeight;
        const context=canvas.getContext('2d')!;context.drawImage(element,0,0);
        return {data:Array.from(context.getImageData(0,0,canvas.width,canvas.height).data),width:canvas.width,height:canvas.height};
      });
      assert.equal(jsQR(Uint8ClampedArray.from(pixels.data),pixels.width,pixels.height)?.data,reference);
      await page.screenshot({path:`reports/checkout-${type}-receipt.png`,fullPage:true});
      const pdf = await context.request.get(`${page.url()}/pdf`,{timeout:60000});
      assert.equal(pdf.status(),200,await pdf.text());
      assert.equal(pdf.headers()['content-type'],'application/pdf');
      const buffer = await pdf.body(); assert.equal(buffer.subarray(0,4).toString(),'%PDF');
      await writeFile(`reports/checkout-${type}.pdf`,buffer);
      await page.emulateMedia({media:'print'});
      assert.equal(await page.locator('.receipt-controls').isVisible(),false);
      await page.emulateMedia({media:'screen'});
      await page.setViewportSize({width:390,height:844});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
      await page.screenshot({path:`reports/checkout-${type}-mobile.png`,fullPage:true});
      await page.getByRole('button',{name:'Return to Library',exact:true}).click();
      await page.waitForURL(base+'/');
      assert.equal((await context.request.get(`${base}/receipts/${reference}`)).status(),404);
      await context.close();
    }
  } finally { await browser.close(); }
  console.log('PASS checkout APIs and complete browser purchase/borrowing, three-second processing, idempotency, privacy, QR decoding, PDF, print and mobile receipts');
}
