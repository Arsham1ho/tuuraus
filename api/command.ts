import { route } from "../server/http.js";
import { parseAction, runCommand } from "../server/service.js";

/** POST /api/command { action } – applies one planning action; header Idempotency-Key makes retries safe. */
export default route("POST", ({ req, db, sid }) => {
  const key = req.headers["idempotency-key"];
  return runCommand(db, sid, parseAction(req.body?.action), typeof key === "string" ? key.slice(0, 80) : undefined);
});
