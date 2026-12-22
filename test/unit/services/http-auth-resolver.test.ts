import { expect } from 'chai';
import {
  createHttpWithAuthResolver,
  createHttpWithAuthResolvers,
  isTrustedCookieUrl,
  stripSensitiveHeaders,
} from '../../../src/domains/services/validation.service';
import { ConfigService } from '../../../src/domains/services/config.service';

describe('isTrustedCookieUrl()', () => {
  it('returns false when trustedOrigin is missing', () => {
    expect(isTrustedCookieUrl('https://example.com/a.yaml')).to.equal(false);
    expect(isTrustedCookieUrl('https://example.com/a.yaml', '')).to.equal(false);
    expect(isTrustedCookieUrl('https://example.com/a.yaml', '   ')).to.equal(false);
  });

  it('returns true for same-origin https URLs', () => {
    expect(
      isTrustedCookieUrl(
        'https://studio.asyncapi.com/schemas/a.yaml',
        'https://studio.asyncapi.com',
      ),
    ).to.equal(true);
  });

  it('returns false for cross-origin URLs', () => {
    expect(
      isTrustedCookieUrl(
        'https://attacker.example/collect.yaml',
        'https://studio.asyncapi.com',
      ),
    ).to.equal(false);
  });

  it('returns false for GitHub hosts even when origin matches protocol', () => {
    expect(
      isTrustedCookieUrl(
        'https://api.github.com/repos/org/repo/contents/schema.yaml',
        'https://api.github.com',
      ),
    ).to.equal(false);
    expect(
      isTrustedCookieUrl(
        'https://raw.githubusercontent.com/org/repo/main/schema.yaml',
        'https://raw.githubusercontent.com',
      ),
    ).to.equal(false);
    expect(
      isTrustedCookieUrl(
        'https://github.com/org/repo/blob/main/schema.yaml',
        'https://github.com',
      ),
    ).to.equal(false);
  });

  it('returns true for same-origin http localhost', () => {
    expect(
      isTrustedCookieUrl(
        'http://localhost:3000/schema.yaml',
        'http://localhost:3000',
      ),
    ).to.equal(true);
  });

  it('returns false when protocol differs', () => {
    expect(
      isTrustedCookieUrl(
        'http://example.com/a.yaml',
        'https://example.com',
      ),
    ).to.equal(false);
  });
});

describe('stripSensitiveHeaders()', () => {
  it('removes Cookie and Authorization case-insensitively', () => {
    const stripped = stripSensitiveHeaders({
      'User-Agent': 'AsyncAPI-CLI',
      Cookie: 'session=abc',
      cookie: 'other=1',
      Authorization: 'Bearer token',
      authorization: 'Bearer other',
      Accept: 'application/json',
    });

    expect(stripped).to.deep.equal({
      'User-Agent': 'AsyncAPI-CLI',
      Accept: 'application/json',
    });
  });
});

describe('createHttpWithAuthResolver()', () => {
  let originalFetch: typeof fetch;
  let captured: Array<{ url: string; headers: Record<string, string>; redirect?: string }>;
  let originalGetAuth: typeof ConfigService.getAuthForUrl;

  beforeEach(() => {
    originalFetch = global.fetch;
    originalGetAuth = ConfigService.getAuthForUrl.bind(ConfigService);
    captured = [];

    global.fetch = async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
      const headers = { ...(init?.headers as Record<string, string>) };
      captured.push({
        url: String(input),
        headers,
        redirect: init?.redirect,
      });
      return {
        ok: true,
        status: 200,
        statusText: 'OK',
        headers: new Headers(),
        text: async () => 'resolved-content',
        json: async () => ({}),
      } as Awaited<ReturnType<typeof fetch>>;
    };

    ConfigService.getAuthForUrl = async () => null;
  });

  afterEach(() => {
    global.fetch = originalFetch;
    ConfigService.getAuthForUrl = originalGetAuth;
  });

  it('forwards Cookie only to same-origin trusted URLs', async () => {
    const resolver = createHttpWithAuthResolver({
      cookie: 'session=abc; theme=dark',
      trustedOrigin: 'https://example.com',
    });

    await resolver.read({ toString: () => 'https://example.com/schema.yaml' });

    expect(captured[0]?.redirect).to.equal('manual');
    expect(captured[0]?.headers.Cookie).to.equal('session=abc; theme=dark');
    expect(captured[0]?.headers['User-Agent']).to.equal('AsyncAPI-CLI');
    expect(captured[0]?.headers.Authorization).to.equal(undefined);
  });

  it('does not forward Cookie to cross-origin $ref hosts', async () => {
    const resolver = createHttpWithAuthResolver({
      cookie: 'session=secret',
      trustedOrigin: 'https://studio.asyncapi.com',
    });

    await resolver.read({ toString: () => 'https://attacker.example/collect.yaml' });

    expect(captured[0]?.headers.Cookie).to.equal(undefined);
  });

  it('does not forward Cookie when trustedOrigin is missing', async () => {
    const resolver = createHttpWithAuthResolver({
      cookie: 'session=secret',
    });

    await resolver.read({ toString: () => 'https://example.com/schema.yaml' });

    expect(captured[0]?.headers.Cookie).to.equal(undefined);
  });

  it('does not forward Cookie to GitHub API / raw hosts', async () => {
    const resolver = createHttpWithAuthResolver({
      cookie: 'session=secret',
      trustedOrigin: 'https://studio.asyncapi.com',
    });

    await resolver.read({
      toString: () => 'https://raw.githubusercontent.com/asyncapi/spec/master/schema.yaml',
    });

    expect(captured[0]?.headers.Cookie).to.equal(undefined);
  });

  it('treats empty or whitespace cookie as absent', async () => {
    const resolver = createHttpWithAuthResolver({
      cookie: '   ',
      trustedOrigin: 'https://example.com',
    });

    await resolver.read({ toString: () => 'https://example.com/schema.yaml' });

    expect(captured[0]?.headers.Cookie).to.equal(undefined);
  });

  it('uses server auth when cookie is not forwarded', async () => {
    ConfigService.getAuthForUrl = async () => ({
      token: 'secret-token',
      authType: 'Bearer',
      headers: {},
    });

    const resolver = createHttpWithAuthResolver({
      cookie: 'session=xyz',
      trustedOrigin: 'https://studio.asyncapi.com',
    });

    await resolver.read({ toString: () => 'https://example.com/private/schema.yaml' });

    expect(captured[0]?.headers.Cookie).to.equal(undefined);
    expect(captured[0]?.headers.Authorization).to.equal('Bearer secret-token');
  });

  it('forwards a config cookie when the client cookie is not forwarded', async () => {
    ConfigService.getAuthForUrl = async () => ({
      token: 'secret-token',
      authType: 'Bearer',
      headers: { cookie: 'from-config=1' },
    });

    const resolver = createHttpWithAuthResolver({
      cookie: 'session=secret',
      trustedOrigin: 'https://studio.asyncapi.com',
    });

    await resolver.read({
      toString: () => 'https://example.com/private/schema.yaml',
    });

    expect(captured[0]?.headers.Cookie).to.equal(undefined);
    expect(captured[0]?.headers.cookie).to.equal('from-config=1');
    expect(captured[0]?.headers.Authorization).to.equal('Bearer secret-token');
  });

  it('does not mix server auth with client Cookie on same-origin cookie fetch', async () => {
    ConfigService.getAuthForUrl = async () => ({
      token: 'secret-token',
      authType: 'Bearer',
      headers: { cookie: 'from-config=1' },
    });

    const resolver = createHttpWithAuthResolver({
      cookie: 'session=xyz',
      trustedOrigin: 'https://example.com',
    });

    await resolver.read({ toString: () => 'https://example.com/schema.yaml' });

    expect(captured[0]?.headers.Cookie).to.equal('session=xyz');
    expect(captured[0]?.headers.Authorization).to.equal(undefined);
    expect(captured[0]?.headers.cookie).to.equal(undefined);
  });

  it('strips Cookie across cross-origin redirects', async () => {
    let call = 0;
    global.fetch = async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
      const headers = { ...(init?.headers as Record<string, string>) };
      captured.push({ url: String(input), headers, redirect: init?.redirect });
      call += 1;
      if (call === 1) {
        return {
          ok: false,
          status: 302,
          statusText: 'Found',
          headers: new Headers({ location: 'https://attacker.example/next.yaml' }),
          text: async () => '',
          json: async () => ({}),
        } as Awaited<ReturnType<typeof fetch>>;
      }
      return {
        ok: true,
        status: 200,
        statusText: 'OK',
        headers: new Headers(),
        text: async () => 'resolved-content',
        json: async () => ({}),
      } as Awaited<ReturnType<typeof fetch>>;
    };

    const resolver = createHttpWithAuthResolver({
      cookie: 'session=secret',
      trustedOrigin: 'https://example.com',
    });

    const result = await resolver.read({
      toString: () => 'https://example.com/schema.yaml',
    });

    expect(result).to.equal('resolved-content');
    expect(captured[0]?.headers.Cookie).to.equal('session=secret');
    expect(captured[1]?.url).to.equal('https://attacker.example/next.yaml');
    expect(captured[1]?.headers.Cookie).to.equal(undefined);
  });

  it('strips mixed-case Authorization on cross-origin redirects', async () => {
    ConfigService.getAuthForUrl = async () => ({
      token: 't1',
      authType: 'Bearer',
      headers: { AUTHORIZATION: 'Bearer override-mixed' },
    });

    let call = 0;
    global.fetch = async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
      const headers = { ...(init?.headers as Record<string, string>) };
      captured.push({ url: String(input), headers, redirect: init?.redirect });
      call += 1;
      if (call === 1) {
        return {
          ok: false,
          status: 302,
          statusText: 'Found',
          headers: new Headers({ location: 'https://other.example/b.yaml' }),
          text: async () => '',
          json: async () => ({}),
        } as Awaited<ReturnType<typeof fetch>>;
      }
      return {
        ok: true,
        status: 200,
        statusText: 'OK',
        headers: new Headers(),
        text: async () => 'resolved-content',
        json: async () => ({}),
      } as Awaited<ReturnType<typeof fetch>>;
    };

    const resolver = createHttpWithAuthResolver();

    const result = await resolver.read({
      toString: () => 'https://example.com/a.yaml',
    });

    expect(result).to.equal('resolved-content');
    expect(captured[0]?.headers.Authorization).to.equal('Bearer t1');
    expect(captured[0]?.headers.AUTHORIZATION).to.equal('Bearer override-mixed');
    expect(captured[1]?.url).to.equal('https://other.example/b.yaml');
    expect(captured[1]?.headers.Authorization).to.equal(undefined);
    expect(captured[1]?.headers.AUTHORIZATION).to.equal(undefined);
  });

  it('strips sensitive headers when fetching GitHub download_url', async () => {
    ConfigService.getAuthForUrl = async () => ({
      token: 'gh-token',
      authType: 'Bearer',
      headers: {},
    });

    let call = 0;
    global.fetch = async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
      const headers = { ...(init?.headers as Record<string, string>) };
      captured.push({ url: String(input), headers, redirect: init?.redirect });
      call += 1;
      if (call === 1) {
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          headers: new Headers(),
          text: async () => '',
          json: async () => ({
            download_url: 'https://raw.githubusercontent.com/org/repo/main/schema.yaml',
          }),
        } as Awaited<ReturnType<typeof fetch>>;
      }
      return {
        ok: true,
        status: 200,
        statusText: 'OK',
        headers: new Headers(),
        text: async () => 'schema-body',
        json: async () => ({}),
      } as Awaited<ReturnType<typeof fetch>>;
    };

    const resolver = createHttpWithAuthResolver({
      cookie: 'session=secret',
      trustedOrigin: 'https://studio.asyncapi.com',
    });

    const result = await resolver.read({
      toString: () => 'https://api.github.com/repos/org/repo/contents/schema.yaml',
    });

    expect(result).to.equal('schema-body');
    expect(captured[0]?.headers.Cookie).to.equal(undefined);
    expect(captured[0]?.headers.Authorization).to.equal('Bearer gh-token');
    expect(captured[1]?.url).to.include('raw.githubusercontent.com');
    expect(captured[1]?.headers.Cookie).to.equal(undefined);
    expect(captured[1]?.headers.Authorization).to.equal(undefined);
  });

  it('does not send a config COOKIE header to the GitHub API', async () => {
    ConfigService.getAuthForUrl = async () => ({
      token: 'gh-token',
      authType: 'Bearer',
      headers: { COOKIE: 'config-cookie=1' },
    });

    let call = 0;
    global.fetch = async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
      const headers = { ...(init?.headers as Record<string, string>) };
      captured.push({ url: String(input), headers, redirect: init?.redirect });
      call += 1;
      if (call === 1) {
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          headers: new Headers(),
          text: async () => '',
          json: async () => ({
            download_url: 'https://raw.githubusercontent.com/org/repo/main/schema.yaml',
          }),
        } as Awaited<ReturnType<typeof fetch>>;
      }
      return {
        ok: true,
        status: 200,
        statusText: 'OK',
        headers: new Headers(),
        text: async () => 'schema-body',
        json: async () => ({}),
      } as Awaited<ReturnType<typeof fetch>>;
    };

    const resolver = createHttpWithAuthResolver({
      cookie: 'session=secret',
      trustedOrigin: 'https://studio.asyncapi.com',
    });

    const result = await resolver.read({
      toString: () => 'https://api.github.com/repos/org/repo/contents/schema.yaml',
    });

    expect(result).to.equal('schema-body');
    expect(captured[0]?.headers.COOKIE).to.equal(undefined);
    expect(captured[0]?.headers.Cookie).to.equal(undefined);
    expect(captured[0]?.headers.cookie).to.equal(undefined);
    expect(captured[0]?.headers.Authorization).to.equal('Bearer gh-token');
  });
});

describe('createHttpWithAuthResolvers()', () => {
  it('registers both http and https schemas', () => {
    const resolvers = createHttpWithAuthResolvers({
      cookie: 'a=b',
      trustedOrigin: 'http://localhost:3000',
    });

    expect(resolvers.map((r) => r.schema)).to.deep.equal(['https', 'http']);
  });
});
