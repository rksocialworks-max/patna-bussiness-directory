// Minimal Facebook Page Graph API client for the auto-poster.

const GRAPH_BASE = 'https://graph.facebook.com';

export class FacebookClient {
  constructor({ pageId, accessToken, version = 'v23.0' }) {
    if (!pageId) throw new Error('FB_PAGE_ID is required.');
    if (!accessToken) throw new Error('FB_PAGE_ACCESS_TOKEN is required.');
    this.pageId = pageId;
    this.accessToken = accessToken;
    this.version = version;
  }

  async request(path, { method = 'GET', body, timeout = 45000 } = {}) {
    const response = await fetch(`${GRAPH_BASE}/${this.version}/${path}`, {
      method,
      body,
      signal: AbortSignal.timeout(timeout),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload.error) {
      const error = payload.error || {};
      const failure = new Error(`Facebook ${method} ${path.split('?')[0]} failed: ${error.message || response.status}`);
      failure.code = error.code;
      failure.subcode = error.error_subcode;
      failure.status = response.status;
      throw failure;
    }
    return payload;
  }

  /** Confirms that the token and Page id really belong to the expected Page. */
  async verifyPage({ expectedId, expectedName } = {}) {
    const payload = await this.request(
      `me?fields=id,name&access_token=${encodeURIComponent(this.accessToken)}`,
    );
    const normalize = (value) => String(value ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
    const actualId = String(payload.id || '');
    const actualName = payload.name || '';
    return {
      id: actualId,
      name: actualName,
      idMismatch: Boolean(expectedId) && actualId !== String(expectedId),
      nameMismatch: Boolean(expectedName) && normalize(actualName) !== normalize(expectedName),
    };
  }

  /** Reads recent Page posts and extracts business/offer ids for duplicate control. */
  async recentPostKeys(limit = 50) {
    try {
      const payload = await this.request(
        `${this.pageId}/posts?fields=message&limit=${limit}&access_token=${encodeURIComponent(this.accessToken)}`,
      );
      const keys = new Set();
      for (const post of payload.data ?? []) {
        const message = post.message || '';
        for (const match of message.matchAll(/patnabiz\.in\/businesses\/([A-Za-z0-9]+)/g)) {
          keys.add(`business:${match[1]}`);
        }
        for (const match of message.matchAll(/patnabiz\.in\/offers\/([A-Za-z0-9]+)/g)) {
          keys.add(`offer:${match[1]}`);
        }
      }
      return keys;
    } catch (error) {
      console.warn(`[facebook] Recent-post lookup skipped: ${error.message}`);
      return new Set();
    }
  }

  /** Publishes a photo post when an image exists, otherwise a link post. */
  async publish({ caption, imageBuffer }) {
    if (imageBuffer) {
      try {
        return await this.publishPhoto(caption, imageBuffer);
      } catch (error) {
        console.warn(`[facebook] Photo upload failed, falling back to a text post: ${error.message}`);
      }
    }
    return this.publishText(caption);
  }

  async publishPhoto(caption, imageBuffer) {
    const form = new FormData();
    form.set('caption', caption);
    form.set('access_token', this.accessToken);
    form.append('source', new Blob([imageBuffer], { type: 'image/png' }), 'patna-business-directory.png');
    const result = await this.request(`${this.pageId}/photos`, { method: 'POST', body: form, timeout: 90000 });
    return { ...result, kind: 'photo' };
  }

  async publishText(caption) {
    const body = new URLSearchParams({ message: caption, access_token: this.accessToken });
    const result = await this.request(`${this.pageId}/feed`, { method: 'POST', body, timeout: 45000 });
    return { ...result, kind: 'feed' };
  }

  async permalink(postId) {
    try {
      const payload = await this.request(
        `${postId}?fields=permalink_url&access_token=${encodeURIComponent(this.accessToken)}`,
      );
      return payload.permalink_url || '';
    } catch {
      return '';
    }
  }
}
