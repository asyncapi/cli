import archiver, { Archiver } from 'archiver';
import { Response } from 'express';

import { retrieveLangauge } from '@utils/retrieve-language';
import { createTempDirectory, removeTempDirectory } from '@utils/temp-dir';

/**
 * Service wrapping the `archiver` module:
    - easier zip creation
    - adding proper `Content-Type` header
    - easier adding an AsyncAPI document to the archive
    - easier stream finalization
 */
export class ArchiverService {
  public createZip(res?: Response) {
    const zip = archiver('zip', { zlib: { level: 9 } });
    // Prevent an async 'error' event before finalize() or during abort() from crashing the process.
    zip.on('error', () => undefined);
    if (res) {
      zip.pipe(res);
      res.attachment('asyncapi.zip');
    }
    return zip;
  }

  public appendDirectory(archive: Archiver, from: string, to: string) {
    archive.directory(from, to);
  }

  public appendAsyncAPIDocument(
    archive: Archiver,
    asyncapi: string,
    fileName = 'asyncapi',
  ) {
    asyncapi = JSON.stringify(asyncapi);
    const language = retrieveLangauge(asyncapi);
    if (language === 'yaml') {
      archive.append(asyncapi, { name: `${fileName}.yml` });
    } else {
      archive.append(asyncapi, { name: `${fileName}.json` });
    }
  }

  public async finalize(archive: Archiver) {
    await new Promise<void>((resolve, reject) => {
      const cleanup = () => {
        archive.off('end', onEnd);
        archive.off('error', onError);
      };
      const onEnd = () => {
        cleanup();
        resolve();
      };
      const onError = (err: Error) => {
        cleanup();
        reject(err);
      };

      archive.on('end', onEnd);
      archive.on('error', onError);
      try {
        archive.finalize();
      } catch (err) {
        cleanup();
        reject(err);
      }
    });
  }

  public createTempDirectory() {
    return createTempDirectory();
  }

  public removeTempDirectory(tmpDir: string) {
    return removeTempDirectory(tmpDir);
  }
}
