import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { demo } from "../server/local.js";
import { handle } from "../server/http.js";
const { transaction } = await demo();
const api = createServer((req, res) =>
  handle(req, res, transaction, true),
).listen(4281, "127.0.0.1");
const ng = spawn(
  process.execPath,
  ["node_modules/@angular/cli/bin/ng.js", "serve"],
  { stdio: "inherit" },
);
ng.on("exit", (code) => {
  api.close();
  process.exit(code ?? 1);
});
