// Generates the salt + hash for the Hisably admin access code.
// Usage: node scripts/hash-admin-code.mjs "your-admin-code"
// Paste the two printed values into Vercel env vars (server-only, no VITE_ prefix).
// The code itself is never stored anywhere.
import { pbkdf2Sync, randomBytes } from "node:crypto";

const code = process.argv[2];
if (!code) {
  console.error('Usage: node scripts/hash-admin-code.mjs "your-admin-code"');
  process.exit(1);
}

const salt = randomBytes(16);
const hash = pbkdf2Sync(code, salt, 600_000, 32, "sha256");
console.log(`ADMIN_ACCESS_CODE_SALT=${salt.toString("hex")}`);
console.log(`ADMIN_ACCESS_CODE_HASH=${hash.toString("hex")}`);
