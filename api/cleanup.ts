import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getDatabase } from "../server/db.js";
import { cleanupSessions } from "../server/service.js";

/** GET /api/cleanup – daily cron: removes demo sessions older than a week. Only Vercel Cron may call it. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store");
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: "unauthorized" });
  const db = getDatabase();
  if (!db) return res.status(503).json({ error: "no-database" });
  try {
    res.status(200).json({ deleted: await cleanupSessions(db) });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "server-error" });
  }
}
