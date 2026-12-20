import { expect, test } from '@oclif/test';

describe('config:auth:add', () => {
  describe('with valid arguments', () => {
    test
      .stdout()
      .stderr()
      .command(['config:auth:add', 'https://github.com/org/**', 'my-token'])
      .it('should add auth config with raw token', (ctx) => {
        expect(ctx.stdout).to.include('Auth config added');
        expect(ctx.stdout).to.include('raw token');
        expect(ctx.stdout).to.include('https://github.com/org/**');
      });

    test
      .stdout()
      .stderr()
      .command(['config:auth:add', 'https://github.com/**', '$GITHUB_TOKEN'])
      .it('should detect env var reference (token starting with $)', (ctx) => {
        expect(ctx.stdout).to.include('env var');
        expect(ctx.stdout).to.include('GITHUB_TOKEN');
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
      .it('should detect ${VAR} env var reference', (ctx) => {
        expect(ctx.stdout).to.include('env var');
        expect(ctx.stdout).to.include('GITHUB_TOKEN');
        expect(ctx.stdout).to.not.include('${GITHUB_TOKEN}');
      });

    test
      .stdout()
      .stderr()
      .command([
        'config:auth:add', 'https://api.com/**', 'tok',
        '-h', 'Cookie=session=abc123',
        '-h', 'Authorization=Basic dXNlcjpwYXNz==',
      ])
      .it('should preserve "=" characters in header values', (ctx) => {
        expect(ctx.stdout).to.include('session=abc123');
        expect(ctx.stdout).to.include('Basic dXNlcjpwYXNz==');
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
