/**
 * Cloudflare Worker proxy for abuyahyo/ateizm
 * Secrets to configure in Cloudflare dashboard:
 *   - GITHUB_TOKEN : Fine-grained token with Contents (Read & Write) on abuyahyo/ateizm
 *   - ADMIN_CODE   : Your secret password entered inside the app's editor login modal
 */
const REPO_OWNER = 'abuyahyo';
const REPO_NAME = 'ateizm';
const BRANCH = 'main';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Admin-Code'
};

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    if (request.method !== 'POST' || url.pathname !== '/save') {
      return json({ error: 'Not found' }, 404);
    }

    const adminCode = request.headers.get('X-Admin-Code') || '';
    if (!env.ADMIN_CODE || adminCode !== env.ADMIN_CODE) {
      return json({ error: 'ADMIN_CODE нотўғри' }, 401);
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: 'Invalid JSON' }, 400);
    }

    const filePath = body.path || 'data/chapters.json';
    // Restrict writes strictly to data/chapters.json for safety
    if (filePath !== 'data/chapters.json') {
      return json({ error: 'Фақат data/chapters.json ни таҳрирлаш мумкин' }, 403);
    }

    const apiUrl = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/contents/${filePath}`;
    const ghHeaders = {
      'Authorization': `Bearer ${env.GITHUB_TOKEN}`,
      'Accept': 'application/vnd.github+json',
      'User-Agent': 'ateizm-cloudflare-proxy'
    };

    // Fetch current SHA (if file exists)
    let sha = undefined;
    const getRes = await fetch(`${apiUrl}?ref=${BRANCH}`, { headers: ghHeaders });
    if (getRes.ok) {
      const existing = await getRes.json();
      sha = existing.sha;
    }

    // Encode UTF-8 string to base64 safely
    const encoded = toBase64(body.content || '');
    const putRes = await fetch(apiUrl, {
      method: 'PUT',
      headers: { ...ghHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: body.message || 'Update data/chapters.json',
        content: encoded,
        branch: BRANCH,
        ...(sha ? { sha } : {})
      })
    });

    const putData = await putRes.json().catch(() => ({}));
    if (!putRes.ok) {
      return json({ error: putData.message || `GitHub error ${putRes.status}` }, putRes.status);
    }

    return json({ ok: true, commit: putData.commit?.sha || null }, 200);
  }
};

function json(obj, status) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' }
  });
}

function toBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}
