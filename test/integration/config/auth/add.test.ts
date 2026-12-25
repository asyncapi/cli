import { expect, test } from '@oclif/test';
import { promises as fs } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { ConfigService } from '../../../../src/domains/services/config.service';

const configDir = join(homedir(), '.asyncapi');
const configFile = join(configDir, 'config.json');

interface SavedAuthEntry {
  pattern: string;
  token: string;
  tokenSource?: string;
  authType?: string;
  headers?: Record<string, string>;
}

async function readSavedAuthEntries(): Promise<SavedAuthEntry[]> {
  const content = await fs.readFile(configFile, 'utf8');
  return (JSON.parse(content).auth ?? []) as SavedAuthEntry[];
}

describe('config:auth:add', () => {
  // These tests write to the real ~/.asyncapi/config.json, so back up any
  // existing file first, start each test from a clean slate, and restore
  // the original afterwards.
  let originalConfig: string | null = null;
  let configDirExisted = false;

  before(async () => {
    try {
      originalConfig = await fs.readFile(configFile, 'utf8');
      configDirExisted = true;
    } catch (err: any) {
      if (err.code !== 'ENOENT') {
        throw err;
      }
      originalConfig = null;
      configDirExisted = await fs.stat(configDir).then(() => true, () => false);
    }
  });

  beforeEach(async () => {
    await fs.mkdir(configDir, { recursive: true });
    await fs.rm(configFile, { force: true });
  });

  after(async () => {
    if (originalConfig !== null) {
      await fs.mkdir(configDir, { recursive: true });
      await fs.writeFile(configFile, originalConfig, 'utf8');
    } else {
      await fs.rm(configFile, { force: true });
      if (!configDirExisted) {
        await fs.rmdir(configDir).catch(() => undefined);
      }
    }
  });

  describe('with valid arguments', () => {
    test
      .stdout()
      .stderr()
      .command(['config:auth:add', 'https://github.com/org/**', 'my-token'])
      .it('should add auth config with raw token', async (ctx) => {
        expect(ctx.stdout).to.include('Auth config added');
        expect(ctx.stdout).to.include('raw token');
        expect(ctx.stdout).to.include('https://github.com/org/**');

        const entries = await readSavedAuthEntries();
        expect(entries).to.have.lengthOf(1);
        expect(entries[0].token).to.equal('my-token');
        expect(entries[0].tokenSource).to.equal('literal');
      });

    test
      .stdout()
      .stderr()
      .command(['config:auth:add', 'https://github.com/**', '$GITHUB_TOKEN'])
      .it('should detect env var reference (token starting with $)', async (ctx) => {
        expect(ctx.stdout).to.include('env var');
        expect(ctx.stdout).to.include('GITHUB_TOKEN');

        const entries = await readSavedAuthEntries();
        expect(entries).to.have.lengthOf(1);
        expect(entries[0].token).to.equal('GITHUB_TOKEN');
        expect(entries[0].tokenSource).to.equal('environment');
      });

    test
      .stdout()
      .stderr()
      .command(['config:auth:add', 'https://api.com/**', 'tok', '-a', 'token'])
      .it('should use custom auth-type', (ctx) => {
        expect(ctx.stdout).to.include('token');
      });

    test
      .stdout()
      .stderr()
      .command([
        'config:auth:add', 'https://api.com/**', 'tok',
        '-h', 'X-Custom=value1',
        '-h', 'Accept=application/json',
      ])
      .it('should parse multiple headers', (ctx) => {
        expect(ctx.stdout).to.include('Headers');
        expect(ctx.stdout).to.include('X-Custom');
      });

    test
      .stdout()
      .stderr()
      .command(['config:auth:add', 'https://github.com/**', '${GITHUB_TOKEN}'])
      .it('should detect ${VAR} env var reference', async (ctx) => {
        expect(ctx.stdout).to.include('env var');
        expect(ctx.stdout).to.include('GITHUB_TOKEN');
        expect(ctx.stdout).to.not.include('${GITHUB_TOKEN}');

        const entries = await readSavedAuthEntries();
        expect(entries).to.have.lengthOf(1);
        expect(entries[0].token).to.equal('GITHUB_TOKEN');
        expect(entries[0].tokenSource).to.equal('environment');
      });

    test
      .stdout()
      .stderr()
      .command(['config:auth:add', 'https://github.com/**', '$ASYNCAPI_TEST_TOKEN'])
      .it('should save tokenSource environment and resolve it via getAuthForUrl', async () => {
        const entries = await readSavedAuthEntries();
        expect(entries).to.have.lengthOf(1);
        expect(entries[0].token).to.equal('ASYNCAPI_TEST_TOKEN');
        expect(entries[0].tokenSource).to.equal('environment');

        process.env.ASYNCAPI_TEST_TOKEN = 'resolved-secret';
        try {
          const result = await ConfigService.getAuthForUrl('https://github.com/org/repo/file.yaml');
          expect(result).to.not.equal(null);
          expect(result!.token).to.equal('resolved-secret');
        } finally {
          delete process.env.ASYNCAPI_TEST_TOKEN;
        }
      });

    test
      .stdout()
      .stderr()
      .command([
        'config:auth:add', 'https://api.com/**', 'tok',
        '-h', 'Cookie=session=abc123',
        '-h', 'Authorization=Basic dXNlcjpwYXNz==',
      ])
      .it('should preserve "=" characters in header values', async (ctx) => {
        expect(ctx.stdout).to.include('session=abc123');
        expect(ctx.stdout).to.include('Basic dXNlcjpwYXNz==');

        const entries = await readSavedAuthEntries();
        expect(entries[0].headers).to.deep.equal({
          Cookie: 'session=abc123',
          Authorization: 'Basic dXNlcjpwYXNz==',
        });
      });
  });

  describe('with invalid header format', () => {
    test
      .stdout()
      .stderr()
      .command(['config:auth:add', 'https://api.com/**', 'tok', '-h', 'invalid-no-equals'])
      .it('should warn about invalid header format', (ctx) => {
        expect(ctx.stderr).to.include('Ignored invalid header format');
      });

    test
      .stdout()
      .stderr()
      .command([
        'config:auth:add', 'https://api.com/**', 'tok',
        '-h', 'X-Empty=',
        '-h', '__proto__=polluted',
        '-h', 'constructor=polluted',
        '-h', 'X-Ok=value',
      ])
      .it('should reject empty header values and prototype keys', async (ctx) => {
        expect(ctx.stderr).to.include('Ignored invalid header format: X-Empty=');
        expect(ctx.stderr).to.include('Ignored invalid header format: __proto__=polluted');

        const entries = await readSavedAuthEntries();
        expect(entries).to.have.lengthOf(1);
        expect(entries[0].headers).to.deep.equal({ 'X-Ok': 'value' });
        expect(({} as Record<string, unknown>).polluted).to.equal(undefined);
      });
  });

  describe('with invalid environment variable reference', () => {
    for (const invalidToken of ['$', '${}', '${1BAD}', '$9TOKEN']) {
      test
        .stdout()
        .stderr()
        .command(['config:auth:add', 'https://github.com/**', invalidToken])
        .it(`should reject invalid token reference "${invalidToken}" without saving`, async (ctx) => {
          expect(ctx.stderr).to.include('Invalid environment variable reference');
          expect(ctx.stdout).to.not.include('Auth config added');

          // Nothing may be persisted for a rejected reference.
          const saved = await fs.readFile(configFile, 'utf8').catch(() => null);
          if (saved !== null) {
            expect(JSON.parse(saved).auth ?? []).to.have.lengthOf(0);
          }
        });
    }
  });

  test
    .stdout()
    .command(['config:auth:add', 'https://private.example/**', 'secret-token', '--json'])
    .it('does not expose token values in structured output', (ctx) => {
      const output = JSON.parse(ctx.stdout);
      expect(output.data.tokenSource).to.equal('literal');
      expect(ctx.stdout).not.to.contain('secret-token');
    });
});
