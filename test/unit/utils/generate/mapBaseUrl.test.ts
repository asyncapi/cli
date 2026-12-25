import { expect } from 'chai';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { getMapBaseUrlToFolderResolver } from '../../../../src/utils/generate/mapBaseUrl';
import { ApplicationError } from '../../../../src/errors/application-error';

describe('getMapBaseUrlToFolderResolver()', () => {
  const folder = path.join(os.tmpdir(), 'asyncapi-map-base-url-missing');
  const resolver = getMapBaseUrlToFolderResolver({ url: 'https://example.com/schemas', folder });

  it('rejects with GENERATED_REFERENCE_READ_FAILED when the mapped file cannot be read', async () => {
    try {
      await resolver.read({ url: 'https://example.com/schemas/missing.json' });
      expect.fail('should have rejected');
    } catch (e: any) {
      expect(e).to.be.instanceOf(ApplicationError);
      expect(e.code).to.equal('GENERATED_REFERENCE_READ_FAILED');
      expect(e.exitCode).to.equal(27);
      expect(e.message).to.equal(`Error opening file "${folder}/missing.json"`);
      expect(e.cause.code).to.equal('ENOENT');
    }
  });

  it('resolves file contents when the mapped file exists', async () => {
    const localResolver = getMapBaseUrlToFolderResolver({
      url: 'https://example.com/fixtures',
      folder: path.resolve('test/fixtures'),
    });
    const data = await localResolver.read({ url: 'https://example.com/fixtures/specification.yml' });
    expect(String(data)).to.include('asyncapi');
  });

  describe('path containment and symlink guards', () => {
    let tmpDir: string;
    let baseDir: string;
    let outsideDir: string;
    let siblingDir: string;
    let containmentResolver: ReturnType<typeof getMapBaseUrlToFolderResolver>;

    beforeEach(() => {
      tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'asyncapi-map-base-url-guard-'));
      baseDir = path.join(tmpDir, 'schemas');
      outsideDir = path.join(tmpDir, 'outside');
      siblingDir = path.join(tmpDir, 'schemas-sibling');
      fs.mkdirSync(baseDir);
      fs.mkdirSync(outsideDir);
      fs.mkdirSync(siblingDir);
      fs.writeFileSync(path.join(tmpDir, 'parent-secret.json'), '{"secret":"parent"}');
      fs.writeFileSync(path.join(outsideDir, 'secret.json'), '{"secret":"outside"}');
      fs.writeFileSync(path.join(siblingDir, 'sib.json'), '{"secret":"sibling"}');
      fs.writeFileSync(path.join(baseDir, 'valid.json'), '{"ok":true}');
      containmentResolver = getMapBaseUrlToFolderResolver({
        url: 'https://example.com/schemas',
        folder: baseDir,
      });
    });

    afterEach(() => {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    async function expectOutsideError(url: string) {
      try {
        await containmentResolver.read({ url });
        expect.fail(`expected ${url} to be rejected`);
      } catch (e: any) {
        expect(e).to.be.instanceOf(ApplicationError);
        expect(e.code).to.equal('GENERATED_REFERENCE_READ_FAILED');
        expect(e.message).to.include('resolves outside base folder');
      }
    }

    it('rejects parent-directory traversal (../)', async () => {
      await expectOutsideError('https://example.com/schemas/../parent-secret.json');
    });

    it('rejects sibling directory prefix collision via ../', async () => {
      await expectOutsideError('https://example.com/schemas/../schemas-sibling/sib.json');
    });

    it('rejects URLs that only share a string prefix with baseUrl', async () => {
      await expectOutsideError('https://example.com/schemas-sibling/sib.json');
    });

    it('rejects Windows-style backslash traversal segments', async function (this: Mocha.Context) {
      if (process.platform !== 'win32') {
        this.skip();
      }
      await expectOutsideError('https://example.com/schemas/..\\parent-secret.json');
    });

    it('rejects symlink or junction escaping outside baseDir', async () => {
      const linkPath = path.join(baseDir, 'link-out');
      fs.symlinkSync(outsideDir, linkPath, process.platform === 'win32' ? 'junction' : 'dir');
      await expectOutsideError('https://example.com/schemas/link-out/secret.json');
    });

    it('rejects link/../valid.json when the link escapes baseDir', async () => {
      const linkPath = path.join(baseDir, 'escape-dir');
      fs.symlinkSync(outsideDir, linkPath, process.platform === 'win32' ? 'junction' : 'dir');
      await expectOutsideError('https://example.com/schemas/escape-dir/../schemas/valid.json');
    });

    it('rejects dangling symlink pointing outside baseDir', async function (this: Mocha.Context) {
      const missingOutside = path.join(outsideDir, 'does-not-exist.json');
      const danglingLink = path.join(baseDir, 'dangling.json');
      try {
        fs.symlinkSync(missingOutside, danglingLink, 'file');
      } catch (err: any) {
        if (process.platform === 'win32' && (err.code === 'EPERM' || err.code === 'EACCES')) {
          this.skip();
        }
        throw err;
      }
      await expectOutsideError('https://example.com/schemas/dangling.json');
    });

    it('rejects dangling directory symlink or junction pointing outside baseDir', async () => {
      const tempOutside = path.join(tmpDir, 'removed-outside');
      fs.mkdirSync(tempOutside);
      const danglingDir = path.join(baseDir, 'dangling-dir');
      fs.symlinkSync(tempOutside, danglingDir, process.platform === 'win32' ? 'junction' : 'dir');
      fs.rmSync(tempOutside, { recursive: true, force: true });
      await expectOutsideError('https://example.com/schemas/dangling-dir/missing.json');
    });

    it('allows legitimate files inside a subdirectory within baseDir', async () => {
      const nestedDir = path.join(baseDir, 'nested');
      fs.mkdirSync(nestedDir);
      fs.writeFileSync(path.join(nestedDir, 'ok.json'), '{"nested":true}');
      const data = await containmentResolver.read({
        url: 'https://example.com/schemas/nested/ok.json',
      });
      expect(String(data)).to.equal('{"nested":true}');
    });

    it('allows legitimate in-bounds directory symlink or junction', async () => {
      const realDir = path.join(baseDir, 'real');
      fs.mkdirSync(realDir);
      fs.writeFileSync(path.join(realDir, 'ok.json'), '{"linked":true}');
      fs.symlinkSync(
        realDir,
        path.join(baseDir, 'alias'),
        process.platform === 'win32' ? 'junction' : 'dir',
      );
      const data = await containmentResolver.read({
        url: 'https://example.com/schemas/alias/ok.json',
      });
      expect(String(data)).to.equal('{"linked":true}');
    });
  });
});
