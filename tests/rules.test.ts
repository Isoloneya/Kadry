import { test } from "node:test";
import assert from "node:assert/strict";
import {
  workingDates,
  shortage,
  conflict,
  dateError,
  shift,
} from "../packages/rules/src/index.js";
test("Вихідні, свята і розподіл за роками", () => {
  const days = workingDates("2026-12-31", "2027-01-05", ["2027-01-01"]);
  assert.deepEqual(days, ["2026-12-31", "2027-01-04", "2027-01-05"]);
  assert.equal(
    shortage(days, () => 2),
    "",
  );
  assert.match(
    shortage(days, () => 1),
    /2027/,
  );
});
test("Тривалість включає обидві дати", () => {
  const a = "2027-02-01";
  assert.equal(dateError(a, shift(a, 59), a), "");
  assert.match(dateError(a, shift(a, 60), a), /60/);
  assert.ok(dateError(a, a, shift(a, 1)));
  assert.ok(dateError(a, shift(a, -1), a));
});
test("Перетин на межі та скасування", () => {
  const item = { id: 1, starts_on: "2026-10-01", ends_on: "2026-10-03" };
  assert.equal(
    conflict([{ ...item, status: "pending" }], item.ends_on, "2026-10-04")?.id,
    1,
  );
  assert.equal(
    conflict([{ ...item, status: "cancelled" }], item.starts_on, item.ends_on),
    undefined,
  );
});
