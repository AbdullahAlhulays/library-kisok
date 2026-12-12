import assert from "node:assert/strict";
import type { Pool } from "pg";

export async function testCirculation(owner: Pool, staff: Pool, reader: Pool, auth: Pool) {
  const client = (await staff.query("INSERT INTO clients(first_name,last_name,phone) VALUES('Test','Client','+966500009999') RETURNING id")).rows[0].id;
  const book = (await staff.query("INSERT INTO books(title,price) VALUES('Circulation test',72.50) RETURNING id")).rows[0].id;
  let sequence = 0;
  const copy = async () => (await staff.query("INSERT INTO book_copies(book_id,shelf_id,copy_code) VALUES($1,1,$2) RETURNING id", [book, `CIRCULATION-${++sequence}`])).rows[0].id;
  const reserve = (id: number, start = 1, end = 3, status = "reserved", pool = staff) => pool.query(
    "INSERT INTO borrowings(client_id,book_copy_id,borrow_date,due_date,status) VALUES($1,$2,CURRENT_DATE+$3::int,CURRENT_DATE+$4::int,$5) RETURNING id", [client, id, start, end, status]);
  const sell = (id: number, pool = staff) => pool.query("INSERT INTO sales(client_id,book_copy_id) VALUES($1,$2) RETURNING *", [client,id]);
  const state = async (id: number) => (await staff.query("SELECT status FROM book_copies WHERE id=$1",[id])).rows[0].status;
  const invalid = (promise: Promise<unknown>, codes = ["23514"]) => assert.rejects(promise, (error: unknown) => codes.includes((error as {code:string}).code));

  for (const pool of [reader, auth]) {
    for (const table of ["clients", "borrowings", "sales"]) {
      await invalid(pool.query(`SELECT * FROM ${table}`), ["42501"]);
      await invalid(pool.query(`DELETE FROM ${table}`), ["42501"]);
    }
  }
  await invalid(staff.query("INSERT INTO clients(first_name,last_name,phone) VALUES('Duplicate','Client','+966500009999')"), ["23505"]);
  await invalid(staff.query("INSERT INTO clients(first_name,last_name,phone) VALUES('Bad','Phone','0501234567')"));
  await invalid(staff.query("UPDATE books SET price=-1 WHERE id=$1",[book]));
  await invalid(staff.query("INSERT INTO book_copies(book_id,shelf_id,copy_code,status) VALUES($1,1,'FAKE-SOLD','sold')",[book]));
  const id = await copy();
  for (const [start,end] of [[0,4],[1,1],[2,1],[-1,2]]) await invalid(reserve(id,start,end));
  const reservation = (await reserve(id,1,4)).rows[0].id;
  assert.equal(await state(id),'reserved');
  await invalid(staff.query("UPDATE borrowings SET status='returned',returned_date=CURRENT_DATE WHERE id=$1",[reservation]));
  await invalid(reserve(id,2,3),["23P01"]);
  await reserve(id,4,6); // Adjacent reservations are allowed.
  await invalid(sell(id));
  await invalid(staff.query("UPDATE book_copies SET status='available' WHERE id=$1",[id]));
  await invalid(staff.query("UPDATE borrowings SET status='borrowed' WHERE id=$1",[reservation]));
  await invalid(staff.query("UPDATE borrowings SET due_date=due_date+1 WHERE id=$1",[reservation]),["42501"]);
  await invalid(owner.query("UPDATE borrowings SET due_date=due_date+1 WHERE id=$1",[reservation]));
  await invalid(owner.query("DELETE FROM borrowings WHERE id=$1",[reservation]));
  await staff.query("UPDATE borrowings SET status='cancelled' WHERE id=$1",[reservation]);
  await invalid(staff.query("UPDATE borrowings SET status='reserved' WHERE id=$1",[reservation]));

  const checkedOut = await copy();
  const borrowing = (await reserve(checkedOut,0,3,'borrowed')).rows[0].id;
  await reserve(checkedOut,4,6);
  assert.equal(await state(checkedOut),'borrowed');
  await invalid(sell(checkedOut));
  await invalid(staff.query("UPDATE borrowings SET status='returned',returned_date=CURRENT_DATE+1 WHERE id=$1",[borrowing]));
  await invalid(staff.query("UPDATE borrowings SET status='returned' WHERE id=$1",[borrowing]));
  await staff.query("UPDATE borrowings SET status='returned',returned_date=CURRENT_DATE WHERE id=$1",[borrowing]);
  assert.equal(await state(checkedOut),'reserved');
  await staff.query("UPDATE borrowings SET status='cancelled' WHERE book_copy_id=$1 AND status='reserved'",[checkedOut]);
  assert.equal(await state(checkedOut),'available');

  const sold = await copy();
  const sale = (await sell(sold)).rows[0];
  assert.equal(sale.sale_price,'72.50');
  assert.equal(await state(sold),'sold');
  await staff.query("UPDATE books SET price=85 WHERE id=$1",[book]);
  assert.equal((await staff.query("SELECT sale_price FROM sales WHERE id=$1",[sale.id])).rows[0].sale_price,'72.50');
  await invalid(sell(sold));
  await invalid(reserve(sold));
  await invalid(owner.query("UPDATE sales SET sale_price=1 WHERE id=$1",[sale.id]));
  await invalid(staff.query("UPDATE sales SET sale_price=1 WHERE id=$1",[sale.id]),["42501"]);
  await invalid(owner.query("DELETE FROM sales WHERE id=$1",[sale.id]));
  await invalid(staff.query("DELETE FROM clients WHERE id=$1",[client]),["23503","23001"]);
  await invalid(staff.query("UPDATE book_copies SET status='available' WHERE id=$1",[sold]));
  await invalid(staff.query("UPDATE book_copies SET book_id=2 WHERE id=$1",[sold]));
  for (const flag of ['is_sellable','is_borrowable']) {
    await staff.query(`UPDATE books SET ${flag}=false WHERE id=$1`,[book]);
    await invalid(flag==='is_sellable' ? sell(await copy()) : reserve(await copy()));
    await staff.query(`UPDATE books SET ${flag}=true WHERE id=$1`,[book]);
  }
  const unavailable = await copy();
  await staff.query("UPDATE book_copies SET status='unavailable' WHERE id=$1",[unavailable]);
  await invalid(sell(unavailable)); await invalid(reserve(unavailable));

  // A clock advance can leave an overdue checkout: it must still block a second checkout.
  // Construct this fixture with only the date guard disabled, as the database owner.
  const expired = await copy();
  const missed = (await reserve(expired)).rows[0].id;
  const overdue = await copy();
  const oldLoan = (await reserve(overdue,0,1,'borrowed')).rows[0].id;
  const fixture = await owner.connect();
  try {
    await fixture.query('BEGIN');
    await fixture.query('ALTER TABLE borrowings DISABLE TRIGGER borrowing_guard');
    await fixture.query("UPDATE borrowings SET borrow_date=CURRENT_DATE-4,due_date=CURRENT_DATE-1 WHERE id=$1",[oldLoan]);
    await fixture.query("UPDATE borrowings SET borrow_date=CURRENT_DATE-2,due_date=CURRENT_DATE WHERE id=$1",[missed]);
    await fixture.query('ALTER TABLE borrowings ENABLE TRIGGER borrowing_guard');
    await fixture.query('COMMIT');
  } finally { await fixture.query('ROLLBACK'); fixture.release(); }
  await auth.query("SELECT expire_reservations()");
  assert.equal((await staff.query("SELECT status FROM borrowings WHERE id=$1",[missed])).rows[0].status,"cancelled");
  assert.equal(await state(expired),"available");
  assert.equal(await state(overdue),"borrowed");
  console.log("PASS reservation expiration frees the copy and leaves overdue loans active");
  await invalid(reserve(overdue,0,2,'borrowed'));
  await invalid(sell(overdue));
  await staff.query("UPDATE borrowings SET status='returned',returned_date=CURRENT_DATE WHERE id=$1",[oldLoan]);
  assert.equal(await state(overdue),'available');

  async function waitForLock(pid: number) {
    for (let attempt=0;attempt<100;attempt++) {
      const blocked = await owner.query('SELECT cardinality(pg_blocking_pids($1))>0 AS waiting',[pid]);
      if(blocked.rows[0].waiting) return;
      await new Promise(resolve=>setTimeout(resolve,20));
    }
    assert.fail('Competing transaction did not wait on the copy lock');
  }
  // Hold a real row lock, start a competing connection, then release the winner.
  // This tests waiting transactions rather than relying on request timing.
  for (const scenario of ['reservation-reservation','sale-sale','reservation-sale','sale-reservation','checkout-checkout']) {
    const contested = await copy();
    const connection = await owner.connect();
    const competitor = await staff.connect();
    try {
      await connection.query('BEGIN');
      await connection.query('SELECT id FROM book_copies WHERE id=$1 FOR UPDATE',[contested]);
      const pid = (await competitor.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
      const loser = (scenario.endsWith('-sale') ? competitor.query('INSERT INTO sales(client_id,book_copy_id) VALUES($1,$2)',[client,contested]) : competitor.query("INSERT INTO borrowings(client_id,book_copy_id,borrow_date,due_date,status) VALUES($1,$2,CURRENT_DATE,CURRENT_DATE+3,$3)",[client,contested,scenario==='checkout-checkout'?'borrowed':'reserved']))
        .then(() => null, error => error as {code:string});
      await waitForLock(pid);
      if (scenario.startsWith('sale-'))
        await connection.query('INSERT INTO sales(client_id,book_copy_id) VALUES($1,$2)',[client,contested]);
      else await connection.query("INSERT INTO borrowings(client_id,book_copy_id,borrow_date,due_date,status) VALUES($1,$2,CURRENT_DATE,CURRENT_DATE+3,$3)",[client,contested,scenario==='checkout-checkout'?'borrowed':'reserved']);
      await connection.query('COMMIT');
      const error = await loser;
      assert.ok(error && ['23514','23P01','23505'].includes(error.code),scenario);
    } finally { await connection.query('ROLLBACK'); connection.release(); competitor.release(); }
  }
  // A return and sale serialize on the same copy, too.
  const returning = await copy();
  const active = (await reserve(returning,0,3,'borrowed')).rows[0].id;
  const connection = await owner.connect();
  try {
    await connection.query('BEGIN');
    await connection.query("UPDATE borrowings SET status='returned',returned_date=CURRENT_DATE WHERE id=$1",[active]);
    const purchase = sell(returning);
    await connection.query('COMMIT');
    await purchase;
    assert.equal(await state(returning),'sold');
  } finally { await connection.query('ROLLBACK'); connection.release(); }
  console.log('PASS circulation dates, eligibility, reservations, returns, immutable sales, privacy and six concurrent scenarios');
}
