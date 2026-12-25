import { Args, Flags } from '@oclif/core';
import Command from '@cli/internal/base';
import { blueBright } from 'picocolors';
import { ConfigService, AuthEntry } from '@/domains/services/config.service';
import { ApplicationError } from '@errors/application-error';
import { CLI_ERROR_CODES } from '@errors/error-codes';
import { homedir } from 'node:os';
import { join } from 'node:path';

// Header names that must never be assigned onto a plain object: assigning
// `__proto__` mutates the prototype instead of creating an own property, and
// `constructor` / `prototype` shadow inherited members.
const FORBIDDEN_HEADER_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Parse `--header key=value` entries into an object. Split on the first '='
 * only, so values containing '=' (cookies, Base64 padding, ...) are preserved
 * intact. Entries with an empty key, an empty value, or a forbidden
 * prototype key are rejected with a warning instead of being persisted.
 */
function parseHeaders(
  headerEntries: string[] | undefined,
  warn: (message: string) => void,
): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const headerEntry of headerEntries ?? []) {
    const separatorIndex = headerEntry.indexOf('=');
    const key = separatorIndex === -1 ? '' : headerEntry.slice(0, separatorIndex).trim();
    const value = separatorIndex === -1 ? '' : headerEntry.slice(separatorIndex + 1).trim();
    if (key && value && !FORBIDDEN_HEADER_KEYS.has(key.toLowerCase())) {
      headers[key] = value;
    } else {
      warn(`⚠️ Ignored invalid header format: ${headerEntry}`);
    }
  }
  return headers;
}

export default class AuthAdd extends Command {
  static readonly description =
    'Add an authentication config for resolving $ref files requiring HTTP Authorization.';

  static readonly args = {
    pattern: Args.string({
      required: true,
      description:
        'Glob pattern for matching protected URLs (e.g. github.com/org/repo/**/*.*)',
    }),
    token: Args.string({
      required: true,
      description:
        'Authentication token or environment variable reference (prefix with $, e.g. $GITHUB_TOKEN)',
    }),
  };

  static readonly flags = {
    'auth-type': Flags.string({
      char: 'a',
      description: 'Authentication type (default is "Bearer")',
    }),
    header: Flags.string({
      char: 'h',
      description:
        'Additional header in key=value format; can be used multiple times',
      multiple: true,
    }),
  };

  async run() {
    const { args, flags } = await this.parse(AuthAdd);

    const envVarMatch = args.token.match(/^\$(?:\{([A-Za-z_][A-Za-z0-9_]*)\}|([A-Za-z_][A-Za-z0-9_]*))$/);
    if (args.token.startsWith('$') && !envVarMatch) {
      throw new ApplicationError(
        CLI_ERROR_CODES.CLI_FLAG_VALUE_INVALID,
        `❌ Invalid environment variable reference: ${args.token}. Use $VAR or \${VAR} with a valid variable name.`,
      );
    }
    const isEnvVar = envVarMatch !== null;
    const tokenValue = isEnvVar ? (envVarMatch[1] || envVarMatch[2]) : args.token;

    const headers = parseHeaders(flags.header, (message) => this.warn(message));

    const entry: AuthEntry = {
      pattern: args.pattern,
      token: tokenValue,
      tokenSource: isEnvVar ? 'environment' : 'literal',
      authType: flags['auth-type'] || 'Bearer',
      headers: Object.keys(headers).length ? headers : undefined,
    };

    try {
      await ConfigService.addAuthEntry(entry);
      this.log(
        `✅ Auth config added for ${blueBright(args.pattern)} using ${
          isEnvVar ? `env var (${tokenValue})` : 'raw token'
        } with auth type ${blueBright(entry.authType || 'Bearer')}`
      );
      if (entry.headers) {
        this.log(`Headers: ${JSON.stringify(entry.headers, null, 2)}`);
      }
      return this.result('Authentication config added.', {
        pattern: args.pattern,
        authType: entry.authType || 'Bearer',
        tokenSource: isEnvVar ? 'environment' : 'literal',
        headers: entry.headers || {},
        configPath: join(homedir(), '.asyncapi', 'config.json'),
        warnings: [],
      });
    } catch (err) {
      throw new ApplicationError(
        CLI_ERROR_CODES.CONFIG_WRITE_FAILED,
        `❌ Failed to add auth config: ${(err as Error).message}`,
        { cause: err },
      );
    }
  }
}
