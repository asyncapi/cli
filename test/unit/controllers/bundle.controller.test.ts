import fs from 'node:fs';
import os from 'node:os';
import request from 'supertest';
import { expect } from 'chai';

import './setup.test';
import { App } from '../../../src/apps/api/app';
import { BundleController } from '../../../src/apps/api/controllers/bundle.controller';

function getBundleTempDirs(): string[] {
  return fs
    .readdirSync(os.tmpdir())
    .filter((entry) => entry.startsWith('asyncapi-bundle-'));
}

const validAsyncAPI1 = `
asyncapi: '2.6.0'
info:
  title: Service A
  version: 1.0.0
channels:
  user/signedup:
    subscribe:
      message:
        payload:
          type: object
          properties:
            name:
              type: string
`;

const validAsyncAPI2 = `
asyncapi: '2.6.0'
info:
  title: Service B
  version: 1.0.0
channels:
  user/loggedin:
    subscribe:
      message:
        payload:
          type: object
          properties:
            sessionId:
              type: string
`;

const validBaseAsyncAPI = `
asyncapi: '2.6.0'
info:
  title: Bundled API
  version: 2.0.0
channels: {}
`;

const validV3AsyncAPI = `
asyncapi: '3.0.0'
info:
  title: Service V3
  version: 1.0.0
channels:
  orders:
    address: orders/created
`;

describe('BundleController', () => {
  describe('[POST] /bundle', () => {
    it('should bundle multiple inline AsyncAPI documents without base', async () => {
      const app = new App([new BundleController()]);
      await app.init();
      const cwdBefore = process.cwd();
      const tempDirsBefore = getBundleTempDirs();

      const response = await request(app.getServer())
        .post('/v1/bundle')
        .send({
          asyncapis: [validAsyncAPI1, validAsyncAPI2],
        })
        .expect(200);

      expect(response.body).to.have.property('bundled');
      expect(response.body.bundled).to.have.property('asyncapi', '2.6.0');
      expect(response.body.bundled.channels).to.have.all.keys(
        'user/signedup',
        'user/loggedin',
      );
      expect(process.cwd()).to.equal(cwdBefore);
      expect(getBundleTempDirs()).to.deep.equal(tempDirsBefore);
    });

    it('should bundle object AsyncAPI documents and merge optional base document', async () => {
      const app = new App([new BundleController()]);
      await app.init();

      const response = await request(app.getServer())
        .post('/v1/bundle')
        .send({
          asyncapis: [
            {
              asyncapi: '2.6.0',
              info: { title: 'Part A', version: '1.0.0' },
              channels: {
                'orders/created': {
                  subscribe: { message: { payload: { type: 'object' } } },
                },
              },
            },
            validAsyncAPI2,
          ],
          base: validBaseAsyncAPI,
        })
        .expect(200);

      expect(response.body.bundled.info).to.deep.equal({
        title: 'Bundled API',
        version: '2.0.0',
      });
      expect(response.body.bundled.channels).to.have.all.keys(
        'orders/created',
        'user/loggedin',
      );
    });

    it('should return 422 for empty request body', async () => {
      const app = new App([new BundleController()]);
      await app.init();

      return request(app.getServer())
        .post('/v1/bundle')
        .send({})
        .expect(422);
    });

    it('should return 422 for invalid AsyncAPI documents', async () => {
      const app = new App([new BundleController()]);
      await app.init();

      return request(app.getServer())
        .post('/v1/bundle')
        .send({
          asyncapis: ['invalid content', 'also invalid'],
        })
        .expect(422);
    });

    it('should return 422 for invalid base document and preserve cwd and temp dir', async () => {
      const app = new App([new BundleController()]);
      await app.init();
      const cwdBefore = process.cwd();
      const tempDirsBefore = getBundleTempDirs();

      await request(app.getServer())
        .post('/v1/bundle')
        .send({
          asyncapis: [validAsyncAPI1, validAsyncAPI2],
          base: 'not a valid asyncapi document',
        })
        .expect(422);

      expect(process.cwd()).to.equal(cwdBefore);
      expect(getBundleTempDirs()).to.deep.equal(tempDirsBefore);
    });

    it('should isolate concurrent POST /v1/bundle requests without mutating process.cwd()', async () => {
      const app = new App([new BundleController()]);
      await app.init();
      const cwdBefore = process.cwd();
      const tempDirsBefore = getBundleTempDirs();

      const baseDocA = `
asyncapi: '2.6.0'
info:
  title: Bundled API A
  version: 1.0.0
channels: {}
`;
      const baseDocB = `
asyncapi: '2.6.0'
info:
  title: Bundled API B
  version: 1.0.0
channels: {}
`;

      const [resA, resB] = await Promise.all([
        request(app.getServer())
          .post('/v1/bundle')
          .send({
            asyncapis: [validAsyncAPI1],
            base: baseDocA,
          })
          .expect(200),
        request(app.getServer())
          .post('/v1/bundle')
          .send({
            asyncapis: [validAsyncAPI2],
            base: baseDocB,
          })
          .expect(200),
      ]);

      expect(resA.body.bundled.info.title).to.equal('Bundled API A');
      expect(resA.body.bundled.channels).to.have.all.keys('user/signedup');
      expect(resB.body.bundled.info.title).to.equal('Bundled API B');
      expect(resB.body.bundled.channels).to.have.all.keys('user/loggedin');
      expect(process.cwd()).to.equal(cwdBefore);
      expect(getBundleTempDirs()).to.deep.equal(tempDirsBefore);
    });

    it('should return 400 when asyncapis mix major AsyncAPI versions', async () => {
      const app = new App([new BundleController()]);
      await app.init();
      const tempDirsBefore = getBundleTempDirs();

      const response = await request(app.getServer())
        .post('/v1/bundle')
        .send({
          asyncapis: [validAsyncAPI1, validV3AsyncAPI],
        })
        .expect(400);

      expect(response.body).to.have.property(
        'type',
        'https://api.asyncapi.com/problem/version-mismatch-error',
      );
      expect(getBundleTempDirs()).to.deep.equal(tempDirsBefore);
    });

    it('should return 400 when base document major version differs from asyncapis', async () => {
      const app = new App([new BundleController()]);
      await app.init();
      const tempDirsBefore = getBundleTempDirs();

      const response = await request(app.getServer())
        .post('/v1/bundle')
        .send({
          asyncapis: [validAsyncAPI1, validAsyncAPI2],
          base: validV3AsyncAPI,
        })
        .expect(400);

      expect(response.body).to.have.property(
        'type',
        'https://api.asyncapi.com/problem/version-mismatch-error',
      );
      expect(getBundleTempDirs()).to.deep.equal(tempDirsBefore);
    });
  });
});
