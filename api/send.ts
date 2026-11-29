import type { Connection } from "../src/integrations/sms.js";
import { route } from "../server/http.js";
import { BadRequest, sendMessage } from "../server/service.js";

/** POST /api/send { messageId, connection } – sends one customer message through the simulated provider. */
export default route("POST", ({ req, db, sid }) => {
  const { messageId, connection } = req.body ?? {};
  if (typeof messageId !== "string") throw new BadRequest("bad messageId");
  const conn: Connection = connection === "flaky" || connection === "down" ? connection : "ok";
  return sendMessage(db, sid, messageId, conn);
});
