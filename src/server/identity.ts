import { clientKey } from "./guard";

/** Who usage is attributed to. IP-based until accounts exist; swap for the signed-in user id then. */
export function identityFor(req: Request): string {
  return `ip:${clientKey(req)}`;
}
