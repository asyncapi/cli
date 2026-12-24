// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference path="../../../src/domains/services/module.d.ts" />
import request from 'supertest';
import sinon from 'sinon';

import './setup.test';
import { App } from '../../../src/apps/api/app';
import { ProblemException } from '../../../src/apps/api/exceptions/problem.exception';
import { GenerateController } from '../../../src/apps/api/controllers/generate.controller';

describe('GenerateController', () => {
  describe('[POST] /generate', () => {
    it('should return a zip archive when template generation succeeds', async () => {
      const app = new App([new GenerateController()], 0);
      await app.init();

      await request(app.getServer())
        .post('/v1/generate')
        .send({
          asyncapi: {
            asyncapi: '2.6.0',
            info: {
              title: 'Test API',
              version: '1.0.0',
            },
            channels: {},
          },
          template: '@asyncapi/minimaltemplate',
          parameters: {},
        })
        .expect(200)
        .expect('Content-Type', /application\/zip/)
        .expect('Content-Disposition', /asyncapi\.zip/);
    });

    it('should return JSON ProblemDetails without zip headers when generation fails', async () => {
      const app = new App([new GenerateController()], 0);
      await app.init();

      await request(app.getServer())
        .post('/v1/generate')
        .send({
          asyncapi: {
            asyncapi: '3.0.0',
            info: {
              title: 'Test API',
              version: '1.0.0',
            },
            channels: {},
          },
          template: '@asyncapi/minimaltemplate',
          parameters: {},
        })
        .expect(500)
        .expect('Content-Type', /application\/json/)
        .expect((res) => {
          if (res.headers['content-disposition']) {
            throw new Error(`Expected no Content-Disposition header on error, got ${res.headers['content-disposition']}`);
          }
          if (res.body.type !== ProblemException.createType('generation-error')) {
            throw new Error(`Expected generation-error type, got ${res.body.type}`);
          }
        });
    });

    it('should return 422 ProblemDetails for invalid request body', async () => {
      const app = new App([new GenerateController()], 0);
      await app.init();

      await request(app.getServer())
        .post('/v1/generate')
        .send({
          template: '@asyncapi/minimaltemplate',
        })
        .expect(422)
        .expect((res) => {
          if (res.body.type !== ProblemException.createType('invalid-request-body')) {
            throw new Error(`Expected invalid-request-body error type, got ${res.body.type}`);
          }
        });
    });

    it('should strip zip headers and handle zip abort error events safely when archiving fails before headers flush', async () => {
      const controller = new GenerateController();
      sinon.stub((controller as any).generatorService, 'generate').resolves({ success: true });
      const origCreateZip = (controller as any).archiverService.createZip.bind((controller as any).archiverService);
      let createdZip: any;
      sinon.stub((controller as any).archiverService, 'createZip').callsFake((...args: any[]) => {
        createdZip = origCreateZip(...args);
        const origAbort = createdZip.abort.bind(createdZip);
        createdZip.abort = () => {
          const result = origAbort();
          createdZip.emit('error', new Error('abort stream error'));
          return result;
        };
        return createdZip;
      });
      sinon.stub((controller as any).archiverService, 'appendDirectory').throws(new Error('zip pack failure'));

      const app = new App([controller], 0);
      await app.init();

      try {
        await request(app.getServer())
          .post('/v1/generate')
          .send({
            asyncapi: {
              asyncapi: '2.6.0',
              info: {
                title: 'Test API',
                version: '1.0.0',
              },
              channels: {},
            },
            template: '@asyncapi/minimaltemplate',
            parameters: {},
          })
          .expect(500)
          .expect('Content-Type', /application\/json/)
          .expect((res) => {
            if (res.headers['content-disposition']) {
              throw new Error(`Expected no Content-Disposition header on archive error, got ${res.headers['content-disposition']}`);
            }
            if (res.body.type !== ProblemException.createType('internal-server-error')) {
              throw new Error(`Expected internal-server-error type, got ${res.body.type}`);
            }
          });
      } finally {
        sinon.restore();
      }
    });
  });
});
