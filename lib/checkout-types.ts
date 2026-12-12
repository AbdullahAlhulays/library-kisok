export const paymentMethods = {
  visa_mastercard: "Visa / Mastercard",
  apple_pay: "Apple Pay",
  mada: "Mada",
  cash: "Cash",
} as const;
export type CheckoutType = "purchase" | "borrowing";
export type ClientDetails = { full_name: string; email: string; phone: string; address: string };
export type Receipt = {
  reference: string;
  type: CheckoutType;
  created_at: string;
  client: ClientDetails & { book_title?: string };
  product_name?: string;
  product_name_ar?: string;
  quantity?: number;
  unit_price?: string;
  total: string;
  payment_method?: keyof typeof paymentMethods;
  borrow_date?: string;
  due_date?: string;
  status: string;
};
export function money(amount: string) {
  return `${Number(amount).toFixed(2)} SAR`;
}
export function calendarDate(offset = 0) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Riyadh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(Date.now() + offset * 86400000));
}
