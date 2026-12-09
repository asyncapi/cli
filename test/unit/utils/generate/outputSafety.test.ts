import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { expect } from 'chai';

import { GeneratorError } from '../../../../src/errors/generator-error';
import { verifyOutputDirectory } from '../../../../src/utils/generate/outputSafety';
import { watcherHandler } from '../../../../src/utils/generate/watcher';

function runGit(cwd: string, args: string[]): string {
  return execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8' });
}

function initGitRepo(rootDir: string): void {
  runGit(rootDir, ['init']);
  runGit(rootDir, ['config', 'user.email', 'test@asyncapi.io']);
  runGit(rootDir, ['config', 'user.name', 'AsyncAPI Test']);
  fs.writeFileSync(path.join(rootDir, 'README.md'), 'initial\n');
  runGit(rootDir, ['add', 'README.md']);
  runGit(rootDir, ['commit', '-m', 'Initial commit']);
}

describe('verifyOutputDirectory()', () => {
  let tmpRoot: string;

  beforeEach(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'asyncapi-output-safety-'));
  });

  afterEach(() => {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  describe('non-git directories', () => {
    it('allows an empty directory', async () => {
      const target = path.join(tmpRoot, 'empty-dir');
      fs.mkdirSync(target);

      await verifyOutputDirectory(target);
      expect(fs.existsSync(target)).to.equal(true);
    });

    it('allows a non-existent directory', async () => {
      const target = path.join(tmpRoot, 'nested', 'new-dir');

      await verifyOutputDirectory(target);
      expect(fs.existsSync(target)).to.equal(true);
    });

    it('rejects a non-empty directory and preserves the input path in the message', async () => {
      const target = path.join(tmpRoot, 'non-empty');
      fs.mkdirSync(target);
      fs.writeFileSync(path.join(target, 'existing.txt'), 'keep me');

      const originalCwd = process.cwd();
      process.chdir(tmpRoot);
      try {
        let caught: Error | undefined;
        try {
          await verifyOutputDirectory('./non-empty');
        } catch (err) {
          caught = err as Error;
        }
        expect(caught).to.be.an('error');
        expect(caught?.message).to.contain('"./non-empty" is not an empty directory.');
      } finally {
        process.chdir(originalCwd);
      }
    });
  });

  describe('git repositories', () => {
    it('allows a clean git repository', async () => {
      initGitRepo(tmpRoot);
      await verifyOutputDirectory(tmpRoot);
    });

    it('allows staged-only additions, modifications, deletions, and renames', async () => {
      initGitRepo(tmpRoot);

      fs.writeFileSync(path.join(tmpRoot, 'added.txt'), 'new\n');
      fs.writeFileSync(path.join(tmpRoot, 'to-rename.txt'), 'rename me\n');
      fs.writeFileSync(path.join(tmpRoot, 'to-delete.txt'), 'delete me\n');
      runGit(tmpRoot, ['add', 'added.txt', 'to-rename.txt', 'to-delete.txt']);
      runGit(tmpRoot, ['commit', '-m', 'Add files']);

      fs.writeFileSync(path.join(tmpRoot, 'README.md'), 'staged change\n');
      runGit(tmpRoot, ['add', 'README.md']);
      fs.writeFileSync(path.join(tmpRoot, 'extra.txt'), 'staged new\n');
      runGit(tmpRoot, ['add', 'extra.txt']);
      runGit(tmpRoot, ['mv', 'to-rename.txt', 'renamed.txt']);
      runGit(tmpRoot, ['rm', 'to-delete.txt']);

      await verifyOutputDirectory(tmpRoot);
    });

    it('rejects untracked files in a git repository', async () => {
      initGitRepo(tmpRoot);
      fs.writeFileSync(path.join(tmpRoot, 'untracked.txt'), 'untracked');

      let caught: Error | undefined;
      try {
        await verifyOutputDirectory(tmpRoot);
      } catch (err) {
        caught = err as Error;
      }
      expect(caught).to.be.an('error');
      expect(caught?.message).to.contain('is in a git repository with unstaged changes.');
    });

    it('rejects unstaged modifications and cleans up newly created output dirs', async () => {
      initGitRepo(tmpRoot);
      fs.writeFileSync(path.join(tmpRoot, 'README.md'), 'modified without staging\n');
      const newSubDir = path.join(tmpRoot, 'generated-out');

      let caught: Error | undefined;
      try {
        await verifyOutputDirectory(newSubDir);
      } catch (err) {
        caught = err as Error;
      }
      expect(caught).to.be.an('error');
      expect(caught?.message).to.contain('is in a git repository with unstaged changes.');
      expect(fs.existsSync(newSubDir)).to.equal(false);
    });

    it('rejects unstaged deletions in a git repository', async () => {
      initGitRepo(tmpRoot);
      fs.unlinkSync(path.join(tmpRoot, 'README.md'));

      let caught: Error | undefined;
      try {
        await verifyOutputDirectory(tmpRoot);
      } catch (err) {
        caught = err as Error;
      }
      expect(caught).to.be.an('error');
      expect(caught?.message).to.contain('is in a git repository with unstaged changes.');
    });

    it('rejects partially staged files (Generator #2269 regression)', async () => {
      initGitRepo(tmpRoot);

      const trackedFile = path.join(tmpRoot, 'README.md');
      fs.writeFileSync(trackedFile, 'staged edit\n');
      runGit(tmpRoot, ['add', 'README.md']);
      // Modify the staged file again so it has both staged and unstaged changes (MM).
      fs.writeFileSync(trackedFile, 'staged edit\nunstaged follow-up edit\n');

      let caught: Error | undefined;
      try {
        await verifyOutputDirectory(tmpRoot);
      } catch (err) {
        caught = err as Error;
      }
      expect(caught).to.be.an('error');
      expect(caught?.message).to.contain('is in a git repository with unstaged changes.');
    });

    it('allows an ignored output directory and subdirectories within it even when the repo is dirty', async () => {
      initGitRepo(tmpRoot);
      fs.writeFileSync(path.join(tmpRoot, '.gitignore'), 'generated/\n');
      runGit(tmpRoot, ['add', '.gitignore']);
      runGit(tmpRoot, ['commit', '-m', 'Ignore generated dir']);

      // Make repository dirty outside the ignored output directory.
      fs.writeFileSync(path.join(tmpRoot, 'README.md'), 'dirty working tree\n');

      await verifyOutputDirectory(path.join(tmpRoot, 'generated'));
      await verifyOutputDirectory(path.join(tmpRoot, 'generated', 'nested'));
    });

    it('allows an ignored directory whose name begins with ".." such as "..cache"', async () => {
      initGitRepo(tmpRoot);
      fs.writeFileSync(path.join(tmpRoot, '.gitignore'), '..cache/\n');
      runGit(tmpRoot, ['add', '.gitignore']);
      runGit(tmpRoot, ['commit', '-m', 'Ignore ..cache dir']);

      // Make repository dirty outside ..cache/.
      fs.writeFileSync(path.join(tmpRoot, 'README.md'), 'dirty working tree\n');

      await verifyOutputDirectory(path.join(tmpRoot, '..cache'));
      await verifyOutputDirectory(path.join(tmpRoot, '..cache', 'out'));
    });

    it('propagates git errors other than "not a git repository"', async () => {
      fs.writeFileSync(path.join(tmpRoot, '.git'), 'invalid-gitfile-format\n');

      let caught: Error | undefined;
      try {
        await verifyOutputDirectory(tmpRoot);
      } catch (err) {
        caught = err as Error;
      }
      expect(caught).to.be.an('error');
      expect(caught?.message).to.match(/invalid gitfile format/i);
    });
  });

  describe('watch mode re-verification', () => {
    it('re-checks output safety before regenerating when working tree changes after first run', async () => {
      initGitRepo(tmpRoot);
      const outDir = path.join(tmpRoot, 'out');
      fs.mkdirSync(outDir);

      let generateCalls = 0;
      const commandStub = {
        log: () => undefined,
        generate: async (
          _asyncapi: string,
          _template: string,
          output: string,
          options: Record<string, any>,
        ) => {
          if (!options.forceWrite && output) {
            await verifyOutputDirectory(output);
          }
          generateCalls += 1;
          fs.writeFileSync(path.join(output, 'generated.txt'), `run ${generateCalls}\n`);
        },
      };

      const options = { forceWrite: false };
      await commandStub.generate('spec.yml', 'tpl', outDir, options);
      expect(generateCalls).to.equal(1);

      const handler = watcherHandler(
        commandStub,
        'spec.yml',
        'tpl',
        outDir,
        options,
        {},
        false,
      );

      let watchErr: unknown;
      try {
        await handler({ 'spec.yml': { eventType: 'changed', path: 'spec.yml' } });
      } catch (err) {
        watchErr = err;
      }
      expect(watchErr).to.be.instanceOf(GeneratorError);
      expect((watchErr as Error).message).to.contain('is in a git repository with unstaged changes.');
      expect(generateCalls).to.equal(1);

      const forcedHandler = watcherHandler(
        commandStub,
        'spec.yml',
        'tpl',
        outDir,
        { forceWrite: true },
        {},
        false,
      );
      await forcedHandler({ 'spec.yml': { eventType: 'changed', path: 'spec.yml' } });
      expect(generateCalls).to.equal(2);
    });
  });
});
