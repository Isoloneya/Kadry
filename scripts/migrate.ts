import pg from "pg";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { passwordHash, random } from "../server/security.js";
const db = new pg.Client({
  connectionString:
    process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL,
});
await db.connect();
try {
  await db.query("begin");
  await db.query(
    "create table if not exists kadry_migrations(name text primary key,applied_at timestamptz default now())",
  );
  await db.query("lock table kadry_migrations");
  for (const name of readdirSync("db/migrations")
    .filter((x) => x.endsWith(".sql"))
    .sort()) {
    if (
      (await db.query("select 1 from kadry_migrations where name=$1", [name]))
        .rowCount
    )
      continue;
    await db.query(readFileSync("db/migrations/" + name, "utf8"));
    await db.query("insert into kadry_migrations(name) values($1)", [name]);
    console.log(name);
  }
  if (!(await db.query("select id from employees limit 1")).rowCount) {
    const password = random();
    const email = "admin@kadry.invalid";
    const { rows } = await db.query(
      "insert into employees(full_name,position,department_id,hired_on,role) values('Адміністратор Kadry','Адміністратор',1,today_ua(),'admin') returning id",
    );
    await db.query("insert into private.users values($1,$2,$3)", [
      rows[0].id,
      email,
      await passwordHash(password),
    ]);
    await db.query("select private.daily()");
    mkdirSync(".local", { recursive: true });
    writeFileSync(".local/admin.txt", email + "\n" + password + "\n", {
      flag: "wx",
      mode: 0o600,
    });
  }
  await db.query("commit");
  console.log("Базу підготовлено");
} catch (e) {
  await db.query("rollback");
  throw e;
} finally {
  await db.end();
}
