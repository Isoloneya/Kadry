import { randomBytes, createHash, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
const derive = promisify(scrypt);
export const random = () => randomBytes(32).toString("base64url");
export const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export async function passwordHash(value: string, salt = random()) {
  const hash = (await derive(value, salt, 64)) as Buffer;
  return salt + "." + hash.toString("hex");
}
export async function matches(value: string, stored: string | null) {
  const hash = await passwordHash(value, stored?.split(".")[0]);
  return !!stored && timingSafeEqual(Buffer.from(hash), Buffer.from(stored));
}
