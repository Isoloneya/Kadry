import { test } from "node:test";
import assert from "node:assert/strict";
import { demo } from "../server/local.js";
import { perform } from "../server/actions.js";
import { shift } from "../packages/rules/src/index.js";
test("PostgreSQL, ролі, заявки та запрошення", async (t) => {
  const { db, transaction } = await demo();
  t.after(() => db.close());
  const run = (cookie: string, action: string, params = {}) =>
    transaction((q) =>
      perform(
        q,
        { action, ...params },
        cookie,
        "localhost",
        "http://localhost:4200",
      ),
    );
  async function login(name: string) {
    return (
      await run("", "login", {
        email: name + "@kadry.test",
        password: "kadry-demo",
      })
    ).cookie;
  }
  const employee = await login("employee"),
    manager = await login("manager"),
    admin = await login("admin"),
    hr = await login("hr");
  const { today, requests, employees } = await run(employee, "state");
  assert.equal(employees.length, 1);
  assert.ok(requests.every((r: any) => r.employee_id === 3));
  const mgr = await run(manager, "state");
  assert.ok(mgr.requests.every((r: any) => [2, 3, 4].includes(r.employee_id)));
  await assert.rejects(
    run(employee, "report", { start: today, end: today }),
    /FORBIDDEN/,
  );
  await assert.rejects(run(employee, "directory", {}), /FORBIDDEN/);
  const start = Number(today.slice(0, 4)) + 1 + "-05-04",
    end = shift(start, 9);
  const form = { start, end, type: 1, comment: "Поїздка" };
  await run(employee, "submit", form);
  const info = await run(employee, "state");
  const id = info.requests[0].id;
  const used = async () =>
    (await run(employee, "state")).balances.find(
      (x: any) => x.year === +start.slice(0, 4) && x.leave_type_id === 1,
    ).days_used;
  const reserved = await used();
  await assert.rejects(run(employee, "submit", form), /OVERLAP/);
  await assert.rejects(
    run(employee, "decide", { id, approve: true }),
    /FORBIDDEN/,
  );
  await assert.rejects(run(manager, "cancel", { id }), /FORBIDDEN/);
  await run(manager, "decide", { id, approve: true });
  await assert.rejects(run(hr, "decide", { id, approve: false }), /STALE/);
  assert.equal(
    (await run(admin, "report", { start, end })).rows[0].days,
    info.requests[0].working_days,
  );
  assert.equal(await used(), reserved);
  await run(employee, "cancel", { id });
  assert.equal(await used(), reserved - info.requests[0].working_days);
  await run(employee, "submit", form);
  const next = (await run(employee, "state")).requests[0];
  await run(manager, "decide", {
    id: next.id,
    approve: false,
    comment: "Перенесіть",
  });
  assert.equal(await used(), reserved - info.requests[0].working_days);
  await assert.rejects(
    run(employee, "submit", { ...form, end: shift(start, 59) }),
    /BALANCE/,
  );
  await assert.rejects(
    run(employee, "submit", { ...form, end: shift(start, 60) }),
    /DATES/,
  );
  await assert.rejects(
    run(employee, "submit", { ...form, comment: "х".repeat(501) }),
    /DATES/,
  );
  const person = {
    email: "test@kadry.test",
    role: "admin",
    full_name: "Тест",
    position: "Розробник",
    department_id: 2,
    manager_id: 2,
    hired_on: today,
  };
  await assert.rejects(run(hr, "employee", person), /FORBIDDEN/);
  const { url } = await run(hr, "employee", { ...person, role: "employee" });
  const setup = { token: url.split("=")[1], password: "kadry-demo" };
  await run("", "setup", setup);
  await assert.rejects(run("", "setup", setup), /EXPIRED/);
  const user = await login("test");
  const account = (await run(user, "state")).me;
  await run(admin, "archive", { id: account.id, active: false });
  await assert.rejects(run(user, "state"), /AUTH/);
  await assert.rejects(
    transaction(async (q) => {
      await q("set local role kadry_reader");
      await q("delete from audit_log");
    }),
    /permission denied/,
  );
  await transaction(async (q) => {
    await q("select private.daily()");
    await q("select private.daily()");
  });
  await run(employee, "logout");
  await assert.rejects(run(employee, "state"), /AUTH/);
});
