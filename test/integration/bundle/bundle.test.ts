import { expect, test } from '@oclif/test';
import { Parser } from '@asyncapi/parser';
import fs from 'fs';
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

  test
    .stdout()
    .command([
      'bundle', './packages/bundler/tests/v3-external-refs/main.yaml',
      '--output=test/integration/bundle/final-v3-external-refs.yaml',
    ])
    .it('should produce a parser-valid v3 bundle when operations and channels come from external files', async (ctx) => {
      const outputFile = './test/integration/bundle/final-v3-external-refs.yaml';
      try {
        expect(ctx.stdout).to.contain(`Check out your shiny new bundled files at ${outputFile.slice(2)}\n`);
        const bundledYaml = fs.readFileSync(path.resolve(outputFile), { encoding: 'utf-8' });
        const parser = new Parser();
        const { document, diagnostics } = await parser.parse(bundledYaml);
        const errors = diagnostics.filter((d) => d.severity === 0);
        expect(document).to.not.equal(undefined);
        expect(errors).to.have.lengthOf(0);
      } finally {
        fileCleanup(outputFile);
      }
    });
});

