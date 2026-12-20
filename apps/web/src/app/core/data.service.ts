import { Injectable, inject, signal } from "@angular/core";
import {
  HttpClient,
  HttpInterceptorFn,
  HttpErrorResponse,
} from "@angular/common/http";
import { Router } from "@angular/router";
import { catchError, firstValueFrom, throwError } from "rxjs";
import { Period, Status, format, daysLabel } from "@kadry/rules";
export const roles = {
  employee: "Працівник",
  manager: "Керівник",
  hr: "HR",
  admin: "Адміністратор",
};
export const statuses: Record<Status, string> = {
  pending: "На розгляді",
  approved: "Погоджено",
  rejected: "Відхилено",
  cancelled: "Скасовано",
};
export type Person = {
  id: number;
  full_name: string;
  position: string;
  role: keyof typeof roles;
  department_id: number;
  manager_id: number | null;
  email: string;
  hired_on: string;
  active: boolean;
};
export type Kind = {
  id: number;
  name: string;
  counts_against_balance: boolean;
  annual_days: number;
  paid: boolean;
};
export type Leave = Period & {
  employee_id: number;
  leave_type_id: number;
  working_days: number;
  comment: string;
  decision: string;
  created_at: string;
};
type State = {
  me: Person;
  today: string;
  employees: Person[];
  types: Kind[];
  departments: { id: number; name: string }[];
  holidays: { date: string; name: string }[];
  balances: {
    employee_id: number;
    leave_type_id: number;
    year: number;
    days_used: number;
    days_total: number;
  }[];
  requests: Leave[];
  calendar: {
    id: number;
    full_name: string;
    department_id: number;
    starts_on: string;
    ends_on: string;
  }[];
  audit: { entity_id: number; action: Status; created_at: string }[];
  notifications: { body: string; id: number; seen: boolean }[];
};
const errors: Record<string, string> = {
  AUTH: "Увійдіть знову, щоб продовжити",
  LOGIN: "Неправильна пошта або пароль",
  EXPIRED: "Посилання вже використано або термін дії минув",
  MAIL: "Надсилання листів не налаштовано. Зверніться до HR за посиланням.",
  FORBIDDEN: "Бракує прав для цієї дії",
  IN_USE: "Запис використовується. Перевірте пов’язані заявки та працівників.",
  CYCLE: "Керівники не можуть підпорядковуватися одне одному",
  DUPLICATE: "Такий запис уже існує",
  INVALID: "Перевірте введені дані",
  DATES: "Перевірте дати заявки",
  TYPE: "Виберіть тип відсутності",
  EMPTY: "У цьому періоді немає робочих днів",
  OVERLAP: "На ці дати вже є заявка",
  STALE: "Статус заявки змінився. Дані оновлено.",
  RATE: "Забагато спроб. Повторіть через 15 хвилин.",
  OFFLINE: "Немає мережі. Зміни не надіслано.",
};
export const apiInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  return next(
    req.clone({ withCredentials: true, setHeaders: { "X-Kadry": "1" } }),
  ).pipe(
    catchError((e: HttpErrorResponse) => {
      if (e.status === 401 && !location.pathname.startsWith("/login"))
        void router.navigate(["/login"], {
          queryParams: { returnUrl: location.pathname },
        });
      return throwError(() => e);
    }),
  );
};
@Injectable({ providedIn: "root" })
export class DataService {
  http = inject(HttpClient);
  state = signal<State | null>(null);
  get data() {
    return this.state()!;
  }
  get me() {
    return this.data.me;
  }
  get hr() {
    return ["hr", "admin"].includes(this.me.role);
  }
  get year() {
    return Number(this.data.today.slice(0, 4));
  }
  get mine() {
    return this.data.requests.filter((r) => r.employee_id === this.me.id);
  }
  get inbox() {
    return this.data.requests.filter(
      (r) => r.employee_id !== this.me.id && r.status === "pending",
    );
  }
  get unread() {
    return this.data.notifications.filter((n) => !n.seen).length;
  }
  person = (id: number) => this.data.employees.find((p) => p.id === id)!;
  type = (id: number) => this.data.types.find((t) => t.id === id)!;
  department = (id: number) =>
    this.data.departments.find((t) => t.id === id)?.name;
  balance(t: Kind, person = this.me.id, year = this.year) {
    const row = this.data.balances.find(
      (b) =>
        b.employee_id === person && b.leave_type_id === t.id && b.year === year,
    );
    const used = row?.days_used || 0,
      total = row?.days_total ?? t.annual_days;
    return { used, total, left: total - used };
  }
  initials = (p: Person) =>
    p.full_name
      .split(" ")
      .slice(0, 2)
      .map((x) => x[0])
      .join("");
  format = format;
  daysLabel = daysLabel;
  statuses = statuses;
  roles = roles;
  message = signal("");
  offline = signal(!navigator.onLine);
  busy = signal(false);
  timer?: ReturnType<typeof setTimeout>;
  constructor() {
    window.addEventListener("offline", () => this.offline.set(true));
    window.addEventListener("online", () => {
      this.offline.set(false);
      if (this.state()) void this.load();
    });
  }
  toast(s: string) {
    clearTimeout(this.timer);
    this.message.set(s);
    this.timer = setTimeout(() => this.message.set(""), 5200);
  }
  async call(action: string, params: object = {}) {
    if (this.offline()) throw { error: { error: "OFFLINE" } };
    return firstValueFrom(
      this.http.post<any>("/api/kadry", { ...params, action }),
    );
  }
  error(e: any) {
    const code = String(e?.error?.error);
    this.toast(
      code.startsWith("BALANCE:")
        ? "Бракує днів. Доступно " + code.split(":")[1]
        : errors[code] || "Не вдалося виконати запит. Спробуйте ще раз.",
    );
  }
  async load() {
    try {
      this.state.set(await this.call("state"));
      return true;
    } catch (e: any) {
      if (e.status === 401) this.state.set(null);
      else this.error(e);
      return false;
    }
  }
  async save(action: string, params: object = {}, success = "", reload = true) {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      const response = await this.call(action, params);
      if (reload) await this.load();
      if (success) this.toast(success);
      return response;
    } catch (e: any) {
      this.error(e);
      if (["STALE", "OVERLAP"].includes(e.error?.error)) await this.load();
    } finally {
      this.busy.set(false);
    }
  }
}
