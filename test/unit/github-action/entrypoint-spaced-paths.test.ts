import { expect } from 'chai';
import { spawnSync } from 'node:child_process';

describe('GitHub Action: spaced paths', () => {
  it('preserves file, output, template and parameter argument boundaries', function (this: Mocha.Context) {
    const result = spawnSync('bash', ['github-action/test/entrypoint-spaced-paths.sh'], { encoding: 'utf8' });
    if (process.platform === 'win32' && (result.error as NodeJS.ErrnoException | undefined)?.code === 'ENOENT') {
      this.skip();
    }
    expect(result.error).to.equal(undefined);
    expect(result.status, result.stdout + result.stderr).to.equal(0);
  });
});
