import { expect } from 'chai';
import { spawnSync } from 'node:child_process';

describe('GitHub Action: empty convert output', () => {
  it('omits the output flag only when conversion output is empty', function (this: Mocha.Context) {
    const result = spawnSync('bash', ['github-action/test/entrypoint-empty-convert-output.sh'], { encoding: 'utf8' });
    if (process.platform === 'win32' && (result.error as NodeJS.ErrnoException | undefined)?.code === 'ENOENT') {
      this.skip();
    }
    expect(result.error).to.equal(undefined);
    expect(result.status, result.stdout + result.stderr).to.equal(0);
  });
});
