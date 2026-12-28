import { expect } from 'chai';
import { spawnSync } from 'node:child_process';

describe('GitHub Action: installed version', () => {
  it('only installs an explicitly requested version when necessary', function (this: Mocha.Context) {
    const result = spawnSync('bash', ['github-action/test/entrypoint-installed-version.sh'], { encoding: 'utf8' });
    if (process.platform === 'win32' && (result.error as NodeJS.ErrnoException | undefined)?.code === 'ENOENT') {
      this.skip();
    }
    expect(result.error).to.equal(undefined);
    expect(result.status, result.stdout + result.stderr).to.equal(0);
  });
});
