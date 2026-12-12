import { HttpError, positiveId } from "./http";
import { paymentMethods } from "./checkout-types";

export function validateCheckout(body: Record<string, unknown>) {
  const allowed = ["type", "product_id","quantity","book_id", "full_name", "email", "phone", "address", "quoted_price", "payment_method", "borrow_date", "due_date", "request_id"];
  if (Object.keys(body).some(key => !allowed.includes(key))) throw new HttpError(400, "Unknown checkout field.");
  const text = (key: string, max: number) => {
    const value = body[key];
    const invalid = key === "address" ? /[\u0000-\u0009\u000b-\u001f\u007f]/ : /[\u0000-\u001f\u007f]/;
    if (typeof value !== "string" || !value.trim() || value.trim().length > max || invalid.test(value))
      throw new HttpError(400, `Invalid ${key.replaceAll("_", " ")}.`);
    return value.trim();
  };
  const type = body.type;
  if (type !== "purchase" && type !== "borrowing") throw new HttpError(400, "Invalid checkout type.");
  const name = text("full_name", 201).split(/\s+/);
  const first_name = name.shift()!;
  const last_name = name.join(" ");
  if (!last_name || first_name.length > 100 || last_name.length > 100) throw new HttpError(400, "Enter your first and last name.");
  const email = text("email", 254);
  const enteredPhone = text("phone", 16);
  const phone = /^05[0-9]{8}$/.test(enteredPhone) ? `+966${enteredPhone.slice(1)}` : enteredPhone;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, "Enter a valid email address.");
  if (!/^\+[1-9][0-9]{7,14}$/.test(phone)) throw new HttpError(400, "Enter a Saudi mobile number starting with 05, or an international number starting with +.");
  const request_id = text("request_id", 36);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(request_id)) throw new HttpError(400, "Invalid checkout key.");
  const retail = body.product_id !== undefined;
  if (retail && (type !== "purchase" || body.book_id !== undefined || typeof body.quantity !== "number" ||
      !Number.isInteger(body.quantity) || body.quantity < 1 || body.quantity > 99))
    throw new HttpError(400, "Choose one product and a quantity from 1 to 99.");
  if (!retail && body.quantity !== undefined) throw new HttpError(400, "Check out one book at a time.");
  const item = retail ? { product_id: positiveId(body.product_id), quantity:body.quantity } : {book_id:positiveId(body.book_id)};
  const data = { type, ...item, first_name, last_name, email, phone, address: text("address", 500) };
  if (type === "purchase") {
    const payment_method = text("payment_method", 20);
    if (!Object.hasOwn(paymentMethods, payment_method)) throw new HttpError(400, "Choose a simulated payment method.");
    const quoted_price = text("quoted_price", 12);
    if (!/^\d{1,8}\.\d{2}$/.test(quoted_price)) throw new HttpError(400, "Invalid quoted price.");
    if (body.borrow_date !== undefined || body.due_date !== undefined) throw new HttpError(400, "Purchases do not have borrowing dates.");
    return { request_id, data: { ...data, payment_method, quoted_price } };
  }
  if (body.payment_method !== undefined || body.quoted_price !== undefined) throw new HttpError(400, "Borrowing is free and does not require payment.");
  const date = (field: string) => {
    const value = text(field, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value)
      throw new HttpError(400, "Choose valid borrowing and return dates.");
    return value;
  };
  const borrow_date = date("borrow_date"), due_date = date("due_date");
  const days = (Date.parse(due_date) - Date.parse(borrow_date)) / 86400000;
  if (days < 1 || days > 3) throw new HttpError(400, "Borrowing must last one to three days.");
  return { request_id, data: { ...data, borrow_date, due_date } };
}
