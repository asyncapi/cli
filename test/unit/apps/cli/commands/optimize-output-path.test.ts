import fs from 'fs';
import os from 'os';
import path from 'path';
import { expect, test } from '@oclif/test';
import { expect as chaiExpect } from 'chai';
import { optimizedOutputPath } from '../../../../../src/apps/cli/commands/optimize';

const spec = [
  "asyncapi: '2.6.0'",
  'info:',
  '  title: Demo API',
  "  version: '1.0.0'",
  'channels:',
  '  user/signedup:',
  '    publish:',
  '      message:',
  '        payload:',
  '          type: object',
  '          properties:',
  '            id:',
  '              type: string',
  'components:',
  '  schemas:',
  '    UnusedSchema:',
  '      type: string',
  '',
].join('\n');

// The command line is built when the suite is registered, so the fixture files
// have to exist by then.
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'optimize-new-file-'));
fs.mkdirSync(path.join(tmpDir, 'v1.0'));
fs.writeFileSync(path.join(tmpDir, 'asyncapi'), spec);
fs.writeFileSync(path.join(tmpDir, '.asyncapi'), spec);
fs.writeFileSync(path.join(tmpDir, 'v1.0', 'asyncapi'), spec);

describe('optimizedOutputPath()', () => {
  it('appends _optimized to a plain file name, keeping the extension', () => {
    chaiExpect(optimizedOutputPath('asyncapi.yaml', 'yaml')).to.equal('asyncapi_optimized.yaml');
    chaiExpect(optimizedOutputPath('spec.json', 'json')).to.equal('spec_optimized.json');
  });

  it('keeps a leading ./ instead of treating its dot as an extension', () => {
    // path.format inserts path.sep, so build the expected value with path.sep
    // to keep this green on Windows as well as POSIX.
    chaiExpect(optimizedOutputPath('./asyncapi', 'yaml')).to.equal(`.${path.sep}asyncapi_optimized`);
  });

  it('ignores dots in parent directories', () => {
    chaiExpect(optimizedOutputPath(path.join('v1.0', 'asyncapi'), 'yaml')).to.equal(
      path.join('v1.0', 'asyncapi_optimized')
    );
    chaiExpect(optimizedOutputPath(path.join('v1.0', 'api.yaml'), 'yaml')).to.equal(
      path.join('v1.0', 'api_optimized.yaml')
    );
  });

  it('handles an extensionless file name', () => {
    chaiExpect(optimizedOutputPath('asyncapi', 'yaml')).to.equal('asyncapi_optimized');
  });

  it('appends _optimized after the leading dot of a dotfile', () => {
    chaiExpect(optimizedOutputPath('.asyncapi', 'yaml')).to.equal('.asyncapi_optimized');
  });

  it('handles absolute paths', () => {
    const absoluteSpec = path.join(tmpDir, 'v1.2', 'spec.yaml');
    const absoluteExpected = path.join(tmpDir, 'v1.2', 'spec_optimized.yaml');
    chaiExpect(optimizedOutputPath(absoluteSpec, 'yaml')).to.equal(absoluteExpected);
  });

  it('falls back to optimized-asyncapi when there is no file path', () => {
    chaiExpect(optimizedOutputPath(undefined, 'yaml')).to.equal('optimized-asyncapi.yaml');
    chaiExpect(optimizedOutputPath('', 'json')).to.equal('optimized-asyncapi.json');
  });
});

describe('optimize --output=new-file with unusual file names', () => {
  after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  test
    .stdout()
    .command(['optimize', path.join(tmpDir, 'asyncapi'), '--json', '--output=new-file'])
    .it('writes asyncapi_optimized for an extensionless file name', (ctx) => {
      const result = JSON.parse(ctx.stdout);
      const expected = path.join(tmpDir, 'asyncapi_optimized');
      expect(result.data.output.path).to.equal(expected);
      expect(fs.existsSync(expected)).to.equal(true);
    });

  test
    .stdout()
    .command(['optimize', path.join(tmpDir, '.asyncapi'), '--json', '--output=new-file'])
    .it('writes .asyncapi_optimized for a dotfile', (ctx) => {
      const result = JSON.parse(ctx.stdout);
      const expected = path.join(tmpDir, '.asyncapi_optimized');
      expect(result.data.output.path).to.equal(expected);
      expect(fs.existsSync(expected)).to.equal(true);
    });

  test
    .stdout()
    .command(['optimize', path.join(tmpDir, 'v1.0', 'asyncapi'), '--json', '--output=new-file'])
    .it('keeps a dotted parent directory intact', (ctx) => {
      const result = JSON.parse(ctx.stdout);
      const expected = path.join(tmpDir, 'v1.0', 'asyncapi_optimized');
      expect(result.data.output.path).to.equal(expected);
      expect(fs.existsSync(expected)).to.equal(true);
    });
});
