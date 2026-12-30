# Editing the site by chat: plan

Krescent tells Claude or ChatGPT what to change. The chat writes to staging, she
looks at it, and one click makes it live. The site's code never changes.

## How it works

1. She asks for a change: "put the new photos at the top of Arca".
2. The chat calls this server (an MCP server on a Cloudflare Worker), which edits
   the content files on the `staging` branch.
3. Cloudflare Pages builds that branch, so she sees the real site with her change.
4. She opens the review page and presses **Publish** or **Discard**.

**Photos:** Claude only passes attached files to connectors in its public
directory, which this isn't. So the chat gives her a link to a private drop page.
She drops photos there and goes back to the chat, which can see small copies of
them. ChatGPT can also pass attached photos straight to this server.

**Content** stays in `next/content` in git: no database, full history, easy undo.

**Sveltia (`/admin`)** edits the same files and stays as the manual fallback.
Neither depends on the other, so either can be removed later.

## Security

| Risk | What stops it |
|---|---|
| A stranger finds the server | Cloudflare Access signs people in and allows only listed emails. We run no login code. The Worker checks Access's signature itself and refuses everything if that isn't set up. |
| The chat is tricked (prompt injection) | It has no publish, discard or delete tool. It can only write to staging. |
| A chat's sign-in is stolen | It opens only `/mcp`. The review and photo pages are a separate Access application, so it can't publish. |
| Code gets changed | The server writes only `next/content/pages/*.md` and `menu.yml`, checked on every save and again before publishing. |
| Scripts injected into the site | The chat supplies plain text only; HTML is escaped. |
| Bad uploads | JPEG only, checked by content, size-limited, random names. Photos are re-encoded, in her browser or by Cloudflare Images, which strips location data. Files from a chat are fetched only from ChatGPT's file server. |
| Publishing something she didn't see | Publish is tied to the exact version on the review page. |

**Remaining risk:** the GitHub token can write to this one repo, code included. Our
checks stop the server doing that, but a leaked token would get past them. It is
stored as a Worker secret and should expire. Moving content to its own repo would
close this gap.

**Decided by Jasper, 30 Dec 2026:** the chat writes to staging, and staging goes
live with one click.

## Choices for Jasper

1. **Content location:** this repo (built), or its own repo, so the token can't reach code?
2. **Photo storage:** R2 (built) or Google Cloud? R2 is already set up.

## Setup, when Jasper is ready

Nothing is deployed. Until step 3 is done the Worker refuses every request.

1. **GitHub token** (Jasper): fine-grained, this repo only, Contents read and
   write, with an expiry date. Then `npx wrangler secret put GITHUB_TOKEN`.
2. **Deploy:** `npm test && npm run deploy`.
3. **Cloudflare Access** (Jasper): two self-hosted applications on the Worker's
   address, each allowing only Jasper's and Krescent's emails.
   - One for the path `/mcp`, with Managed OAuth on and only Claude's and
     ChatGPT's callback addresses allowed.
   - One for everything else.

   Put the team domain and both AUD tags in `wrangler.jsonc` and deploy again.
4. **Photo address:** `images.krescentcarasso.com` works once the domain's DNS is
   on Cloudflare. To test sooner, turn on the bucket's `r2.dev` address and use it
   as `PHOTO_BASE_URL`; changes made that way shouldn't be published.
5. **Connect:** add `https://<worker address>/mcp` as a custom connector in Claude
   or ChatGPT. Check that a `/mcp` sign-in is refused at `/review`.
