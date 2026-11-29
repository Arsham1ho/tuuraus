import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getDatabase, type Database } from "./db.js";
import { BadRequest } from "./service.js";

const SESSION = /^[a-zA-Z0-9-]{8,64}$/;

/** Shared request handling: method check, session id, database, JSON errors. */
export function route(method: "GET" | "POST", fn: (ctx: { req: VercelRequest; db: Database; sid: string }) => Promise<unknown>) {
  return async (req: VercelRequest, res: VercelResponse) => {
    res.setHeader("Cache-Control", "no-store");
    if (req.method !== method) return res.status(405).json({ error: "method-not-allowed" });
    const db = getDatabase();
    if (!db) return res.status(503).json({ error: "no-database" });
    const sid = String(req.headers["x-session-id"] ?? "");
    if (!SESSION.test(sid)) return res.status(400).json({ error: "bad-session" });
    try {
      return res.status(200).json(await fn({ req, db, sid }));
    } catch (e) {
      if (e instanceof BadRequest) return res.status(400).json({ error: e.message });
      console.error(e);
      return res.status(500).json({ error: "server-error" });
    }
  };
}
