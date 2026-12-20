import { inject } from "@angular/core";
import { CanActivateFn, Router, Routes } from "@angular/router";
import { DataService } from "./data.service";
const guard: CanActivateFn = async (route, state) => {
  const s = inject(DataService),
    router = inject(Router);
  if (!s.state() && !(await s.load()))
    return router.createUrlTree(["/login"], {
      queryParams: { returnUrl: state.url },
    });
  if (
    (route.data["hr"] && !s.hr) ||
    (route.data["approve"] && s.me.role === "employee")
  )
    return router.parseUrl("/requests");
  return true;
};
export const routes: Routes = [
  {
    path: "login",
    loadComponent: () =>
      import("../features/login/login.component").then((m) => m.Login),
  },
  {
    path: "requests/new",
    canActivate: [guard],
    loadComponent: () =>
      import("../features/requests/new.component").then((m) => m.NewRequest),
  },
  {
    path: "requests",
    canActivate: [guard],
    loadComponent: () =>
      import("../features/requests/requests.component").then((m) => m.Requests),
  },
  {
    path: "approvals",
    data: { approve: true },
    canActivate: [guard],
    loadComponent: () =>
      import("../features/approvals/approvals.component").then(
        (m) => m.Approvals,
      ),
  },
  {
    path: "calendar",
    canActivate: [guard],
    loadComponent: () =>
      import("../features/calendar/calendar.component").then((m) => m.Calendar),
  },
  ...["employees", "employees/:id"].map((path) => ({
    path,
    data: { hr: true },
    canActivate: [guard],
    loadComponent: () =>
      import("../features/employees/employees.component").then(
        (m) => m.Employees,
      ),
  })),
  {
    path: "reports",
    data: { hr: true },
    canActivate: [guard],
    loadComponent: () =>
      import("../features/reports/reports.component").then((m) => m.Reports),
  },
  {
    path: "admin/holidays",
    data: { hr: true },
    canActivate: [guard],
    loadComponent: () =>
      import("../features/admin/admin.component").then((m) => m.Admin),
  },
  { path: "**", redirectTo: "requests" },
];
