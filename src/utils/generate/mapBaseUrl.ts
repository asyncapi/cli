import * as fs from 'fs';
import * as path from 'path';
import { IMapBaseUrlToFlag } from '../../domains/models/generate/Flags';
import { ApplicationError } from '@errors/application-error';
import { CLI_ERROR_CODES } from '@errors/error-codes';

const MAX_SYMLINK_HOPS = 40;

function openFileError(localpath: string, cause: unknown): ApplicationError {
  return new ApplicationError(
    CLI_ERROR_CODES.GENERATED_REFERENCE_READ_FAILED,
    `Error opening file "${localpath}"`,
    { cause, details: { path: localpath } },
  );
}

function outsideBaseFolderError(
  fileUrl: string,
  baseUrl: string,
  localpath: string,
): ApplicationError {
  return new ApplicationError(
    CLI_ERROR_CODES.GENERATED_REFERENCE_READ_FAILED,
    `Mapped reference "${fileUrl}" resolves outside base folder "${localpath}"`,
    { details: { url: fileUrl, baseUrl, path: localpath } },
  );
}

function stripWindowsExtendedPrefix(filePath: string): string {
  return process.platform === 'win32' && filePath.startsWith('\\\\?\\')
    ? filePath.slice(4)
    : filePath;
}

function isWithinDirectory(targetPath: string, baseDir: string): boolean {
  const relative = path.relative(baseDir, targetPath);
  return (
    relative === '' ||
    (!relative.startsWith(`..${path.sep}`) &&
      relative !== '..' &&
      !path.isAbsolute(relative))
  );
}

function hasErrorCode(err: unknown, code: string): boolean {
  return Boolean(
    err &&
      typeof err === 'object' &&
      'code' in err &&
      (err as { code?: unknown }).code === code,
  );
}

async function resolveSymlinkChain(
  linkPath: string,
  realBase: string,
  fileUrl: string,
  baseUrl: string,
  localpath: string,
): Promise<string> {
  let current = linkPath;
  for (let hop = 0; hop < MAX_SYMLINK_HOPS; hop++) {
    let stats: fs.Stats;
    try {
      stats = await fs.promises.lstat(current);
    } catch (err) {
      if (hasErrorCode(err, 'ENOENT') || hasErrorCode(err, 'ENOTDIR')) {
        return current;
      }
      throw openFileError(localpath, err);
    }

    if (!stats.isSymbolicLink()) {
      return current;
    }

    const rawTarget = stripWindowsExtendedPrefix(
      await fs.promises.readlink(current),
    );
    const nextPath = path.resolve(path.dirname(current), rawTarget);
    if (!isWithinDirectory(nextPath, realBase)) {
      throw outsideBaseFolderError(fileUrl, baseUrl, localpath);
    }
    current = nextPath;
  }

  throw openFileError(
    localpath,
    new Error(`Too many symbolic link levels resolving "${linkPath}"`),
  );
}

async function walkRawSegments(
  suffix: string,
  realBase: string,
  fileUrl: string,
  normalizedBaseUrl: string,
  localpath: string,
): Promise<string> {
  // Walk raw segments before `..` collapses lexically so every intermediate
  // symlink/junction hop (including relay chains and dangling links) stays inside realBase.
  const rawSegments = suffix.split(/[\\/]+/).filter(Boolean);
  let current = realBase;
  for (const segment of rawSegments) {
    if (segment === '.') {
      continue;
    }
    if (segment === '..') {
      current = path.dirname(current);
      if (!isWithinDirectory(current, realBase)) {
        throw outsideBaseFolderError(fileUrl, normalizedBaseUrl, localpath);
      }
      continue;
    }

    current = await resolveSymlinkChain(
      path.join(current, segment),
      realBase,
      fileUrl,
      normalizedBaseUrl,
      localpath,
    );
  }
  return current;
}

async function resolveContainedPath(
  fileUrl: string,
  normalizedBaseUrl: string,
  baseDir: string,
): Promise<{ localpath: string; targetPath: string }> {
  const isMappedUrl =
    fileUrl === normalizedBaseUrl || fileUrl.startsWith(`${normalizedBaseUrl}/`);
  if (!isMappedUrl) {
    throw outsideBaseFolderError(fileUrl, normalizedBaseUrl, fileUrl);
  }

  const suffix = fileUrl.slice(normalizedBaseUrl.length);
  const localpath = `${baseDir}${suffix}`;
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(localpath);

  if (!isWithinDirectory(resolvedTarget, resolvedBase)) {
    throw outsideBaseFolderError(fileUrl, normalizedBaseUrl, localpath);
  }

  let realBase: string;
  try {
    realBase = await fs.promises.realpath(resolvedBase);
  } catch (err) {
    throw openFileError(localpath, err);
  }

  const current = await walkRawSegments(
    suffix,
    realBase,
    fileUrl,
    normalizedBaseUrl,
    localpath,
  );

  try {
    const realTarget = await fs.promises.realpath(current);
    if (!isWithinDirectory(realTarget, realBase)) {
      throw outsideBaseFolderError(fileUrl, normalizedBaseUrl, localpath);
    }
    return { localpath, targetPath: realTarget };
  } catch (err) {
    if (hasErrorCode(err, 'ENOENT') || hasErrorCode(err, 'ENOTDIR')) {
      throw openFileError(localpath, err);
    }
    throw err;
  }
}

export function getMapBaseUrlToFolderResolver(urlToFolder: IMapBaseUrlToFlag) {
  const normalizedBaseUrl = urlToFolder.url.replace(/\/+$/, '');
  const baseDir = urlToFolder.folder;

  return {
    order: 1,
    canRead() {
      return true;
    },
    async read(file: any) {
      const fileUrl = String(file.url);
      const { localpath, targetPath } = await resolveContainedPath(
        fileUrl,
        normalizedBaseUrl,
        baseDir,
      );
      try {
        return await fs.promises.readFile(targetPath);
      } catch (err) {
        throw openFileError(localpath, err);
      }
    },
  };
}
