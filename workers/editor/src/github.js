// The draft and the live site, as branches on GitHub.

import { EditError, isWritable } from './content.js';

// Staging goes back to matching the live site once published or discarded, so
// its address never shows an old version. It only counts as a draft while it
// has changes the live site doesn't.
export const DRAFT = 'staging';

export function github(env) {
  const call = async (method, path, body, { missing } = {}) => {
    const res = await fetch(`https://api.github.com/repos/${env.GITHUB_REPO}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${env.GITHUB_TOKEN}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'site-editor',
      },
      body: body && JSON.stringify(body),
    });
    if (res.status === 404 && missing !== undefined) return missing;
    if (!res.ok) {
      const error = new Error(`GitHub ${method} ${path.split('?')[0]}: ${res.status}`);
      error.status = res.status;
      throw error;
    }
    return res.status === 204 ? null : res.json();
  };

  const head = async branch => (await call('GET', `/git/ref/heads/${branch}`, null, { missing: null }))?.object.sha ?? null;

  const changes = async sha => {
    const { files } = await call('GET', `/compare/${env.LIVE_BRANCH}...${sha}`);
    // GitHub lists at most 300 files; past that we couldn't vouch for the rest.
    if (files.length >= 300) throw new EditError('This draft is too large to publish here. Ask Jasper to look.');
    return files.map(f => ({ path: f.filename, status: f.status, patch: f.patch ?? '' }));
  };

  const draftSha = async () => {
    const sha = await head(DRAFT);
    return sha && (await call('GET', `/compare/${env.LIVE_BRANCH}...${sha}`)).ahead_by ? sha : null;
  };

  const matchLive = async force =>
    call('PATCH', `/git/refs/heads/${DRAFT}`, { sha: await head(env.LIVE_BRANCH), force });

  return {
    changes,
    draftSha,

    // What the chat should see: the draft if there is one, otherwise the live site.
    async current() {
      return (await draftSha()) ?? (await head(env.LIVE_BRANCH));
    },

    async read(path, ref) {
      const file = await call('GET', `/contents/${path}?ref=${ref}`, null, { missing: null });
      if (!file) return null;
      return new TextDecoder().decode(Uint8Array.from(atob(file.content.replace(/\n/g, '')), c => c.charCodeAt(0)));
    },

    // The published versions of a file, newest first.
    async history(path) {
      return (await call('GET', `/commits?sha=${env.LIVE_BRANCH}&path=${path}&per_page=20`))
        .map(c => ({ version: c.sha, date: c.commit.committer.date, change: c.commit.message.split('\n')[0] }));
    },

    live: () => head(env.LIVE_BRANCH),

    async list(dir, ref) {
      return (await call('GET', `/contents/${dir}?ref=${ref}`)).map(f => f.name);
    },

    // Saves files on top of `base`, the version they were edited from.
    async save(base, files, message) {
      for (const path of Object.keys(files)) if (!isWritable(path)) throw new Error(`refused to write ${path}`);
      const { tree } = await call('GET', `/git/commits/${base}`);
      const newTree = await call('POST', '/git/trees', {
        base_tree: tree.sha,
        tree: Object.entries(files).map(([path, content]) => ({ path, mode: '100644', type: 'blob', content })),
      });
      const commit = await call('POST', '/git/commits', { message, tree: newTree.sha, parents: [base] });
      try {
        if (await head(DRAFT)) await call('PATCH', `/git/refs/heads/${DRAFT}`, { sha: commit.sha, force: false });
        else await call('POST', '/git/refs', { ref: `refs/heads/${DRAFT}`, sha: commit.sha });
      } catch (e) {
        if (e.status === 422) throw new EditError('The draft changed while this was being saved. Read the page again and retry.');
        throw e;
      }
    },

    // Publishes exactly the version that was reviewed.
    async publish(sha) {
      if ((await head(DRAFT)) !== sha) throw new EditError('The draft has changed since you opened this page. Please review it again.');
      const bad = (await changes(sha)).filter(f => !isWritable(f.path) || !['added', 'modified'].includes(f.status));
      if (bad.length) throw new EditError('This draft changes more than the site\'s content, so it can\'t be published here. Ask Jasper to look.');
      try {
        await call('POST', '/merges', { base: env.LIVE_BRANCH, head: sha, commit_message: 'content: publish staging' });
      } catch (e) {
        if (e.status === 409) throw new EditError('The same page was changed somewhere else in the meantime. Ask Jasper to help combine them.');
        throw e;
      }
      // Refused if a newer change arrived meanwhile, which then stays as the draft.
      await matchLive(false).catch(e => { if (e.status !== 422) throw e; });
    },

    async discard(sha) {
      if ((await head(DRAFT)) !== sha) throw new EditError('The draft has changed since you opened this page. Please review it again.');
      await matchLive(true);
    },
  };
}
