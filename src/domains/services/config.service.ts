import path from 'path';
import os from 'os';
import { promises as fs } from 'fs';
import { ApplicationError } from '@errors/application-error';
import { CLI_ERROR_CODES } from '@errors/error-codes';

const CONFIG_DIR = path.join(os.homedir(), '.asyncapi');
const CONFIG_FILE = path.join(CONFIG_DIR, 'config.json');

export interface AuthEntry {
  pattern: string;
  token: string;
  tokenSource?: 'environment' | 'literal';
  authType?: string;
  headers?: Record<string, string>;
}

export interface AuthResult {
  token: string;
  authType: string;
  headers: Record<string, string>;
}

interface Config {
  auth?: AuthEntry[];
}

export class ConfigService {
  /**
   * Load config file (~/.asyncapi/config.json)
   */
  static async loadConfig(): Promise<Config> {
    try {
      const content = await fs.readFile(CONFIG_FILE, 'utf8');
      return JSON.parse(content) as Config;
    } catch (err: any) {
      if (err.code === 'ENOENT') {
        return {}; // no config yet
      }
      const code = err instanceof SyntaxError
        ? CLI_ERROR_CODES.CONFIG_FILE_INVALID
        : CLI_ERROR_CODES.CONFIG_READ_FAILED;
      throw new ApplicationError(code, `Error reading config file: ${err?.message}`, {
        cause: err,
        details: { path: CONFIG_FILE },
      });
    }
  }

  /**
   * Save config back to file
   */
  static async saveConfig(config: Config): Promise<void> {
    await fs.mkdir(CONFIG_DIR, { recursive: true });
    await fs.writeFile(CONFIG_FILE, JSON.stringify(config, null, 2), 'utf8');
  }

  /**
   * Add a new auth entry
   */
  static async addAuthEntry(entry: AuthEntry): Promise<void> {
    const config = await this.loadConfig();
    if (!config.auth) {
      config.auth = [];
    }
    config.auth.push(entry);
    await this.saveConfig(config);
  }

  /**
   * Reads auth config from ~/.asyncapi/config.json and
   * returns auth info matching the given URL, or null if no match.
   * 
   * @param url - URL to match against auth patterns
   * @returns Auth info or null if no match found
   */
  static async getAuthForUrl(url: string): Promise<AuthResult | null> {
    const config = await this.loadConfig();

    if (!config.auth || !Array.isArray(config.auth)) {
      console.warn('⚠️ No valid "auth" array found in config');
      return null;
    }

    for (const entry of config.auth) {
      try {
        const regex = this.wildcardToRegex(entry.pattern);
        if (regex.test(url)) {
          const token = this.resolveToken(entry);
          if (token === null) {
            continue;
          }
          return {
            token,
            authType: entry.authType || 'Bearer',
            headers: entry.headers || {}
          };
        }
      } catch (err: any) {
        console.warn(`⚠️ Invalid pattern "${entry.pattern}": ${err.message}`);
      }
    }

    return null;
  }

  /**
   * Resolve an auth entry token. Entries stored with
   * `tokenSource: 'environment'` keep only the environment variable name in
   * `token`; hand-written entries may also use a `$VAR` / `${VAR}` reference.
   * Entries explicitly marked `tokenSource: 'literal'` are always returned
   * verbatim, even when the token itself looks like `$VAR`. Returns null
   * (after warning) when the variable is not set, so the entry is skipped
   * instead of sending the variable name as the token.
   */
  private static resolveToken(entry: AuthEntry): string | null {
    if (entry.tokenSource === 'literal') {
      return entry.token;
    }

    let envVarName: string | null = null;
    if (entry.tokenSource === 'environment') {
      envVarName = entry.token;
    } else {
      const match = entry.token.match(/^\$(?:\{([A-Za-z_][A-Za-z0-9_]*)\}|([A-Za-z_][A-Za-z0-9_]*))$/);
      if (match) {
        envVarName = match[1] || match[2];
      }
    }

    if (envVarName === null) {
      return entry.token;
    }

    const value = process.env[envVarName];
    if (!value) {
      console.warn(`⚠️ Environment variable "${envVarName}" referenced by auth config for "${entry.pattern}" is not set, skipping this auth entry`);
      return null;
    }
    return value;
  }

  /**
   * Convert wildcard pattern (*, **) to RegExp matching start of string
   * @param pattern - wildcard pattern
   */
  private static wildcardToRegex(pattern: string): RegExp {
    const escaped = pattern.replace(/[-/\\^$+?.()|[\]{}]/g, '\\$&');

    const regexStr = escaped
      .replace(/\*\*/g, '.*')
      .replace(/\*/g, '[^/]*');
     
    return new RegExp(`^${regexStr}`);
  }
}
