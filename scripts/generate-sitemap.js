#!/usr/bin/env node
/**
 * Regenerates src/sitemap.xml from the site's page data.
 *
 * Run this after adding or renaming a page, then rebuild:
 *   node scripts/generate-sitemap.js
 *
 * The URLs here are the ones the Angular router actually resolves, which are
 * not the URLs WordPress stores. WordPress has project pages at "/arca/";
 * the router only matches ":parent/:slug", so the working address is
 * "/projects/arca". A sitemap built from the WordPress URLs would list pages
 * that redirect straight to the homepage.
 */

const fs = require("fs");
const path = require("path");
const https = require("https");

const ORIGIN = "https://krescentcarasso.com";
const PAGES_URL = `${ORIGIN}/wp-json/wp/v2/pages`;
const OUT = path.join(__dirname, "..", "src", "sitemap.xml");

// Single-segment routes declared in app-routing.module.ts. "explore" is left
// out on purpose: WidthGuardService bounces it to the homepage under 768px,
// and Google crawls mobile-first, so it would be a redirect to a crawler.
const STATIC_ROUTES = [
  { loc: "/", priority: "1.0" },
  { loc: "/about", priority: "0.8" },
  { loc: "/clients", priority: "0.6" },
  { loc: "/contact", priority: "0.6" },
  { loc: "/projects", priority: "0.8" },
  { loc: "/eat-drink", priority: "0.8" },
  { loc: "/spaces", priority: "0.8" },
];

// Pages that exist in WordPress but are not linked or routed as project pages.
const NOT_PROJECTS = new Set([
  "home", "home-old", "about", "clients", "contact",
  "explore", "travel", "eat-drink", "spaces",
]);

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      if (res.statusCode !== 200) {
        return reject(new Error(`${url} returned ${res.statusCode}`));
      }
      let body = "";
      res.on("data", (chunk) => (body += chunk));
      res.on("end", () => {
        try {
          resolve(JSON.parse(body));
        } catch (err) {
          reject(new Error(`${url} did not return JSON: ${err.message}`));
        }
      });
    }).on("error", reject);
  });
}

function isoDate(page) {
  const stamp = page.modified_gmt || page.modified || page.date_gmt || page.date;
  return stamp ? new Date(stamp).toISOString().slice(0, 10) : null;
}

function urlEntry({ loc, priority, lastmod }) {
  const parts = [`    <loc>${ORIGIN}${loc}</loc>`];
  if (lastmod) {
    parts.push(`    <lastmod>${lastmod}</lastmod>`);
  }
  parts.push(`    <priority>${priority}</priority>`);
  return `  <url>\n${parts.join("\n")}\n  </url>`;
}

async function main() {
  const pages = await fetchJson(PAGES_URL);
  const bySlug = {};
  pages.forEach((p) => (bySlug[p.slug] = p));

  const entries = STATIC_ROUTES.map((route) => {
    const slug = route.loc === "/" ? "home" : route.loc.replace(/^\//, "");
    const page = bySlug[slug];
    return urlEntry({ ...route, lastmod: page ? isoDate(page) : null });
  });

  const projects = pages
    .filter((p) => !NOT_PROJECTS.has(p.slug))
    .sort((a, b) => a.slug.localeCompare(b.slug));

  projects.forEach((p) => {
    entries.push(urlEntry({
      loc: `/projects/${p.slug}`,
      priority: "0.7",
      lastmod: isoDate(p),
    }));
  });

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    entries.join("\n"),
    "</urlset>",
    "",
  ].join("\n");

  fs.writeFileSync(OUT, xml);
  console.log(`wrote ${OUT}`);
  console.log(`  ${STATIC_ROUTES.length} static routes, ${projects.length} project pages`);
}

main().catch((err) => {
  console.error(`sitemap generation failed: ${err.message}`);
  process.exit(1);
});
