import { expect, test } from '@oclif/test';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileCleanup } from '../../helpers/index';

const spec = fs.readFileSync('./test/integration/bundle/final-asyncapi.yaml', {encoding: 'utf-8'});

function validateGeneratedSpec(filePath: string, spec: string) {
  const generatedSPec = fs.readFileSync(path.resolve(filePath), { encoding: 'utf-8' });
  return generatedSPec === spec;
}

describe('bundle', () => {
  describe('bundle successful', () => {
    test
      .stdout()
      .command([
        'bundle', './test/integration/bundle/first-asyncapi.yaml',
        '--output=./test/integration/bundle/final.yaml',
      ])
      .it('should successfully bundle specification', (ctx, done) => {
        expect(ctx.stdout).to.contain(
          'Check out your shiny new bundled files at ./test/integration/bundle/final.yaml'
        );
        fileCleanup('./test/integration/bundle/final.yaml');
        done();
      });
  });

  describe('bundle into json file', () => {
    test
      .stdout()
      .command([
        'bundle', './test/integration/bundle/first-asyncapi.yaml',
        '--output=./test/integration/bundle/final.json'
      ])
      .it('should successfully bundle specification into json file', (ctx, done) => {
        expect(ctx.stdout).to.contain(
          'Check out your shiny new bundled files at ./test/integration/bundle/final.json'
        );
        fileCleanup('./test/integration/bundle/final.json');
        done();
      });
  });

  describe('when file path is wrong', () => {
    test
      .stderr()
      .command([
        'bundle', './test/integration/bundle/asyncapi.yml'
      ])
      .it('should throw error message if the file path is wrong', (ctx, done) => {
        expect(ctx.stderr).to.contain('Error: ENOENT: no such file or directory');
        done();
      });
  });

  describe('with custom reference', () => {
    test
      .stdout()
      .command([
        'bundle', './test/integration/bundle/first-asyncapi.yaml', './test/integration/bundle/feature.yaml', '--output=test/integration/bundle/final.yaml'
      ])
      .it('should be able to bundle multiple specs along with custom reference', (ctx, done) => {
        expect(ctx.stdout).to.contain('Check out your shiny new bundled files at test/integration/bundle/final.yaml\n');
        expect(validateGeneratedSpec('test/integration/bundle/final.yaml', spec));
        fileCleanup('./test/integration/bundle/final.yaml');
        done();
      });
  });

  describe('with base file', () => {
    test
      .stdout()
      .command([
        'bundle', './test/integration/bundle/first-asyncapi.yaml', './test/integration/bundle/feature.yaml', '--output=test/integration/bundle/final.yaml', '--base=./test/integration/bundle/first-asyncapi.yaml'
      ])
      .it('should be able to bundle correctly with overwriting base file', (ctx, done) => {
        expect(ctx.stdout).to.contain('Check out your shiny new bundled files at test/integration/bundle/final.yaml\n');
        expect(validateGeneratedSpec('test/integration/bundle/final-asyncapi.yaml', spec));
        fileCleanup('./test/integration/bundle/final.yaml');
        done();
      });
  });

  describe('when output parent directory does not exist', () => {
    const tmpDir = path.join(os.tmpdir(), `asyncapi-bundle-nested-${process.pid}-${Date.now()}`);
    const nestedOutput = path.join(tmpDir, 'nested', 'dir', 'output.yaml');

    beforeEach(() => {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    afterEach(() => {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    test
      .stdout()
      .command([
        'bundle', './test/integration/bundle/first-asyncapi.yaml',
        `--output=${nestedOutput}`,
      ])
      .it('should create missing parent directories and write bundled output', (ctx) => {
        expect(ctx.stdout).to.contain(
          `Check out your shiny new bundled files at ${nestedOutput}`
        );
        expect(fs.existsSync(nestedOutput)).to.equal(true);
        const content = fs.readFileSync(nestedOutput, { encoding: 'utf-8' });
        expect(content).to.contain('asyncapi: 2.6.0');
        expect(content).to.contain('title: Account Service');
      });
  });
});

describe('bundle, with spec v3', () => {
  test
    .stdout()
    .command([
      'bundle', './test/integration/bundle/first-asyncapiv3.yaml',
      '--output=test/integration/bundle/final.yaml',
    ]).it('should be able to bundle v3 spec correctly', (ctx, done) => {
      expect(ctx.stdout).to.contain('Check out your shiny new bundled files at test/integration/bundle/final.yaml\n');
      fileCleanup('./test/integration/bundle/final.yaml');
      done();
    });
});

