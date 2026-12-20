import { digest, random, passwordHash, matches } from "./security.js";
export type Query = (
  sql: string,
  params?: unknown[],
) => Promise<Record<string, any>[]>;
type Data = Record<string, any>;
function requireValue(ok: unknown, code = "INVALID"): asserts ok {
  if (!ok) throw new Error(code);
}
const emailValid = (v: string) =>
  typeof v === "string" &&
  v.length < 255 &&
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const text = (v: unknown, max = 100) =>
  typeof v === "string" && v.trim().length > 0 && v.length <= max;
async function issue(q: Query, id: number, purpose: string) {
  const token = random();
  await q(
    "insert into private.tokens values($1,$2,$3,now()+case when $3='session' then interval '12 hours' else interval '1 day' end)",
    [digest(token), id, purpose],
  );
  return token;
}
async function throttle(q: Query, key: string, max: number) {
  const [row] = await q(
    "insert into private.attempts values($1,1,now()+interval '15 minutes') on conflict(key) do update set hits=case when attempts.expires<now() then 1 else attempts.hits+1 end,expires=case when attempts.expires<now() then excluded.expires else attempts.expires end returning hits",
    [digest(key)],
  );
  return row.hits > max;
}
async function link(q: Query, id: number, email: string, base: string) {
  await q(
    "delete from private.tokens where employee_id=$1 and purpose='setup'",
    [id],
  );
  const token = await issue(q, id, "setup");
  const url = base + "/login#setup=" + token;
  if (process.env.RESEND_API_KEY && process.env.MAIL_FROM) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + process.env.RESEND_API_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: process.env.MAIL_FROM,
          to: [email],
          subject: "Доступ до Kadry",
          text: "Установіть пароль протягом 24 годин за посиланням " + url,
        }),
        signal: AbortSignal.timeout(6000),
      });
      if (res.ok) return { sent: true };
    } catch {}
  }
  return { url };
}
export async function perform(
  q: Query,
  d: Data,
  cookie: string,
  ip: string,
  base: string,
): Promise<Data> {
  const { action, id } = d;
  if (
    id !== undefined &&
    id !== null &&
    !(action === "directory" && d.table === "holidays")
  )
    requireValue(Number.isSafeInteger(id) && id > 0);
  if (action === "directory" && d.table === "holidays" && id)
    requireValue(typeof id === "string" && /^\d{4}-\d{2}-\d{2}$/.test(id));
  const email = typeof d.email === "string" ? d.email.trim().toLowerCase() : "";
  if (action === "login" || action === "reset") {
    requireValue(emailValid(email));
    if (
      (await throttle(q, action + ip, 50)) ||
      (await throttle(q, action + email, action === "login" ? 12 : 3))
    )
      return { error: "RATE" };
    const [user] = await q(
      "select u.* from private.users u join employees e on e.id=u.employee_id where e.active and u.email=$1",
      [email],
    );
    if (action === "reset") {
      if (!process.env.RESEND_API_KEY || !process.env.MAIL_FROM)
        return { error: "MAIL" };
      if (user) await link(q, user.employee_id, email, base);
      return {};
    }
    requireValue(text(d.password, 256));
    if (!(await matches(d.password, user?.password))) return { error: "LOGIN" };
    return { cookie: await issue(q, user.employee_id, "session") };
  }
  if (action === "setup") {
    requireValue(
      text(d.password, 256) && d.password.length >= 10 && text(d.token),
    );
    const [user] = await q(
      "delete from private.tokens where token=$1 and purpose='setup' and expires>now() returning employee_id",
      [digest(d.token)],
    );
    requireValue(user, "EXPIRED");
    await q("update private.users set password=$1 where employee_id=$2", [
      await passwordHash(d.password),
      user.employee_id,
    ]);
    await q("delete from private.tokens where employee_id=$1", [
      user.employee_id,
    ]);
    return {};
  }
  const [me] = await q(
    "select e.* from private.tokens s join employees e on e.id=s.employee_id where s.token=$1 and s.purpose='session' and s.expires>now() and e.active",
    [digest(cookie)],
  );
  requireValue(me, "AUTH");
  const hr = ["admin", "hr"].includes(me.role);
  if (action === "logout") {
    await q("delete from private.tokens where token=$1", [digest(cookie)]);
    return { cookie: "" };
  }
  if (action === "password") {
    requireValue(
      text(d.current, 256) && text(d.password, 256) && d.password.length >= 10,
    );
    const [user] = await q(
      "select password from private.users where employee_id=$1 for update",
      [me.id],
    );
    requireValue(await matches(d.current, user.password), "LOGIN");
    await q("update private.users set password=$1 where employee_id=$2", [
      await passwordHash(d.password),
      me.id,
    ]);
    await q("delete from private.tokens where employee_id=$1 and token<>$2", [
      me.id,
      digest(cookie),
    ]);
    return {};
  }
  await q("select set_config('kadry.actor',$1,true)", [String(me.id)]);
  if (["employee", "directory", "invite", "archive"].includes(action)) {
    requireValue(hr, "FORBIDDEN");
    await q("lock table employees in share row exclusive mode");
    const [current] = await q(
      "select role from employees where id=$1 and active",
      [me.id],
    );
    requireValue(current && current.role === me.role, "FORBIDDEN");
    let key = id;
    let response = {};
    if (action === "directory") {
      const table = d.table;
      requireValue(["holidays", "departments", "leave_types"].includes(table));
      const date = table === "holidays";
      const fields = date
        ? ["name", "date"]
        : table === "departments"
          ? ["name"]
          : ["name", "paid", "counts_against_balance", "annual_days"];
      const values = fields.map((f) => d[f]);
      const pk = date ? "date" : "id";
      requireValue(d.remove || text(d.name, 80));
      if (table === "leave_types" && id && !d.remove) {
        const [old] = await q(
          "select * from leave_types where id=$1 for update",
          [id],
        );
        if (
          old.counts_against_balance !== d.counts_against_balance ||
          old.annual_days !== d.annual_days
        ) {
          requireValue(
            !(
              await q(
                "select 1 from leave_requests where leave_type_id=$1 limit 1",
                [id],
              )
            ).length,
            "IN_USE",
          );
          await q("delete from leave_balances where leave_type_id=$1", [id]);
        }
      }
      if (d.remove) {
        if (table === "leave_types")
          await q("delete from leave_balances where leave_type_id=$1", [id]);
        await q("delete from " + table + " where " + pk + "=$1", [id]);
      } else if (id)
        await q(
          "update " +
            table +
            " set " +
            fields.map((x, i) => x + "=$" + (i + 1)).join(",") +
            " where " +
            pk +
            "=$" +
            (fields.length + 1),
          [...values, id],
        );
      else
        key = (
          await q(
            "insert into " +
              table +
              "(" +
              fields.join(",") +
              ") values(" +
              fields.map((_, i) => "$" + (i + 1)).join(",") +
              ") returning " +
              pk,
            values,
          )
        )[0][pk];
      await q(
        "insert into audit_log(entity,entity_id,action,actor_id) values($1,$2,$3,$4)",
        [
          table,
          date ? Number(String(key).replaceAll("-", "")) : key,
          d.remove ? "delete" : id ? "update" : "create",
          me.id,
        ],
      );
    } else {
      const [old] = id
        ? await q(
            "select e.*,u.email from employees e join private.users u on u.employee_id=e.id where e.id=$1 for update",
            [id],
          )
        : [];
      requireValue(!id || old);
      requireValue(
        me.role === "admin" || !old || old.role !== "admin",
        "FORBIDDEN",
      );
      if (action === "invite") {
        requireValue(old?.active && old.id !== me.id);
        requireValue(
          me.role === "admin" || old.role === "employee",
          "FORBIDDEN",
        );
        return link(q, id, old.email, base);
      }
      if (action === "archive") {
        requireValue(old && me.id !== id && typeof d.active === "boolean");
        if (!d.active)
          requireValue(
            !(
              await q(
                "select 1 from employees where manager_id=$1 and active union all select 1 from leave_requests where employee_id=$1 and status='pending'",
                [id],
              )
            ).length,
            "IN_USE",
          );
        await q("update employees set active=$1 where id=$2", [d.active, id]);
        await q("delete from private.tokens where employee_id=$1", [id]);
      } else {
        requireValue(
          text(d.full_name) && text(d.position) && emailValid(email),
        );
        requireValue(
          (me.role === "admin" && id !== me.id) ||
            d.role === (old?.role || "employee"),
          "FORBIDDEN",
        );
        if (d.manager_id) {
          requireValue(
            (
              await q(
                "select id from employees where id=$1 and active and role<>'employee'",
                [d.manager_id],
              )
            ).length,
          );
          if (id)
            requireValue(
              !(
                await q(
                  "with recursive chain as (select id,manager_id from employees where id=$1 union select e.id,e.manager_id from employees e join chain c on e.id=c.manager_id) select 1 from chain where id=$2",
                  [d.manager_id, id],
                )
              ).length,
              "CYCLE",
            );
        }
        const params = [
          d.full_name,
          d.position,
          d.department_id,
          d.manager_id || null,
          d.hired_on,
          d.role,
        ];
        if (old) {
          requireValue(email === old.email, "FORBIDDEN");
          if (old.role !== d.role) {
            await q("delete from private.tokens where employee_id=$1", [id]);
            if (
              !(
                await q(
                  "select 1 from private.users where employee_id=$1 and password is not null",
                  [id],
                )
              ).length
            )
              response = await link(q, id, email, base);
          }
          if (d.role === "employee")
            requireValue(
              !(
                await q(
                  "select id from employees where manager_id=$1 and active",
                  [id],
                )
              ).length,
              "IN_USE",
            );
          await q(
            "update employees set full_name=$1,position=$2,department_id=$3,manager_id=$4,hired_on=$5,role=$6 where id=$7",
            [...params, id],
          );
        } else {
          key = (
            await q(
              "insert into employees(full_name,position,department_id,manager_id,hired_on,role) values($1,$2,$3,$4,$5,$6) returning id",
              params,
            )
          )[0].id;
          await q(
            "insert into private.users(employee_id,email) values($1,$2)",
            [key, email],
          );
          response = await link(q, key, email, base);
        }
      }
      await q(
        "insert into audit_log(entity,entity_id,action,actor_id) values('employee',$1,$2,$3)",
        [
          key,
          action === "archive" ? "archive" : id ? "update" : "create",
          me.id,
        ],
      );
    }
    await q("select private.allocate(extract(year from today_ua())::int)");
    return response;
  }
  const emails =
    hr && action === "state"
      ? await q("select employee_id,email from private.users")
      : [];
  await q("set local role kadry_reader");
  switch (action) {
    case "state":
      return {
        me,
        today: (await q("select today_ua() as date"))[0].date,
        employees: (await q("select * from employees order by full_name")).map(
          (e) => ({
            ...e,
            email: emails.find((x) => x.employee_id === e.id)?.email,
          }),
        ),
        departments: await q("select * from departments order by name"),
        types: await q("select * from leave_types order by id"),
        holidays: await q("select * from holidays order by date"),
        balances: await q("select * from leave_balances"),
        requests: await q(
          "select id,employee_id,leave_type_id,starts_on,ends_on,working_days,status,comment,decision,decided_by,decided_at,created_at from leave_requests order by id desc",
        ),
        calendar: await q("select * from calendar_absences order by starts_on"),
        audit: await q(
          "select * from audit_log where entity='request' order by id",
        ),
        notifications: await q(
          "select * from notifications order by id desc limit 40",
        ),
      };
    case "check":
      return {
        overlap: (
          await q(
            "select id,starts_on,ends_on from leave_requests where employee_id=actor() and status in ('pending','approved') and starts_on<=$2 and ends_on>=$1 limit 1",
            [d.start, d.end],
          )
        )[0],
      };
    case "submit":
      await q("select submit_request($1,$2,$3,$4)", [
        d.type,
        d.start,
        d.end,
        d.comment || "",
      ]);
      break;
    case "cancel":
      await q("select cancel_request($1)", [id]);
      break;
    case "decide":
      requireValue(typeof d.approve === "boolean");
      await q("select decide_request($1,$2,$3)", [
        id,
        d.approve,
        d.comment || "",
      ]);
      break;
    case "read":
      await q("select mark_read()");
      break;
    case "report":
      requireValue(hr, "FORBIDDEN");
      return {
        rows: await q("select * from absence_report($1,$2)", [d.start, d.end]),
      };
    default:
      throw new Error("INVALID");
  }
  return {};
}
