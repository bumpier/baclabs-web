/**
 * Tells IndexNow (Bing, and through Bing's index ChatGPT search and
 * Copilot) which pages to fetch again. Run it AFTER a deploy that changed
 * pages people can find in search:
 *
 *   npm run indexnow                      every URL in the live sitemap
 *   npm run indexnow -- /calculator /faq  only these paths
 *   npm run indexnow -- --dry-run         print what would be sent
 *
 * It reads the sitemap from the live site, never from the working tree, so
 * it can only announce a URL that is really being served. The key is the
 * 32-character file in public/, which the live site serves at its root:
 * that file is how IndexNow checks the request came from the site's owner.
 *
 * Google does not use IndexNow. It finds changes through the sitemap's
 * lastmod dates and its own crawl.
 */
import { readdirSync } from "node:fs";
import path from "node:path";

const SITE = "https://baclab.co.uk";
const ENDPOINT = "https://api.indexnow.org/indexnow";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const paths = args.filter((a) => a.startsWith("/"));

async function main() {
  const keyFile = readdirSync(path.join(process.cwd(), "public")).find((f) => /^[0-9a-f]{32}\.txt$/.test(f));
  if (!keyFile) {
    console.error("No IndexNow key file (32 hex characters, .txt) in public/.");
    process.exit(1);
  }
  const key = keyFile.replace(/\.txt$/, "");

  let urlList: string[];
  if (paths.length > 0) {
    urlList = paths.map((p) => `${SITE}${p === "/" ? "" : p}`);
  } else {
    const res = await fetch(`${SITE}/sitemap.xml`);
    if (!res.ok) {
      console.error(`Could not read ${SITE}/sitemap.xml (${res.status}).`);
      process.exit(1);
    }
    urlList = [...(await res.text()).matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map((m) => m[1]);
  }
  // Only this host: IndexNow rejects a list that names another.
  urlList = urlList.filter((u) => u.startsWith(SITE));
  if (urlList.length === 0) {
    console.error("Nothing to submit.");
    process.exit(1);
  }

  console.log(`${urlList.length} URL(s):`);
  urlList.forEach((u) => console.log(`  ${u}`));
  if (dryRun) {
    console.log("\nDry run: nothing sent.");
    return;
  }

  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      host: new URL(SITE).host,
      key,
      keyLocation: `${SITE}/${keyFile}`,
      urlList,
    }),
  });
  // 200 and 202 both mean accepted; 202 is "key not yet verified".
  if (res.status === 200 || res.status === 202) {
    console.log(`\nAccepted by IndexNow (${res.status}).`);
    return;
  }
  console.error(`\nIndexNow answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
  process.exit(1);
}

main();
