import { calendarDate } from "./checkout-types";

export function returnEstimate(date: string | null) {
  if (!date) return null;
  const formatted = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
  return date < calendarDate()
    ? `Overdue since ${formatted}. Please ask staff for an updated return estimate.`
    : `Expected back ${formatted}. Availability depends on the book being returned.`;
}
