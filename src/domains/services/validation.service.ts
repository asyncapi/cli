import { BaseService } from './base.service';
import {
  ValidationOptions,
  ValidationResult,
  ServiceResult,
  ParsedDocument,
  DiagnosticsFormat,
  SeverityKind,
} from '@/interfaces';
import { AvroSchemaParser } from '@asyncapi/avro-schema-parser';
import { OpenAPISchemaParser } from '@asyncapi/openapi-schema-parser';
import { DiagnosticSeverity, Parser } from '@asyncapi/parser/cjs';
import { RamlDTSchemaParser } from '@asyncapi/raml-dt-schema-parser';
import { ProtoBuffSchemaParser } from '@asyncapi/protobuf-schema-parser';
import { getDiagnosticSeverity } from '@stoplight/spectral-core';
import {
  html,
  json,
  junit,
  pretty,
  stylish,
  teamcity,
  text,
} from '@stoplight/spectral-formatters';
import chalk from 'chalk';
import { promises } from 'fs';
import path from 'path';

import type { Diagnostic } from '@asyncapi/parser/cjs';
import { Specification } from '@models/SpecificationFile';
import { ParseOptions } from '@asyncapi/parser';
import { ParserOptions } from '@asyncapi/parser/cjs/parser';
import { calculateScore } from '@/utils/scoreCalculator';

import { ConfigService } from './config.service';
import {
  isValidGitHubBlobUrl,
  resolveGitHubBlobUrl,
} from '@/utils/github-url';
import { ApplicationError } from '@errors/application-error';
import { CLI_ERROR_CODES } from '@errors/error-codes';

// GitHub API response type
interface GitHubFileInfo {
  download_url: string;
  content?: string;
  encoding?: string;
  name: string;
  path: string;
  sha: string;
  size: number;
  type: string;
}

export interface HttpResolverOptions {
  /** Optional Cookie header value to forward when fetching remote $refs */
  cookie?: string;
  /**
   * Trusted document origin (from x-asyncapi-resolve-url / referer / origin).
   * Cookies are only forwarded to URLs with this same origin.
   */
  trustedOrigin?: string;
}

const MAX_REDIRECTS = 5;

const SENSITIVE_HEADER_NAMES = new Set(['cookie', 'authorization']);

function isGitHubHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    host === 'github.com' ||
    host === 'api.github.com' ||
    host === 'raw.githubusercontent.com' ||
    host.endsWith('.github.com') ||
    host.endsWith('.githubusercontent.com')
  );
}

/**
 * Returns true only when the target URL may receive the caller's Cookie header.
 * Cookies are never sent without a trusted origin, never to GitHub hosts, and
 * only to same-origin targets relative to trustedOrigin.
 */
export function isTrustedCookieUrl(
  targetUrl: string,
  trustedOrigin?: string,
): boolean {
  if (!trustedOrigin?.trim()) {
    return false;
  }

  try {
    const target = new URL(targetUrl);
    if (isGitHubHost(target.hostname)) {
      return false;
    }

    const trusted = new URL(trustedOrigin);
    return (
      target.protocol === trusted.protocol &&
      target.hostname === trusted.hostname &&
      target.port === trusted.port
    );
  } catch {
    return false;
  }
}

/** Clone headers without Cookie / Authorization (and case variants). */
export function stripSensitiveHeaders(
  headers: Record<string, string>,
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    if (!SENSITIVE_HEADER_NAMES.has(key.toLowerCase())) {
      result[key] = value;
    }
  }
  return result;
}

/** Copy headers without any casing of `name`. */
function omitHeader(
  headers: Record<string, string>,
  name: string,
): Record<string, string> {
  const normalized = name.toLowerCase();
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() !== normalized) {
      result[key] = value;
    }
  }
  return result;
}

/**
 * Fetch with manual redirect handling so Cookie/Authorization are not
 * blindly forwarded across cross-origin redirects.
 */
const fetchWithErrorHandling = async (
  url: string,
  headers: Record<string, string>,
  errorMessage: string,
  options: { trustedOrigin?: string; redirectCount?: number } = {},
): Promise<Response> => {
  const redirectCount = options.redirectCount ?? 0;
  const res = await fetch(url, { headers, redirect: 'manual' });

  if (res.status >= 300 && res.status < 400) {
    if (redirectCount >= MAX_REDIRECTS) {
      throw new Error(`${errorMessage}: too many redirects for ${url}`);
    }
    const location = res.headers.get('location');
    if (!location) {
      throw new Error(`${errorMessage}: redirect without location for ${url}`);
    }

    const nextUrl = new URL(location, url).href;
    const sameOrigin = new URL(url).origin === new URL(nextUrl).origin;

    // Cross-origin hops drop Cookie and Authorization in any casing.
    // Same-origin hops drop Cookie unless the target is the trusted origin.
    let nextHeaders = sameOrigin
      ? { ...headers }
      : stripSensitiveHeaders(headers);
    if (!isTrustedCookieUrl(nextUrl, options.trustedOrigin)) {
      nextHeaders = omitHeader(nextHeaders, 'cookie');
    }

    return fetchWithErrorHandling(nextUrl, nextHeaders, errorMessage, {
      trustedOrigin: options.trustedOrigin,
      redirectCount: redirectCount + 1,
    });
  }

  if (!res.ok) {
    throw new ApplicationError(
      CLI_ERROR_CODES.REMOTE_REFERENCE_FETCH_FAILED,
      `${errorMessage}: ${url} - ${res.statusText}`,
      { details: { url, status: res.status, statusText: res.statusText } },
    );
  }
  return res;
};

/**
 * Helper function to fetch content from GitHub API.
 * Sensitive headers are stripped before fetching download_url.
 */
const fetchGitHubApiContent = async (
  url: string,
  headers: Record<string, string>,
  trustedOrigin?: string,
): Promise<string> => {
  // Never send caller cookies (any casing) to the GitHub API.
  // Authorization stays so private-repo tokens still authenticate this call.
  const apiHeaders = omitHeader(
    {
      ...headers,
      Accept: 'application/vnd.github.v3+json',
    },
    'cookie',
  );

  const res = await fetchWithErrorHandling(
    url,
    apiHeaders,
    'Failed to fetch GitHub API URL',
    { trustedOrigin },
  );
  const fileInfo = (await res.json()) as GitHubFileInfo;

  if (!fileInfo.download_url) {
    throw new ApplicationError(
      CLI_ERROR_CODES.GITHUB_DOWNLOAD_URL_MISSING,
      `No download URL found in GitHub API response for: ${url}`,
      { details: { url } },
    );
  }

  const contentRes = await fetchWithErrorHandling(
    fileInfo.download_url,
    stripSensitiveHeaders(apiHeaders),
    'Failed to fetch content from download URL',
    { trustedOrigin },
  );
  return await contentRes.text();
};

function createResolverRead(options: HttpResolverOptions) {
  const cookie = options.cookie?.trim() || undefined;
  const trustedOrigin = options.trustedOrigin?.trim() || undefined;

  return async (uri: any) => {
    let url = uri.toString();

    const headers: Record<string, string> = {
      'User-Agent': 'AsyncAPI-CLI',
    };

    const forwardCookie = Boolean(
      cookie && isTrustedCookieUrl(url, trustedOrigin),
    );

    if (forwardCookie) {
      // Client-authenticated same-origin fetch: do not mix with server-side auth
      headers.Cookie = cookie as string;
    } else {
      const authInfo = await ConfigService.getAuthForUrl(url);
      if (authInfo) {
        headers.Authorization = `${authInfo.authType} ${authInfo.token}`;
        for (const [key, value] of Object.entries(authInfo.headers || {})) {
          headers[key] = value;
        }
      }
    }

    if (isValidGitHubBlobUrl(url)) {
      url = await resolveGitHubBlobUrl(url, headers);
    }

    if (url.includes('api.github.com')) {
      return await fetchGitHubApiContent(url, headers, trustedOrigin);
    }
    if (url.includes('raw.githubusercontent.com')) {
      headers.Accept = 'application/vnd.github.v3.raw';
      const res = await fetchWithErrorHandling(
        url,
        headers,
        'Failed to fetch GitHub URL',
        { trustedOrigin },
      );
      return await res.text();
    }
    const res = await fetchWithErrorHandling(
      url,
      headers,
      'Failed to fetch URL',
      { trustedOrigin },
    );
    return await res.text();
  };
}

/**
 * HTTPS resolver for private repos and same-origin cookie-authenticated refs.
 */
export const createHttpWithAuthResolver = (
  options: HttpResolverOptions = {},
) => ({
  schema: 'https' as const,
  order: 1,
  read: createResolverRead(options),
});

/**
 * HTTP + HTTPS resolvers sharing the same read logic (parser matches by schema).
 */
export const createHttpWithAuthResolvers = (
  options: HttpResolverOptions = {},
) => {
  const read = createResolverRead(options);
  return [
    { schema: 'https' as const, order: 1, read },
    { schema: 'http' as const, order: 1, read },
  ];
};

const { writeFile } = promises;

export enum ValidationStatus {
  INVALID = 'invalid',
  VALID = 'valid',
}

const formatExtensions: Record<DiagnosticsFormat, string> = {
  stylish: '.txt',
  json: '.json',
  junit: '.xml',
  html: '.html',
  text: '.txt',
  teamcity: '.txt',
  pretty: '.txt',
};

const validFormats = [
  'stylish',
  'json',
  'junit',
  'html',
  'text',
  'teamcity',
  'pretty',
];

export class ValidationService extends BaseService {
  private parser: Parser;
  private readonly httpOptions: HttpResolverOptions;

  constructor(
    parserOptions: ParserOptions = {},
    httpOptions: HttpResolverOptions = {},
  ) {
    super();
    this.httpOptions = httpOptions;
    // Create parser with custom GitHub / cookie-aware HTTP resolver
    const customParserOptions = {
      ...parserOptions,
      __unstable: {
        ...parserOptions.__unstable,
        resolver: {
          ...parserOptions.__unstable?.resolver,
          cache: false,
          resolvers: [
            ...createHttpWithAuthResolvers(httpOptions),
            ...(parserOptions.__unstable?.resolver?.resolvers || [])
          ],
        },
      },
    };

    this.parser = new Parser(customParserOptions);

    this.parser.registerSchemaParser(OpenAPISchemaParser());
    this.parser.registerSchemaParser(RamlDTSchemaParser());
    this.parser.registerSchemaParser(AvroSchemaParser());
    this.parser.registerSchemaParser(ProtoBuffSchemaParser());
  }

  /**
   * Determine validation status from diagnostics
   */
  private determineDiagnosticsStatus(
    diagnostics: Diagnostic[],
    options: ValidationOptions,
  ): ValidationStatus {
    const failSeverity = options['fail-severity'] ?? 'error';
    const hasIssues = diagnostics.length > 0;
    const isFailSeverity =
      hasIssues && this.hasFailSeverity(diagnostics, failSeverity);

    return isFailSeverity ? ValidationStatus.INVALID : ValidationStatus.VALID;
  }

  /**
   * Parses an AsyncAPI document and returns the parsed result
   */
  async parseDocument(
    specFile: Specification,
    parseOptions?: ParseOptions,
    options: ValidationOptions = {},
  ): Promise<ServiceResult<ParsedDocument>> {
    try {
      const { document, diagnostics } = await this.parser.parse(
        specFile.text(),
        {
          source: specFile.getSource(),
          ...parseOptions,
        },
      );

      if (!document) {
        return this.createErrorResult('Failed to parse document');
      }

      const status = this.determineDiagnosticsStatus(diagnostics, options);

      const result: ParsedDocument = {
        document,
        diagnostics,
        status: status as 'valid' | 'invalid',
      };

      return this.createSuccessResult(result);
    } catch (error) {
      return this.handleServiceError(error);
    }
  }

  /**
   * Validates an AsyncAPI document
   */
  async validateDocument(
    specFile: Specification,
    options: ValidationOptions = {},
  ): Promise<ServiceResult<ValidationResult>> {
    try {
      const suppressAllWarnings = options.suppressAllWarnings ?? false;
      const suppressedWarnings = options.suppressWarnings ?? [];
      let activeParser: Parser;

      if (suppressAllWarnings || suppressedWarnings.length) {
        activeParser = await this.buildAndRegisterCustomParser(
          specFile,
          suppressedWarnings,
          suppressAllWarnings,
        );
      } else {
        activeParser = this.parser;
      }

      const { document, diagnostics } = await activeParser.parse(
        specFile.text(),
        {
          source: specFile.getSource(),
        },
      );

      const status = this.determineDiagnosticsStatus(diagnostics, options);

      const result: ValidationResult = {
        status: status as 'valid' | 'invalid',
        diagnostics,
        score: await calculateScore(document),
        document: document?.json ? document.json() : undefined,
      };

      return this.createSuccessResult<ValidationResult>(result);
    } catch (error) {
      return this.handleServiceError(error);
    }
  }

  /**
   * Creates a custom parser with specific rules turned off.
   */
  private buildCustomParser(rulesToSuppress: string[]): Parser {
    return new Parser({
      ruleset: {
        extends: [],
        rules: Object.fromEntries(
          rulesToSuppress.map((rule) => [rule, 'off']),
        ),
      },
      __unstable: {
        resolver: {
          cache: false,
          resolvers: [...createHttpWithAuthResolvers(this.httpOptions)],
        },
      },
    });
  }

  /**
   * Registers all schema parsers for the given parser instance.
   */
  private registerSchemaParsers(parser: Parser): void {
    parser.registerSchemaParser(AvroSchemaParser());
    parser.registerSchemaParser(OpenAPISchemaParser());
    parser.registerSchemaParser(RamlDTSchemaParser());
    parser.registerSchemaParser(ProtoBuffSchemaParser());
  }

  /**
   * Builds a parser that suppresses all discovered warnings.
   */
  private async buildParserWithAllWarningsSuppressed(
    specFile: Specification
  ): Promise<Parser> {
    const diagnostics = await this.parser.validate(specFile.text(), {
      source: specFile.getSource(),
    });
    const allRuleNames = Array.from(
      new Set(
        diagnostics
          .map((d) => d.code)
          .filter((c): c is string => typeof c === 'string'),
      ),
    );
    return this.buildCustomParser(allRuleNames);
  }

  /**
   * Builds a parser that suppresses specific warnings, handling invalid rules gracefully.
   */
  private buildParserWithSpecificWarningsSuppressed(
    suppressedWarnings: string[]
  ): Parser {
    try {
      return this.buildCustomParser(suppressedWarnings);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : '';
      const matches = [
        ...msg.matchAll(/Cannot extend non-existing rule: "([^"]+)"/g),
      ];
      const invalidRules = matches.map((m) => m[1]);
      if (invalidRules.length > 0) {
        const validRules = suppressedWarnings.filter(
          (rule) => !invalidRules.includes(rule),
        );
        return this.buildCustomParser(validRules);
      }
      throw e;
    }
  }

  /**
   * Helper to build and register a custom parser with suppressed rules
   */
  private async buildAndRegisterCustomParser(
    specFile: Specification,
    suppressedWarnings: string[],
    suppressAllWarnings: boolean,
  ): Promise<Parser> {
    if (!suppressAllWarnings && !suppressedWarnings.length) {
      throw new Error('No rules to suppress provided');
    }

    const activeParser = suppressAllWarnings
      ? await this.buildParserWithAllWarningsSuppressed(specFile)
      : this.buildParserWithSpecificWarningsSuppressed(suppressedWarnings);

    this.registerSchemaParsers(activeParser);
    return activeParser;
  }

  /**
   * Save validation diagnostics to file
   */
  async saveDiagnosticsToFile(
    outputPath: string,
    format: DiagnosticsFormat,
    formatOutput: string,
  ): Promise<ServiceResult<string>> {
    try {
      if (!validFormats.includes(format)) {
        return this.createErrorResult(
          `Invalid diagnostics format: "${format}"`,
        );
      }

      const expectedExtension =
        formatExtensions[format as keyof typeof formatExtensions];
      const actualExtension = path.extname(outputPath);

      // Validate file extension against diagnostics format
      if (expectedExtension && actualExtension !== expectedExtension) {
        return this.createErrorResult(
          `Invalid file extension for format "${format}". Expected extension: "${expectedExtension}"`,
        );
      }

      await writeFile(path.resolve(process.cwd(), outputPath), formatOutput, {
        encoding: 'utf-8',
      });

      return this.createSuccessResult(outputPath);
    } catch (error) {
      return this.handleServiceError(error);
    }
  }

  /**
   * Generate governance message based on validation results
   */
  generateGovernanceMessage(
    sourceString: string,
    hasIssues: boolean,
    isFailSeverity: boolean,
  ): string {
    if (!hasIssues) {
      return `\n${sourceString} is valid! ${sourceString} and referenced documents don't have governance issues.`;
    }
    if (isFailSeverity) {
      return `\n${sourceString} and/or referenced documents have governance issues.`;
    }
    return `\n${sourceString} is valid but has (itself and/or referenced documents) governance issues.`;
  }

  /**
   * Check if diagnostics contain failure severity issues
   */
  private hasFailSeverity(
    diagnostics: Diagnostic[],
    failSeverity: SeverityKind,
  ): boolean {
    const diagnosticSeverity = getDiagnosticSeverity(failSeverity);
    return diagnostics.some(
      (diagnostic) => diagnostic.severity <= diagnosticSeverity,
    );
  }

  /**
   * Format validation diagnostics output
   */
  formatDiagnosticsOutput(
    diagnostics: Diagnostic[],
    format: DiagnosticsFormat = 'stylish',
    failSeverity: SeverityKind = 'error',
  ): string {
    const diagnosticSeverity = getDiagnosticSeverity(failSeverity);
    const options = {
      failSeverity:
        diagnosticSeverity !== -1
          ? diagnosticSeverity
          : DiagnosticSeverity.Error,
    };

    switch (format) {
    case 'stylish':
      return this.formatStylish(diagnostics, options);
    case 'json':
      return json(diagnostics, options);
    case 'junit':
      return junit(diagnostics, options);
    case 'html':
      return html(diagnostics, options);
    case 'text':
      return text(diagnostics, options);
    case 'teamcity':
      return teamcity(diagnostics, options);
    case 'pretty':
      return pretty(diagnostics, options);
    default:
      return stylish(diagnostics, options);
    }
  }

  /**
   * Format diagnostics in stylish format with severity grouping
   */
  private formatStylish(
    diagnostics: Diagnostic[],
    options: { failSeverity: DiagnosticSeverity },
  ): string {
    const groupedDiagnostics = diagnostics.reduce(
      (acc, diagnostic) => {
        const severity = diagnostic.severity;
        if (!acc[severity as DiagnosticSeverity]) {
          acc[severity as DiagnosticSeverity] = [];
        }
        acc[severity as DiagnosticSeverity].push(diagnostic);
        return acc;
      },
      {} as Record<DiagnosticSeverity, Diagnostic[]>,
    );

    return Object.entries(groupedDiagnostics)
      .map(([severity, diagnostics]) => {
        return `${this.getSeverityTitle(Number(severity))} ${stylish(diagnostics, options)}`;
      })
      .join('\n');
  }

  /**
   * Get colored severity title
   */
  private getSeverityTitle(severity: DiagnosticSeverity): string {
    switch (severity) {
    case DiagnosticSeverity.Error:
      return chalk.red('Errors');
    case DiagnosticSeverity.Warning:
      return chalk.yellow('Warnings');
    case DiagnosticSeverity.Information:
      return chalk.cyan('Information');
    case DiagnosticSeverity.Hint:
      return chalk.green('Hints');
    default:
      return 'Unknown';
    }
  }
}
