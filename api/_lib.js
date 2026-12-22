// Shared by the API: one database connection, and the lock.
import { MongoClient } from "mongodb";
import { createHash, timingSafeEqual } from "node:crypto";
let client;
export async function database() {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is not set");
  client ||= new MongoClient(process.env.MONGODB_URI, { maxPoolSize: 5, serverSelectionTimeoutMS: 8000 }).connect().catch((e) => { client = null; throw e; });
  return (await client).db(process.env.MONGODB_DB || "side_a");
}
const hash = (s) => createHash("sha256").update(s).digest();
export const json = (data, status = 200) => Response.json(data, { status, headers: { "cache-control": "no-store" } });
// Runs fn only with the right key. Errors go to the log, not to the caller.
export const locked = (fn) => async (request) => {
  const key = process.env.SIDE_A_KEY || "";
  if (key.length < 24) return json({ error: "SIDE_A_KEY is not set, or is shorter than 24 characters" }, 503);
  const given = /^Bearer (.+)$/.exec(request.headers.get("authorization") || "")?.[1] || "";
  if (!timingSafeEqual(hash(given), hash(key))) return json({ error: "wrong key" }, 401);
  try { return await fn(request, await database()); } catch (e) { console.error(e); return json({ error: "the database could not be reached" }, 500); }
};
