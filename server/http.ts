import { IncomingMessage, ServerResponse } from "node:http";
import { perform, type Query } from "./actions.js";
export type Transaction = <T>(run: (query: Query) => Promise<T>) => Promise<T>;
export async function handle(
  req: IncomingMessage & { body?: any },
  res: ServerResponse,
  transaction: Transaction,
  local = false,
) {
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  const respond = (status: number, value: unknown) => {
    res.statusCode = status;
    res.end(JSON.stringify(value));
  };
  try {
    if (
      req.method === "GET" &&
      process.env.CRON_SECRET &&
      req.headers.authorization === "Bearer " + process.env.CRON_SECRET
    ) {
      await transaction((q) => q("select private.daily()"));
      return respond(200, {});
    }
    if (
      req.method !== "POST" ||
      req.headers["x-kadry"] !== "1" ||
      !req.headers["content-type"]?.startsWith("application/json")
    )
      return respond(403, { error: "FORBIDDEN" });
    let data = req.body;
    if (!data) {
      let raw = "";
      for await (const part of req) {
        raw += part;
        if (raw.length > 16000) throw Error("INVALID");
      }
      data = JSON.parse(raw);
    }
    if (JSON.stringify(data).length > 16000) throw Error("INVALID");
    const cookie =
      req.headers.cookie?.match(/(?:^|;\s*)kadry=([^;]+)/)?.[1] || "";
    const ip = String(
      req.headers["x-vercel-forwarded-for"] ||
        req.headers["x-real-ip"] ||
        req.socket.remoteAddress,
    );
    const base = local
      ? "http://localhost:4200"
      : process.env.APP_URL ||
        "https://" + process.env.VERCEL_PROJECT_PRODUCTION_URL;
    const result = await transaction((q) => perform(q, data, cookie, ip, base));
    if ("cookie" in result) {
      res.setHeader(
        "Set-Cookie",
        "kadry=" +
          result.cookie +
          "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" +
          (result.cookie ? 43200 : 0) +
          (local ? "" : "; Secure"),
      );
      delete result.cookie;
    }
    respond(result.error ? 400 : 200, result);
  } catch (e: any) {
    const code =
      (
        {
          23503: "IN_USE",
          23505: "DUPLICATE",
          "23P01": "OVERLAP",
          "23514": "INVALID",
          "22007": "DATES",
          "22008": "DATES",
        } as Record<string, string>
      )[e.code] || e.message;
    const known =
      /^(AUTH|LOGIN|RATE|EXPIRED|INVALID|IN_USE|CYCLE|OVERLAP|DATES|EMPTY|TYPE|STALE|FORBIDDEN|DUPLICATE|BALANCE:\d+)$/.test(
        code,
      );
    if (!known) console.error("Kadry API", e.code || e.name);
    respond(
      code === "AUTH" ? 401 : code === "FORBIDDEN" ? 403 : known ? 400 : 500,
      { error: known ? code : "SERVER" },
    );
  }
}
