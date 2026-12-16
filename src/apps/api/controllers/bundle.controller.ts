import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { NextFunction, Request, Response, Router } from 'express';
import bundler from '@asyncapi/bundler';

import { validationMiddleware } from '../middlewares/validation.middleware';

import { ProblemException } from '../exceptions/problem.exception';
import { Controller } from '@/interfaces';

function serializeBundleInput(doc: unknown): string {
  return typeof doc === 'string' ? doc : JSON.stringify(doc, null, 2);
}

async function cleanupTempDir(tmpDir: string | undefined): Promise<void> {
  if (tmpDir) {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

export class BundleController implements Controller {
  public basepath = '/bundle';

  private async bundle(req: Request, res: Response, next: NextFunction) {
    const asyncapis: Array<unknown> = req.body.asyncapis;
    const base: unknown = req.body.base;

    if (!Array.isArray(asyncapis) || asyncapis.length === 0) {
      return next(
        new ProblemException({
          type: 'invalid-request-body',
          title: 'Invalid Request Body',
          status: 422,
          detail: 'The "asyncapis" field must be a non-empty array of AsyncAPI documents.',
        }),
      );
    }

    let tmpDir: string | undefined;
    try {
      tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'asyncapi-bundle-'));
      const fileNames: string[] = [];

      for (const [index, doc] of asyncapis.entries()) {
        const fileName = `doc-${index}.yaml`;
        await fs.writeFile(
          path.join(tmpDir, fileName),
          serializeBundleInput(doc),
          'utf8',
        );
        fileNames.push(fileName);
      }

      let baseFileName: string | undefined;
      if (base !== undefined) {
        baseFileName = 'base.yaml';
        await fs.writeFile(
          path.join(tmpDir, baseFileName),
          serializeBundleInput(base),
          'utf8',
        );
      }

      const document = await bundler(fileNames, {
        baseDir: tmpDir,
        ...(baseFileName ? { base: baseFileName } : {}),
      });
      const bundled = document.json();
      await cleanupTempDir(tmpDir);
      tmpDir = undefined;
      res.status(200).json({ bundled });
    } catch (err) {
      await cleanupTempDir(tmpDir);
      tmpDir = undefined;
      return next(
        new ProblemException({
          type: 'internal-bundler-error',
          title: 'Internal Bundler error',
          status: 500,
          detail: (err as Error).message,
        }),
      );
    } finally {
      await cleanupTempDir(tmpDir);
    }
  }

  public async boot(): Promise<Router> {
    const router = Router();

    router.post(
      this.basepath,
      await validationMiddleware({
        path: this.basepath,
        method: 'post',
        documents: ['asyncapis', 'base'],
      }),
      this.bundle.bind(this),
    );

    return router;
  }
}
