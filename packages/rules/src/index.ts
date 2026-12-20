export type Status = "pending" | "approved" | "rejected" | "cancelled";
export type Period = {
  starts_on: string;
  ends_on: string;
  status: Status;
  id: number;
};
export const iso = (date: Date) => date.toISOString().slice(0, 10);
export const shift = (day: string, n: number) =>
  iso(new Date(Date.parse(day) + 86400000 * n));
export const distance = (a: string, b: string) =>
  (Date.parse(b) - Date.parse(a)) / 86400000;
export function dateError(a: string, b: string, min: string) {
  if (!a || !b) return "Виберіть обидві дати";
  if (a < min) return "Найраніша дата початку — " + format(min);
  if (b < a) return "Завершення не може передувати початку";
  if (distance(a, b) >= 60)
    return "Тривалість не може перевищувати 60 календарних днів";
  return "";
}
export function workingDates(a: string, b: string, holidays: string[]) {
  if (dateError(a, b, a)) return [];
  const result: string[] = [];
  for (let d = a; d <= b; d = shift(d, 1)) {
    if (![0, 6].includes(new Date(d).getUTCDay()) && !holidays.includes(d))
      result.push(d);
  }
  return result;
}
export function shortage(days: string[], left: (year: number) => number) {
  for (const year of new Set(days.map((x) => Number(x.slice(0, 4))))) {
    const count = days.filter((x) => x.startsWith(String(year))).length;
    if (count > left(year))
      return (
        "Недостатньо днів за " +
        year +
        " рік. Доступно " +
        left(year) +
        ", потрібно " +
        count +
        "."
      );
  }
  return "";
}
export const conflict = (rows: Period[], a: string, b: string) =>
  rows.find(
    (r) =>
      ["pending", "approved"].includes(r.status) &&
      r.starts_on <= b &&
      r.ends_on >= a,
  );
export const format = (s: string) => s.split("-").reverse().join(".");
export function daysLabel(n: number) {
  if (n % 100 >= 11 && n % 100 <= 14) return "днів";
  return n % 10 === 1 ? "день" : [2, 3, 4].includes(n % 10) ? "дні" : "днів";
}
