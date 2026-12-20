import pg from "pg";
import { handle, type Transaction } from "../server/http.js";
import type { IncomingMessage, ServerResponse } from "node:http";
pg.types.setTypeParser(1082, (value) => value);
const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 4,
  connectionTimeoutMillis: 10000,
});
const transaction: Transaction = async (run) => {
  const client = await pool.connect();
  try {
    await client.query("begin");
    const result = await run(
      async (sql, params) => (await client.query(sql, params)).rows,
    );
    await client.query("commit");
    return result;
  } catch (e) {
    await client.query("rollback");
    throw e;
  } finally {
    client.release();
  }
};
export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
) {
  return handle(req, res, transaction);
}
