// Note: `dereferenceInternal` and `getJsonSchemaRefParserDefaultOptions` are
// internal exports of @apidevtools/json-schema-ref-parser (verified on 15.x)
// used to separate resolve() from dereferencing for v3 reference analysis.
import $RefParser, {
  dereferenceInternal,
  getJsonSchemaRefParserDefaultOptions,
  JSONParserErrorGroup,
} from '@apidevtools/json-schema-ref-parser';
import structuredClone from '@ungap/structured-clone';
import { markReferenceError } from './errors';
import { collectV3ReferenceMappings, rewriteAndHoistV3Refs } from './v3-refs';

import type { ParserOptions as $RefParserOptions } from '@apidevtools/json-schema-ref-parser';
import type { AsyncAPIObject, Options as BundlerOptions } from './spec-types';

/**
 * Function fully dereferences the provided AsyncAPI Document.
 * @param {Object[]} JSONSchema
 * @param {number} specVersion
 * @param {Object} options
 * @private
 */
export async function parse(
  JSONSchema: AsyncAPIObject,
  specVersion: number,
  options: BundlerOptions = {}
) {
  let refParserOptions: $RefParserOptions = {};

  // Later major versions can be added as cases. An unknown version falls through with no exclusions.
  switch (specVersion) {
    case 2:
      refParserOptions = {
        dereference: {
          circular: false,
          excludedPathMatcher: (): boolean => false,
          onDereference: (path: string, value: AsyncAPIObject) => {
            if (options.xOrigin === true) {
              value['x-origin'] = path;
            }
          },
        },
      };
      break;
    case 3:
      refParserOptions = {
        dereference: {
          circular: false,
          excludedPathMatcher: (path: string): any => {
            return (
              // prettier-ignore
              (/#\/channels\/.*\/servers/).test(path) ||
              (/#\/operations\/.*\/channel/).test(path) ||
              (/#\/operations\/.*\/messages/).test(path) ||
              (/#\/operations\/.*\/reply\/channel/).test(path) ||
              (/#\/operations\/.*\/reply\/messages/).test(path) ||
              (/#\/components\/channels\/.*\/servers/).test(path) ||
              (/#\/components\/operations\/.*\/channel/).test(path) ||
              (/#\/components\/operations\/.*\/messages/).test(path) ||
              (/#\/components\/operations\/.*\/reply\/channel/).test(path) ||
              (/#\/components\/operations\/.*\/reply\/messages/).test(path)
            );
          },
          onDereference: (path: string, value: AsyncAPIObject) => {
            if (options.xOrigin === true) {
              value['x-origin'] = path;
            }
          },
        },
      };
      break;
    default:
      console.error(
        `There is no support for AsyncAPI Specification v${specVersion}.`
      );
  }

  try {
    if (specVersion === 3) {
      const refParser = new $RefParser();
      const $refs = await refParser.resolve(JSONSchema, refParserOptions);
      const rootDocKey = $refs.paths()[0];
      const docMap = structuredClone($refs.values()) as Record<string, unknown>;
      const analysis = collectV3ReferenceMappings(
        docMap[rootDocKey],
        rootDocKey,
        docMap
      );

      const defaultOptions = getJsonSchemaRefParserDefaultOptions();
      dereferenceInternal(refParser, {
        ...defaultOptions,
        ...refParserOptions,
        dereference: {
          ...defaultOptions.dereference,
          ...refParserOptions.dereference,
        },
      } as any);

      const errors = JSONParserErrorGroup.getParserErrors(refParser);
      if (errors.length > 0) {
        throw new JSONParserErrorGroup(refParser);
      }

      const dereferenced = refParser.schema as AsyncAPIObject;
      rewriteAndHoistV3Refs(dereferenced, analysis, docMap, options);
      return dereferenced;
    }

    return (await $RefParser.dereference(
      JSONSchema,
      refParserOptions
    )) as AsyncAPIObject;
  } catch (err) {
    throw markReferenceError(err);
  }
}
