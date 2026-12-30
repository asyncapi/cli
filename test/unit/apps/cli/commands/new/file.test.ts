import path from 'path';
import { expect } from 'chai';
import { getExamplesJsonPath } from '../../../../../../src/apps/cli/commands/new/file';

describe('new:file examples path', () => {
  it('should resolve examples.json from the package root, not from the compiled command directory', () => {
    // From `src/apps/cli/commands/new` and from `lib/apps/cli/commands/new` the
    // examples shipped with the package live in `<package root>/assets/examples`.
    // The previous path (`../../assets/examples/examples.json`) pointed inside
    // `lib/apps/cli/assets`, so the interactive prompt never offered examples.
    expect(getExamplesJsonPath()).to.equal(
      path.resolve(process.cwd(), 'assets', 'examples', 'examples.json'),
    );
  });

  it('should not point inside the compiled command tree', () => {
    expect(getExamplesJsonPath()).to.not.include(
      path.join('apps', 'cli', 'assets'),
    );
  });
});
