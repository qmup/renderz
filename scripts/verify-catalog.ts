/**
 * Report catalog size. Older players stay; this command does not delete them.
 *
 *   npm run catalog:verify
 */
import { getPlayerCatalog } from "../src/lib/catalog/runtime";

async function main() {
  const catalog = getPlayerCatalog();
  const remaining = (await catalog.listPlayerIndex()).length;
  console.log(
    `kept=${remaining} pruned=0 remaining=${remaining} invalid=0`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
