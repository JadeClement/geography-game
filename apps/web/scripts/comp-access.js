/**
 * Grant, revoke, or list complimentary Learn+ (unlimited Learn, no Stripe).
 *
 *   npm run comp -- list
 *   npm run comp -- friend@example.com 2027-06-30   # until end of that day (UTC)
 *   npm run comp -- friend@example.com forever
 *   npm run comp -- friend@example.com revoke
 *
 * The person must already have a Worldly account. Takes effect on their next
 * Learn start — no sign-out needed.
 */
import { listCompAccessUsers, pool, setCompAccessByEmail } from "../lib/db.js";

const FOREVER = new Date("2099-12-31T23:59:59Z");

function parseUntil(arg) {
  if (arg === "forever") return FOREVER;
  if (arg === "revoke") return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(arg ?? "")) {
    throw new Error(`Expected YYYY-MM-DD, "forever", or "revoke" — got "${arg}"`);
  }
  const until = new Date(`${arg}T23:59:59Z`);
  if (Number.isNaN(until.getTime())) throw new Error(`Invalid date: ${arg}`);
  if (until <= new Date()) throw new Error(`${arg} is in the past — use "revoke" to remove access`);
  return until;
}

function describe(until) {
  if (!until) return "no comp access";
  const d = new Date(until);
  return d >= FOREVER ? "forever" : `until ${d.toISOString().slice(0, 10)}`;
}

async function main() {
  const [emailOrCmd, untilArg] = process.argv.slice(2);

  if (emailOrCmd === "list") {
    const rows = await listCompAccessUsers();
    if (rows.length === 0) console.log("No one has complimentary access.");
    const now = new Date();
    for (const r of rows) {
      const expired = new Date(r.compAccessUntil) <= now ? "  (expired)" : "";
      console.log(`${r.email}  —  ${describe(r.compAccessUntil)}${expired}`);
    }
    return;
  }

  if (!emailOrCmd || !untilArg) {
    console.error("Usage: npm run comp -- <email> <YYYY-MM-DD | forever | revoke>   |   npm run comp -- list");
    process.exitCode = 1;
    return;
  }

  const row = await setCompAccessByEmail(emailOrCmd, parseUntil(untilArg));
  if (!row) {
    console.error(`No user with email ${emailOrCmd} — they need to sign up first.`);
    process.exitCode = 1;
    return;
  }
  console.log(`${row.email}: ${describe(row.compAccessUntil)}`);
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
