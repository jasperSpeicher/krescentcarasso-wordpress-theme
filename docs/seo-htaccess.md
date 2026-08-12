# Server changes needed for the SEO work

The build now emits `robots.txt` and `sitemap.xml` into `dist/`, but the site's
`.htaccess` will not serve them yet. Two changes are needed on the server, and
one of them has an ordering hazard.

## 1. Serve robots.txt and sitemap.xml (required)

The catch-all rule rewrites every path that is not `/wp-*` or `/static/*` to the
SPA shell, so `/robots.txt` currently returns HTML. Add these **above** the
`# site` block, so they win before the catch-all runs:

```apache
RewriteRule ^robots\.txt$  /wp-content/themes/krescentcarasso-wordpress-theme/dist/robots.txt  [L]
RewriteRule ^sitemap\.xml$ /wp-content/themes/krescentcarasso-wordpress-theme/dist/sitemap.xml [L]
```

Targeted rules are used here deliberately. The other way to fix this is to
uncomment the `!-f` / `!-d` guards on the catch-all rule so that real files win
generally — **do not do that yet**. Those guards are currently the only thing
preventing `/ss.php` (a webshell left at the docroot by an earlier compromise)
from being executable over HTTP. Delete that file first; then the general fix
becomes safe, and is preferable to these two rules.

## 2. Stop serving source maps (recommended)

This rule allows `.map` through to `dist/`:

```apache
RewriteCond %{REQUEST_URI} \.(css|js|map|png)$
```

`vendor.bundle.js.map` is 5.2 MB of unminified source, publicly readable.
Dropping `map` from the list closes it:

```apache
RewriteCond %{REQUEST_URI} \.(css|js|png)$
```

## Verifying

After deploying and editing `.htaccess`:

```bash
curl -sI https://krescentcarasso.com/robots.txt   # expect Content-Type: text/plain
curl -s  https://krescentcarasso.com/sitemap.xml | head -3
curl -sI https://krescentcarasso.com/vendor.bundle.js.map  # expect 404
```

## Not addressed here

`dist/` accumulates every build ever deployed (~170 stale bundles) because the
deploy is `scp -r`, which never deletes. Switching to
`rsync -a --delete ./dist/ root@host:.../dist/` would clear them, but check the
`assets/` subdirectory is reproduced by the build first — it dates from 2020 and
may predate the current asset config.
