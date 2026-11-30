import type { Connection } from "../src/integrations/sms.js";
import { route } from "../server/http.js";
import { deliverOutbox } from "../server/service.js";

/** POST /api/deliver { connection } – delivers waiting outbox events to the simulated ERP. */
export default route("POST", ({ req, db, sid }) => {
  const { connection } = req.body ?? {};
  const conn: Connection = connection === "flaky" || connection === "down" ? connection : "ok";
  return deliverOutbox(db, sid, conn);
});
