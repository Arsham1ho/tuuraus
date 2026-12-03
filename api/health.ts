import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getDatabase } from "../server/db.js";

/** GET /api/health – is the API up and is a database configured. */
export default async function handler(_req: VercelRequest, res: VercelResponse) {
  const db = getDatabase();
  let database = false;
  if (db) { try { await db.query("select 1"); database = true; } catch { database = false; } }
  res.setHeader("Cache-Control", "no-store");
  res.status(200).json({ ok: true, database, ai: Boolean(process.env.GEMINI_API_KEY) });
}
