import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getDatabase } from "../server/db.js";
import { answerLink, BadRequest, Conflict, getLink } from "../server/service.js";

/**
 * POST /api/link { token } – the customer's view of one visit.
 * POST /api/link { token, answer } – the customer's answer: "accept", "decline", "homeSick"
 * or { rating, missed, comment } for the quality survey. ({ accepted: boolean } still works.)
 * The token is the only key: no session, and the answer reveals nothing about other customers.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "method-not-allowed" });
  const db = getDatabase();
  if (!db) return res.status(503).json({ error: "no-database" });
  const { token, accepted } = req.body ?? {};
  const answer = req.body?.answer ?? (typeof accepted === "boolean" ? (accepted ? "accept" : "decline") : undefined);
  try {
    const view = answer === undefined ? await getLink(db, token) : await answerLink(db, token, answer);
    return view ? res.status(200).json(view) : res.status(404).json({ error: "not-found" });
  } catch (e) {
    if (e instanceof Conflict) return res.status(409).json({ error: "already-answered", state: e.message });
    if (e instanceof BadRequest) return res.status(400).json({ error: e.message });
    console.error(e);
    return res.status(500).json({ error: "server-error" });
  }
}
