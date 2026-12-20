import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { readFileSync, readdirSync } from "node:fs";
import { passwordHash } from "./security.js";
import { shift } from "../packages/rules/src/index.js";
import type { Transaction } from "./http.js";
export async function demo() {
  const db = new PGlite({
    extensions: { btree_gist },
    parsers: { 1082: (s) => s },
  });
  for (const name of readdirSync("db/migrations")
    .filter((x) => x.endsWith(".sql"))
    .sort())
    await db.exec(readFileSync("db/migrations/" + name, "utf8"));
  const transaction: Transaction = (run) =>
    db.transaction((t) =>
      run(async (sql, p) => (await t.query<Record<string, any>>(sql, p)).rows),
    );
  await transaction(async (q) => {
    await q(`insert into employees(full_name,position,department_id,hired_on,role,manager_id) values
 ('Олена Коваль','HR-директорка',2,'2021-01-01','admin',null),
 ('Андрій Мельник','Керівник дизайну',2,'2021-01-01','manager',1),
 ('Софія Петренко','Дизайнерка',2,'2022-01-01','employee',2),
 ('Максим Савчук','Дизайнер',2,'2022-01-01','employee',2),
 ('Ірина Бондар','HR-менеджерка',1,'2022-01-01','hr',1),
 ('Тарас Кравець','Розробник',3,'2022-01-01','employee',1)`);
    const hash = await passwordHash("kadry-demo");
    for (const [i, name] of [
      "admin",
      "manager",
      "employee",
      "max",
      "hr",
      "taras",
    ].entries())
      await q("insert into private.users values($1,$2,$3)", [
        i + 1,
        name + "@kadry.test",
        hash,
      ]);
    await q("select private.daily()");
    const today = String((await q("select today_ua() d"))[0].d);
    for (const [person, type, offset, duration, status] of [
      [1, 1, 8, 5, 1],
      [1, 2, 21, 3, 2],
      [1, 3, 31, 4, 3],
      [1, 1, 43, 5, 1],
      [1, 1, 60, 4, 0],
      [2, 1, 4, 7, 0],
      [3, 1, 5, 6, 1],
      [4, 2, 6, 4, 1],
      [5, 3, 5, 5, 0],
      [6, 1, 16, 5, 1],
      [3, 3, 24, 4, 0],
    ]) {
      await q("select set_config('kadry.actor',$1,true)", [String(person)]);
      const [r] = await q("select submit_request($1,$2,$3,'') id", [
        type,
        shift(today, offset),
        shift(today, offset + duration),
      ]);
      if (status === 3) await q("select cancel_request($1)", [r.id]);
      else if (status) {
        await q("select set_config('kadry.actor',$1,true)", [
          person === 1 ? "5" : "1",
        ]);
        await q("select decide_request($1,$2,$3)", [
          r.id,
          status === 1,
          status === 1 ? "" : "Уточніть, будь ласка, дати",
        ]);
      }
    }
  });
  return { db, transaction };
}
