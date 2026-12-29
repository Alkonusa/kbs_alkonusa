import { format } from "date-fns";
import { id } from "date-fns/locale/id";

export function formatTanggal(d: Date | string): string {
  return format(new Date(d), "d MMM yyyy", { locale: id });
}

export function toDateInputValue(d: Date | string): string {
  return format(new Date(d), "yyyy-MM-dd");
}
