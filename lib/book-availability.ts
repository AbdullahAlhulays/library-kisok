import { calendarDate } from "./checkout-types";

export function returnEstimate(date: string | null, ar = false) {
  if (!date) return null;
  const formatted = new Intl.DateTimeFormat(ar ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
  if (ar)
    return date < calendarDate()
      ? `تأخر الإرجاع منذ ${formatted}. اسأل الموظف عن الموعد المحدّث.`
      : `الإرجاع المتوقع ${formatted}. يتوقف التوفر على إعادة النسخة.`;
  return date < calendarDate()
    ? `Overdue since ${formatted}. Please ask staff for an updated return estimate.`
    : `Expected back ${formatted}. Availability depends on the book being returned.`;
}
