import { isPostgresConfigured } from "../src/db/database-config";
import {
  readRedeemCodesSnapshot,
  syncRedeemCodesFromFcmhub,
} from "../src/lib/codes/sync";

async function main() {
  if (!isPostgresConfigured()) {
    throw new Error("DATABASE_URL is not configured. Check .env.local.");
  }
  const result = await syncRedeemCodesFromFcmhub({
    force: true,
    ignoreCooldown: true,
  });
  console.log("FCMHub VN codes sync:", result);
  if (result.error) {
    process.exitCode = 1;
    return;
  }
  const snapshot = await readRedeemCodesSnapshot();
  console.log(
    `Stored codes: active=${snapshot.active.length}, expired=${snapshot.expired.length}`,
  );
  for (const item of [...snapshot.active, ...snapshot.expired]) {
    console.log(`  [${item.status}] ${item.code} — ${item.reward}`);
  }
}

main()
  .then(() => process.exit(process.exitCode ?? 0))
  .catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
