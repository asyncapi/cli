import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@oclif/test';

function runGit(cwd: string, args: string[]): string {
  return execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8' });
}

function initDirtyPartiallyStagedRepo(rootDir: string): void {
  runGit(rootDir, ['init']);
  runGit(rootDir, ['config', 'user.email', 'test@asyncapi.io']);
  runGit(rootDir, ['config', 'user.name', 'AsyncAPI Test']);

  const trackedFile = path.join(rootDir, 'tracked.txt');
  fs.writeFileSync(trackedFile, 'initial\n');
  runGit(rootDir, ['add', 'tracked.txt']);
  runGit(rootDir, ['commit', '-m', 'Initial commit']);

  // Stage an edit, then modify the same file again (MM: partially staged).
  fs.writeFileSync(trackedFile, 'staged\n');
  runGit(rootDir, ['add', 'tracked.txt']);
  fs.writeFileSync(trackedFile, 'staged\nunstaged\n');
}

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'asyncapi-cli-gen-safety-'));
const partialRepo = path.join(tmpRoot, 'partial-repo');
const ignoredRepo = path.join(tmpRoot, 'ignored-repo');
const nonEmptyDir = path.join(tmpRoot, 'non-empty');

fs.mkdirSync(partialRepo);
initDirtyPartiallyStagedRepo(partialRepo);

fs.mkdirSync(ignoredRepo);
runGit(ignoredRepo, ['init']);
runGit(ignoredRepo, ['config', 'user.email', 'test@asyncapi.io']);
runGit(ignoredRepo, ['config', 'user.name', 'AsyncAPI Test']);
fs.writeFileSync(path.join(ignoredRepo, '.gitignore'), 'out/\n');
fs.writeFileSync(path.join(ignoredRepo, 'README.md'), 'init\n');
runGit(ignoredRepo, ['add', '.gitignore', 'README.md']);
runGit(ignoredRepo, ['commit', '-m', 'Init']);
fs.writeFileSync(path.join(ignoredRepo, 'README.md'), 'dirty outside out/\n');

fs.mkdirSync(nonEmptyDir);
fs.writeFileSync(path.join(nonEmptyDir, 'existing.txt'), 'keep');

describe('generate commands output directory safety', () => {
  after(() => {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  test
    .stdout()
    .command([
      'generate:fromTemplate',
      './test/fixtures/specification.yml',
      '@asyncapi/minimaltemplate',
      `--output=${partialRepo}`,
      '--json',
    ])
    .it('blocks generate:fromTemplate on partially staged git repo with GENERATION_OUTPUT_UNSAFE', (ctx) => {
      const result = JSON.parse(ctx.stdout);
      expect(result.status).to.equal('error');
      expect(result.errors[0].code).to.equal('GENERATION_OUTPUT_UNSAFE');
      expect(process.exitCode).to.equal(25);
    });

  test
    .stdout()
    .command([
      'generate:client',
      'javascript',
      './test/fixtures/specification-v3.yml',
      '-pserver=default',
      `--output=${partialRepo}`,
      '--json',
    ])
    .it('blocks generate:client on partially staged git repo with GENERATION_OUTPUT_UNSAFE', (ctx) => {
      const result = JSON.parse(ctx.stdout);
      expect(result.status).to.equal('error');
      expect(result.errors[0].code).to.equal('GENERATION_OUTPUT_UNSAFE');
      expect(process.exitCode).to.equal(25);
    });

  test
    .stdout()
    .command([
      'generate:client',
      'javascript',
      './test/fixtures/specification-v3.yml',
      '-pserver=default',
      `--output=${nonEmptyDir}`,
      '--json',
    ])
    .it('blocks generate:client on non-empty non-git directory with GENERATION_OUTPUT_UNSAFE', (ctx) => {
      const result = JSON.parse(ctx.stdout);
      expect(result.status).to.equal('error');
      expect(result.errors[0].code).to.equal('GENERATION_OUTPUT_UNSAFE');
      expect(process.exitCode).to.equal(25);
    });

  test
    .stdout()
    .command([
      'generate:fromTemplate',
      './test/fixtures/specification.yml',
      '@asyncapi/minimaltemplate',
      `--output=${path.join(ignoredRepo, 'out')}`,
      '--json',
    ])
    .it('allows generate:fromTemplate into a gitignored output directory even when repo is dirty', (ctx) => {
      const result = JSON.parse(ctx.stdout);
      expect(result.status).to.equal('success');
      expect(result.data.generatedFiles.length).to.be.greaterThan(0);
    });
});
