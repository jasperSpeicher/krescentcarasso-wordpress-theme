#!/usr/bin/env node
/**
 * Compares a local build in dist/ against the bundles currently live in
 * production. Run on a clean checkout of master, this proves the containerised
 * toolchain reproduces the deployed build. Run on a feature branch afterwards,
 * every remaining difference is attributable to that branch.
 *
 *   node scripts/compare-to-production.js
 *
 * There is no test suite here, so this is the regression check.
 */

const fs = require("fs");
const path = require("path");
const https = require("https");

const ORIGIN = "https://www.krescentcarasso.com";
const DIST = path.join(__dirname, "..", "dist");
const BASELINE = path.join(__dirname, "..", ".baseline");
const KINDS = ["main", "vendor", "styles", "inline", "scripts"];

function get(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      if (res.statusCode !== 200) {
        return reject(new Error(`${url} -> ${res.statusCode}`));
      }
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    }).on("error", reject);
  });
}

/** The deployed index.html names the bundles that are actually live. */
async function liveBundleNames() {
  const html = await get(`${ORIGIN}/`);
  const names = html.match(/[a-z]+\.[a-f0-9]{20}\.bundle\.(?:js|css)/g) || [];
  return Array.from(new Set(names));
}

function localBundles() {
  if (!fs.existsSync(DIST)) {
    throw new Error("dist/ not found - run scripts/build-in-docker.sh first");
  }
  return fs.readdirSync(DIST).filter((f) => /\.bundle\.(js|css)$/.test(f));
}

function kindOf(filename) {
  return filename.split(".")[0];
}

/**
 * Content hashes appear both in filenames and inside the webpack runtime, and
 * differ on every build. Normalising them lets us compare what the code
 * actually is rather than what it was named.
 */
function normalise(source) {
  return source
    .replace(/[a-f0-9]{20}/g, "<hash>")
    .replace(/\s+/g, " ")
    .trim();
}

function firstDifference(a, b) {
  const limit = Math.min(a.length, b.length);
  let i = 0;
  while (i < limit && a[i] === b[i]) {
    i++;
  }
  if (i === limit && a.length === b.length) {
    return null;
  }
  const from = Math.max(0, i - 60);
  return {
    offset: i,
    local: a.slice(from, i + 120),
    live: b.slice(from, i + 120),
  };
}

async function main() {
  if (!fs.existsSync(BASELINE)) {
    fs.mkdirSync(BASELINE);
  }

  const live = await liveBundleNames();
  const local = localBundles();
  let mismatches = 0;

  for (const kind of KINDS) {
    const liveName = live.find((n) => kindOf(n) === kind);
    const localName = local.find((n) => kindOf(n) === kind);

    if (!liveName || !localName) {
      console.log(`${kind.padEnd(8)} SKIP   (live: ${!!liveName}, local: ${!!localName})`);
      continue;
    }

    const cached = path.join(BASELINE, liveName);
    if (!fs.existsSync(cached)) {
      fs.writeFileSync(cached, await get(`${ORIGIN}/${liveName}`));
    }

    const liveSource = normalise(fs.readFileSync(cached, "utf8"));
    const localSource = normalise(fs.readFileSync(path.join(DIST, localName), "utf8"));
    const delta = localSource.length - liveSource.length;

    if (liveSource === localSource) {
      console.log(`${kind.padEnd(8)} MATCH  ${localName}`);
      continue;
    }

    mismatches++;
    const diff = firstDifference(localSource, liveSource);
    console.log(`${kind.padEnd(8)} DIFFER ${localName}  (${delta > 0 ? "+" : ""}${delta} chars)`);
    if (diff) {
      console.log(`         first difference at offset ${diff.offset}`);
      console.log(`         local: ...${diff.local}`);
      console.log(`         live : ...${diff.live}`);
    }
  }

  console.log(`\n${mismatches === 0 ? "identical to production" : `${mismatches} bundle(s) differ`}`);
  process.exit(mismatches === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(2);
});
