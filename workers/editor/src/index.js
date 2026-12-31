// Entry point: check who is asking, then send them to the chat tools or a page.

import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { EditError } from './content.js';
import * as galleries from './galleries.js';
import { github } from './github.js';
import * as pages from './pages.js';
import { savePhoto } from './photos.js';
import { createServer } from './tools.js';

const MAX_UPLOAD = 16 * 1024 * 1024;
const MAX_MCP = 1024 * 1024;

const keys = new Map();
function keysFor(team) {
  if (!keys.has(team)) keys.set(team, createRemoteJWKSet(new URL('/cdn-cgi/access/certs', team)));
  return keys.get(team);
}

// Cloudflare Access signs every request it lets through. /mcp and the pages are
// separate Access applications, so a chat's sign-in can't open the publish page.
async function signedIn(request, env, audience) {
  if (!env.ACCESS_TEAM_DOMAIN || !audience || env.ACCESS_MCP_AUD === env.ACCESS_PAGES_AUD) return null;
  try {
    const { payload } = await jwtVerify(request.headers.get('Cf-Access-Jwt-Assertion') ?? '', keysFor(env.ACCESS_TEAM_DOMAIN), {
      issuer: env.ACCESS_TEAM_DOMAIN, audience, algorithms: ['RS256'], requiredClaims: ['exp', 'email'],
    });
    return payload.email || null;
  } catch {
    return null;
  }
}

const tooBig = (request, max) => Number(request.headers.get('Content-Length') ?? 0) > max;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const isMcp = url.pathname === '/mcp';
    const email = await signedIn(request, env, isMcp ? env.ACCESS_MCP_AUD : env.ACCESS_PAGES_AUD);
    if (!email) return new Response('Not signed in.', { status: 403 });

    if (isMcp) {
      if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
      if (tooBig(request, MAX_MCP)) return new Response('Too large.', { status: 413 });
      console.log('mcp', email);
      // Stateless: a fresh server for each request, nothing shared between them.
      const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
      await createServer(env, url.origin).connect(transport);
      return transport.handleRequest(request);
    }

    // Only our own pages may submit anything, so another site can't press Publish for her.
    if (request.method === 'POST' && request.headers.get('Origin') !== url.origin) return new Response('Forbidden.', { status: 403 });

    if (/^\/galleries(\/|$)/.test(url.pathname)) {
      try {
        const response = await galleries.handle(request, env, url);
        if (request.method === 'POST') console.log(url.pathname, email);
        return response ?? new Response('Not found.', { status: 404 });
      } catch (e) {
        if (!(e instanceof EditError)) console.error(url.pathname, e.message);
        const problem = e instanceof EditError ? e.message : 'Something went wrong. Please try again in a minute.';
        if (/\/photos(\/|$)/.test(url.pathname)) return Response.json({ error: problem }, { status: 400 });
        return pages.message('That didn\'t work', problem, 400, '/galleries');
      }
    }
    const git = github(env);

    switch (`${request.method} ${url.pathname}`) {
      case 'GET /':
        return Response.redirect(`${url.origin}/review`, 302);

      case 'GET /photos':
        return pages.photos();

      case 'POST /photos':
        if (tooBig(request, MAX_UPLOAD)) return Response.json({ error: 'That photo is too large.' }, { status: 413 });
        try {
          const { url: photo } = await savePhoto(env, await request.formData());
          console.log('photo', email, photo);
          return Response.json({ url: photo });
        } catch (e) {
          if (!(e instanceof EditError)) console.error('photo', e.message);
          return Response.json({ error: e instanceof EditError ? e.message : 'Didn\'t upload. Please try again.' }, { status: 400 });
        }

      case 'GET /review':
      case 'POST /publish':
      case 'POST /discard':
        try {
          if (request.method === 'GET') {
            const sha = await git.draftSha();
            return pages.review({ sha, files: sha ? await git.changes(sha) : [], previewUrl: env.PREVIEW_URL });
          }
          const sha = String((await request.formData()).get('sha'));
          const publishing = url.pathname === '/publish';
          await (publishing ? git.publish(sha) : git.discard(sha));
          console.log(url.pathname, email, sha);
          return publishing
            ? pages.message('Published', 'The site will update in about two minutes.')
            : pages.message('Discarded', 'Your site is unchanged.');
        } catch (e) {
          if (!(e instanceof EditError)) console.error(url.pathname, e.message);
          return pages.message('That didn\'t work', e instanceof EditError ? e.message : 'Something went wrong. Please try again in a minute.', 409);
        }

      default:
        return new Response('Not found.', { status: 404 });
    }
  },
};
