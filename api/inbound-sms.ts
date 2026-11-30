import { route } from "../server/http.js";
import { receiveSms } from "../server/service.js";

/**
 * POST /api/inbound-sms { from, text } – webhook for a text message sent to the office number.
 * A real SMS provider would call this; in the demo the planner's screen simulates the phone.
 */
export default route("POST", ({ req, db, sid }) => {
  const { from, text } = req.body ?? {};
  const key = req.headers["idempotency-key"];
  return receiveSms(db, sid, from, text, typeof key === "string" ? key.slice(0, 80) : undefined);
});
