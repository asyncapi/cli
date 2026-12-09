
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import * as fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const GIT_MAX_BUFFER = 10 * 1024 * 1024;

interface GitStatusEntry {
  index: string;
  workingTree: string;
}

interface ExecFileError extends Error {
  code?: number | string;
  stderr?: string;
}

async function runGit(cwd: string, args: string[]): Promise<string> {
  const { stdout } = await execFileAsync('git', ['-C', cwd, ...args], {
    encoding: 'utf8',
    maxBuffer: GIT_MAX_BUFFER,
    env: {
      ...process.env,
      LC_MESSAGES: 'C',
    },
  });
  return stdout;
}

async function getGitRepoRoot(dir: string): Promise<string | undefined> {
  try {
    const topLevel = await runGit(dir, ['rev-parse', '--show-toplevel']);
    return topLevel.trim();
  } catch (error) {
    const execError = error as ExecFileError;
    const errorOutput = `${execError.stderr ?? ''}\n${execError.message}`;

    if (
      execError.code === 'ENOENT' ||
      (execError.code === 128 &&
  (/not a git repository \(or any/i).test(errorOutput))
    ) {
      return undefined;
    }

    throw error;
  }
}

function escapesRepository(relativePath: string): boolean {
  return (
    !relativePath ||
    relativePath === '.' ||
    relativePath === '..' ||
    relativePath.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relativePath)
  );
}

async function isGitIgnored(repoRoot: string, targetDir: string): Promise<boolean> {
  const relativePath = path.relative(repoRoot, targetDir);
  if (escapesRepository(relativePath)) {
    return false;
  }

  const posixPath = relativePath.split(path.sep).join('/');
  try {
    await runGit(repoRoot, ['check-ignore', '--', posixPath]);
    return true;
  } catch (error) {
    const execError = error as ExecFileError;
    if (execError.code === 1) {
      return false;
    }
    throw error;
  }
}

function parsePorcelainZ(output: string): GitStatusEntry[] {
  const entries: GitStatusEntry[] = [];
  let cursor = 0;

  while (cursor < output.length) {
    const nulIndex = output.indexOf('\0', cursor);
    if (nulIndex === -1) {
      break;
    }

    const record = output.slice(cursor, nulIndex);
    cursor = nulIndex + 1;

    if (record.length < 3) {
      continue;
    }

    const index = record.charAt(0);
    const workingTree = record.charAt(1);
    entries.push({ index, workingTree });

    // Porcelain -z appends an extra NUL-terminated original path for renames and copies.
    if (index === 'R' || index === 'C' || workingTree === 'R' || workingTree === 'C') {
      const origNul = output.indexOf('\0', cursor);
      if (origNul === -1) {
        break;
      }
      cursor = origNul + 1;
    }
  }

  return entries;
}

/**
 * Verifies that writing generated files into `dir` will not overwrite
 * uncommitted Git changes or files in a non-empty non-Git directory.
 */
export async function verifyOutputDirectory(dir: string): Promise<void> {
  const resolvedDir = path.resolve(dir);
  const existedBefore = existsSync(resolvedDir);
  await fs.mkdir(resolvedDir, { recursive: true });

  try {
    const realDir = await fs.realpath(resolvedDir);
    const repoRoot = await getGitRepoRoot(realDir);

    if (repoRoot) {
      const realRoot = await fs.realpath(path.resolve(repoRoot));
      if (await isGitIgnored(realRoot, realDir)) {
        return;
      }

      const statusOutput = await runGit(realRoot, ['status', '--porcelain=v1', '-z']);
      const entries = parsePorcelainZ(statusOutput);
      const hasUnsafeChanges = entries.some(
        ({ index, workingTree }) =>
          (index === '?' && workingTree === '?') ||
          (workingTree !== ' ' && workingTree !== '?'),
      );

      if (hasUnsafeChanges) {
        throw new Error(
          `"${dir}" is in a git repository with unstaged changes. Please commit your changes before proceeding or add proper directory to .gitignore file. You can also use the --force-write flag to skip this rule (not recommended).`,
        );
      }
      return;
    }

    const entries = await fs.readdir(resolvedDir);
    if (entries.length !== 0) {
      throw new Error(
        `"${dir}" is not an empty directory. You might override your work. To skip this rule, please make your code a git repository or use the --force-write flag (not recommended).`,
      );
    }
  } catch (error) {
    if (!existedBefore) {
      await fs.rmdir(resolvedDir).catch(() => undefined);
    }
    throw error;
  }
}
