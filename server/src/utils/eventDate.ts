export function parseEventDate(value: string): Date {
  const trimmedValue = value.trim();
  const dayMonthYear = /^(\d{1,2})[\s./-](\d{1,2})[\s./-](\d{4})$/.exec(trimmedValue)
    ?? /^(\d{2})(\d{2})(\d{4})$/.exec(trimmedValue);
  if (dayMonthYear) {
    const day = Number(dayMonthYear[1]);
    const month = Number(dayMonthYear[2]);
    const year = Number(dayMonthYear[3]);
    const parsedDate = new Date(Date.UTC(year, month - 1, day));
    if (parsedDate.getUTCFullYear() === year && parsedDate.getUTCMonth() === month - 1 && parsedDate.getUTCDate() === day) return parsedDate;
    throw new Error("Invalid event date");
  }
  const parsedDate = new Date(value);
  if (Number.isNaN(parsedDate.getTime())) throw new Error("Invalid event date");
  return parsedDate;
}

export function formatEventDate(value: string | Date): string {
  const input = typeof value === "string" ? value.trim() : "";
  if (/^\d{2}-\d{2}-\d{4}$/.test(input)) return input;
  const parsedDate = value instanceof Date ? value : parseEventDate(input);
  if (Number.isNaN(parsedDate.getTime())) throw new Error("Invalid event date");
  const day = String(parsedDate.getUTCDate()).padStart(2, "0");
  const month = String(parsedDate.getUTCMonth() + 1).padStart(2, "0");
  return `${day}-${month}-${parsedDate.getUTCFullYear()}`;
}
