/**
 * github.js — Minimal GitHub REST API v3 client for the static admin panel.
 * Stores the Personal Access Token strictly in a private instance field and
 * communicates directly with https://api.github.com over HTTPS.
 */

const API_BASE = 'https://api.github.com';
const API_VERSION = '2022-11-28';

/** Encode a UTF-8 string to base64 in chunks so large payloads never overflow the stack. */
function encodeUtf8Base64(text) {
  const bytes = new TextEncoder().encode(text);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

/** Decode a GitHub base64 string (which contains line breaks) into a UTF-8 string. */
function decodeUtf8Base64(base64) {
  const clean = String(base64 || '').replace(/\s/g, '');
  const bytes = Uint8Array.from(atob(clean), (c) => c.charCodeAt(0));
  return new TextDecoder('utf-8').decode(bytes);
}

/** Strip leading/trailing slashes and URI-encode each path segment safely. */
function encodeRepoPath(path) {
  const clean = String(path || '').replace(/^\/+|\/+$/g, '');
  if (!clean) throw new Error('File path must not be empty.');
  return clean
    .split('/')
    .filter(Boolean)
    .map(encodeURIComponent)
    .join('/');
}

/** Normalize raw base64 input, stripping any accidental data URL prefix or whitespace. */
function cleanBase64Input(input) {
  const raw = String(input || '').trim();
  const commaIdx = raw.indexOf(',');
  const body = raw.startsWith('data:') && commaIdx !== -1 ? raw.slice(commaIdx + 1) : raw;
  return body.replace(/\s/g, '');
}

/** Read a safe error message from a GitHub API response without exposing credentials. */
async function readApiErrorMessage(res) {
  try {
    const body = await res.json();
    if (body && typeof body.message === 'string' && body.message.trim()) {
      return body.message.trim();
    }
  } catch {
    // Ignore non-JSON error bodies.
  }
  return `HTTP ${res.status}`;
}

export class GitHubClient {
  #token;

  /**
   * @param {Object} options
   * @param {string} options.token
   * @param {string} options.owner
   * @param {string} options.repo
   * @param {string} [options.branch='main']
   */
  constructor({ token, owner, repo, branch = 'main' } = {}) {
    const trimmedToken = String(token || '').trim();
    const trimmedOwner = String(owner || '').trim();
    const trimmedRepo = String(repo || '').trim();
    const trimmedBranch = String(branch || 'main').trim() || 'main';

    if (!trimmedToken) throw new Error('Personal Access Token is required.');
    if (!trimmedOwner || !trimmedRepo) {
      throw new Error('Repository owner and name are required.');
    }

    this.#token = trimmedToken;
    this.owner = trimmedOwner;
    this.repo = trimmedRepo;
    this.branch = trimmedBranch;
  }

  #headers(extra = {}) {
    return {
      Authorization: `Bearer ${this.#token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': API_VERSION,
      ...extra,
    };
  }

  #repoPrefix() {
    return `/repos/${encodeURIComponent(this.owner)}/${encodeURIComponent(this.repo)}`;
  }

  async #fetch(endpoint, options = {}) {
    try {
      return await fetch(`${API_BASE}${endpoint}`, {
        ...options,
        headers: this.#headers(options.headers),
      });
    } catch {
      throw new Error('Network error while contacting api.github.com. Check your connection and try again.');
    }
  }

  /**
   * Verify repository access and write permissions for the configured token.
   * @returns {Promise<{ fullName: string, defaultBranch: string, permissions: Object|undefined }>}
   */
  async verifyAccess() {
    const res = await this.#fetch(this.#repoPrefix(), {
      method: 'GET',
      cache: 'no-store',
    });

    if (res.status === 401) {
      throw new Error('Invalid or expired Personal Access Token.');
    }
    if (res.status === 403) {
      throw new Error('Token lacks access to this repository.');
    }
    if (res.status === 404) {
      throw new Error('Repository not found or token cannot read it.');
    }
    if (!res.ok) {
      const detail = await readApiErrorMessage(res);
      throw new Error(`Could not verify repository access (${detail}).`);
    }

    const repoData = await res.json();
    if (repoData.permissions && repoData.permissions.push === false) {
      throw new Error(
        'This token has read-only access to the repository. Grant "Contents: Read and write" permission to commit changes.',
      );
    }

    return {
      fullName: repoData.full_name,
      defaultBranch: repoData.default_branch,
      permissions: repoData.permissions,
    };
  }

  /**
   * Lightweight lookup returning { sha, path, size } for an existing file, or null on 404.
   * Skips base64 decoding so binary existence checks stay fast.
   * @param {string} path
   * @returns {Promise<{ sha: string, path: string, size: number } | null>}
   */
  async getFileMeta(path) {
    const encodedPath = encodeRepoPath(path);
    const endpoint = `${this.#repoPrefix()}/contents/${encodedPath}?ref=${encodeURIComponent(this.branch)}`;
    const res = await this.#fetch(endpoint, {
      method: 'GET',
      cache: 'no-store',
    });

    if (res.status === 404) return null;
    if (res.status === 401) throw new Error('Invalid or expired Personal Access Token.');
    if (res.status === 403) throw new Error('Token lacks permission to read repository contents.');
    if (!res.ok) {
      const detail = await readApiErrorMessage(res);
      throw new Error(`Could not inspect ${path} (${detail}).`);
    }

    const json = await res.json();
    if (Array.isArray(json) || json.type === 'tree' || Array.isArray(json.entries)) {
      throw new Error(`Expected a file at ${path}, but found a directory.`);
    }
    if (!json.sha) return null;

    return {
      sha: json.sha,
      path: json.path || String(path).replace(/^\/+/, ''),
      size: typeof json.size === 'number' ? json.size : 0,
    };
  }

  /**
   * Read a UTF-8 file from the repository and parse JSON when applicable.
   * Returns null when the file does not exist (HTTP 404).
   * @param {string} path
   * @returns {Promise<{ sha: string, text: string, data: any } | null>}
   */
  async getFile(path) {
    const encodedPath = encodeRepoPath(path);
    const endpoint = `${this.#repoPrefix()}/contents/${encodedPath}?ref=${encodeURIComponent(this.branch)}`;
    const res = await this.#fetch(endpoint, {
      method: 'GET',
      cache: 'no-store',
    });

    if (res.status === 404) return null;
    if (res.status === 401) throw new Error('Invalid or expired Personal Access Token.');
    if (res.status === 403) throw new Error('Token lacks permission to read repository contents.');
    if (!res.ok) {
      const detail = await readApiErrorMessage(res);
      throw new Error(`Could not load ${path} (${detail}).`);
    }

    const json = await res.json();
    if (Array.isArray(json)) {
      throw new Error(`Expected a file at ${path}, but found a directory.`);
    }

    const text = decodeUtf8Base64(json.content || '');
    let data = null;
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }

    return {
      sha: json.sha,
      text,
      data,
    };
  }

  /**
   * Internal PUT helper with automatic single retry on SHA mismatch (HTTP 409 / 422).
   */
  async #putContents(path, contentBase64, message, initialSha, lookupLatestSha) {
    const encodedPath = encodeRepoPath(path);
    const endpoint = `${this.#repoPrefix()}/contents/${encodedPath}`;
    const commitMessage = String(message || '').trim() || `Update ${path}`;

    const sendPut = (sha) =>
      this.#fetch(endpoint, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: commitMessage,
          content: contentBase64,
          branch: this.branch,
          ...(sha ? { sha } : {}),
        }),
      });

    let res = await sendPut(initialSha);

    if (res.status === 409 || res.status === 422) {
      const latestSha = await lookupLatestSha();
      res = await sendPut(latestSha);

      if (res.status === 409 || res.status === 422) {
        const detail = await readApiErrorMessage(res);
        throw new Error(
          `Repository conflict while saving ${path}: the remote file changed simultaneously and the automatic retry did not succeed (${detail}). Reload from the repository and try again.`,
        );
      }
    }

    if (res.status === 401) {
      throw new Error('Invalid or expired Personal Access Token.');
    }
    if (res.status === 403) {
      const detail = await readApiErrorMessage(res);
      throw new Error(
        `Token lacks write permission for ${path} (${detail}). Ensure "Contents: Read and write" is enabled for this repository.`,
      );
    }
    if (res.status === 404) {
      throw new Error(
        `Could not write ${path}: repository or branch "${this.branch}" was not found, or the token lacks write permission.`,
      );
    }
    if (!res.ok) {
      const detail = await readApiErrorMessage(res);
      throw new Error(`Failed to commit ${path} (${detail}).`);
    }

    return res.json();
  }

  /**
   * Serialize data as formatted JSON and commit it to the repository.
   * Resolves missing SHAs automatically and retries once on HTTP 409/422 SHA conflicts.
   * @param {string} path
   * @param {any} data
   * @param {string} message
   * @param {string|null} [sha=null]
   * @returns {Promise<{ sha: string, commitUrl: string|null }>}
   */
  async putJson(path, data, message, sha = null) {
    const serialized = `${JSON.stringify(data, null, 2)}\n`;
    const content = encodeUtf8Base64(serialized);

    let targetSha = sha;
    if (!targetSha) {
      const existing = await this.getFile(path);
      targetSha = existing?.sha || null;
    }

    const resJson = await this.#putContents(path, content, message, targetSha, async () => {
      const latest = await this.getFile(path);
      return latest?.sha || null;
    });

    return {
      sha: resJson.content.sha,
      commitUrl: resJson.commit?.html_url || null,
    };
  }

  /**
   * Commit a binary file (such as a compressed project image) encoded as raw base64.
   * Inspects existing metadata first so overwriting an existing asset works cleanly,
   * and retries once on HTTP 409/422 SHA conflicts.
   * @param {string} path
   * @param {string} base64Content
   * @param {string} message
   * @returns {Promise<{ path: string, sha: string, commitUrl: string|null }>}
   */
  async putBinary(path, base64Content, message) {
    const content = cleanBase64Input(base64Content);
    if (!content) {
      throw new Error('Binary upload content is empty.');
    }

    const existing = await this.getFileMeta(path);
    const initialSha = existing?.sha || null;

    const resJson = await this.#putContents(path, content, message, initialSha, async () => {
      const latest = await this.getFileMeta(path);
      return latest?.sha || null;
    });

    const cleanPath = String(path).replace(/^\/+|\/+$/g, '');
    return {
      path: resJson.content?.path || cleanPath,
      sha: resJson.content.sha,
      commitUrl: resJson.commit?.html_url || null,
    };
  }
}
