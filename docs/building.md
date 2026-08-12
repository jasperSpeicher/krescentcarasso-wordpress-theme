# Building this theme

The build runs in a container pinned to Node 8. Don't try to build it natively
on a modern machine.

```bash
npm run build:docker    # production build into dist/
npm run verify:prod     # compare dist/ against what is live
```

## Why a container

Angular 4.4.7 with `@angular/cli` 1.4.9 needs Node 8, and three things make that
hard to reproduce on a current Mac:

| Blocker | Detail |
|---|---|
| Node 8 | No `darwin-arm64` build exists — Node gained Apple Silicon support in v16 |
| `node-sass` 4.14.1 | No arm64 prebuilds; bindings stop at Node 14. Pulled in by the CLI, never actually used (this project has no Sass) |
| `webpack` 3.11.0 | Broken on Node 17+ by the OpenSSL 3 hash change; needs `--openssl-legacy-provider` |

Migrating to a Node that works natively means landing on Node 16 (EOL 2023),
because the real constraint is Angular 4, which can't move without a rewrite.
Running the original toolchain unchanged avoids that entirely, and guarantees
the build output doesn't shift underneath us.

`node_modules` lives in a named Docker volume, not the bind mount, so Linux
binaries never appear in the host working tree.

## Verifying a build

There is no test suite, so `npm run verify:prod` is the regression check. It
compares `dist/` against the bundles currently served in production, with
content hashes normalised.

Use it in two steps:

1. **On a clean `master`** — expect `identical to production`. That confirms the
   container reproduces whatever built the live deploy, so the toolchain itself
   isn't introducing changes.
2. **On a feature branch** — every reported difference should be explainable by
   that branch's commits. Anything else is a red flag.

Baseline bundles are cached in `.baseline/` (gitignored). Delete that directory
to re-fetch.

## Deploying

`npm run deploy:prod` is `scp -r ./dist`, which copies without deleting — the
server has accumulated ~170 stale bundles since 2020. Prefer:

```bash
rsync -a --delete ./dist/ root@jasperspeicher.codes:/var/www/krescentcarasso/wp-content/themes/krescentcarasso-wordpress-theme/dist/
```

Check first that `dist/assets/` is reproduced by the build; the copy on the
server dates from 2020 and may predate the current asset config.
