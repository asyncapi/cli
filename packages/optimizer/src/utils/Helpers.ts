import * as _ from 'lodash'
import YAML from 'js-yaml'
import { OptimizableComponentGroup, Report, ReportElement, OptimizableComponent } from 'types'
import { OptimizerInputError, OptimizerErrorCode } from '../errors'

const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype'])

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

const hasOwn = (container: Record<string, unknown>, key: string): boolean => {
  return !UNSAFE_KEYS.has(key) && Object.hasOwn(container, key)
}

const getOwnProperty = (container: unknown, key: string): unknown => {
  if (Array.isArray(container)) {
    if (!/^\d+$/.test(key)) {
      return undefined
    }
    const idx = Number(key)
    return idx >= 0 && idx < container.length ? Reflect.get(container, idx) : undefined
  }
  if (isPlainObject(container) && hasOwn(container, key)) {
    return Reflect.get(container, key)
  }
  return undefined
}

const splitRawSegments = (pathStr: string): string[] => {
  const segments: string[] = []
  let current = ''
  let escaped = false
  for (let i = 0; i < pathStr.length; i++) {
    const ch = pathStr.charAt(i)
    if (escaped) {
      current += `\\${ch}`
      escaped = false
      continue
    }
    if (ch === '\\') {
      escaped = true
      continue
    }
    if (ch === '.') {
      segments.push(current)
      current = ''
      continue
    }
    current += ch
  }
  if (escaped) {
    current += '\\'
  }
  segments.push(current)
  return segments
}

const unescapeSegment = (raw: string): string => {
  const arrayIndexMatch = /^\[(\d+)\]$/.exec(raw)
  if (arrayIndexMatch) {
    return arrayIndexMatch[1]
  }
  return raw.replace(/\\(.)/g, '$1')
}

export const escapePathToken = (token: string): string => {
  return token
    .replace(/\\/g, '\\\\')
    .replace(/\./g, String.raw`\.`)
    .replace(/\[/g, String.raw`\[`)
    .replace(/\]/g, String.raw`\]`)
}

export const formatPath = (tokens: string[]): string => {
  return tokens.map((token) => escapePathToken(token)).join('.')
}

export const parsePathTokens = (pathStr: string): string[] => {
  if (!pathStr) {
    return []
  }
  return splitRawSegments(pathStr).map((segment) => unescapeSegment(segment))
}

export const isArrayIndexPath = (pathStr: string): boolean => {
  const segments = splitRawSegments(pathStr)
  const lastSegment = segments.at(-1) ?? ''
  return /^\[\d+\]$/.test(lastSegment)
}

export const encodeJsonPointer = (tokens: string[]): string => {
  const escaped = tokens.map((token) => token.replace(/~/g, '~0').replace(/\//g, '~1')).join('/')
  return `#/${escaped}`
}

export const decodeJsonPointer = (jsonPointer: string): string[] => {
  const normalized = jsonPointer.startsWith('/') ? jsonPointer.slice(1) : jsonPointer
  if (!normalized) {
    return []
  }
  return normalized
    .split('/')
    .map((token) => token.replace(/~1/g, '/').replace(/~0/g, '~'))
}

export const getAtPath = (root: unknown, tokens: string[]): unknown => {
  let current: unknown = root
  for (const key of tokens) {
    current = getOwnProperty(current, key)
    if (current === undefined) {
      return undefined
    }
  }
  return current
}

export const setAtPath = (
  root: Record<string, unknown>,
  tokens: string[],
  value: unknown
): void => {
  if (tokens.length === 0) {
    return
  }
  let current: unknown = root
  const parentTokens = tokens.slice(0, -1)
  for (const key of parentTokens) {
    if (UNSAFE_KEYS.has(key)) {
      return
    }
    let next = getOwnProperty(current, key)
    if (next === undefined || next === null || typeof next !== 'object') {
      if (!isPlainObject(current)) {
        return
      }
      next = {}
      Reflect.set(current, key, next)
    }
    current = next
  }
  const leafKey = tokens.at(-1)
  if (leafKey === undefined || UNSAFE_KEYS.has(leafKey)) {
    return
  }
  if (Array.isArray(current) && /^\d+$/.test(leafKey)) {
    Reflect.set(current, Number(leafKey), value)
    return
  }
  if (isPlainObject(current)) {
    Reflect.set(current, leafKey, value)
  }
}

export const unsetAtPath = (root: Record<string, unknown>, tokens: string[]): void => {
  if (tokens.length === 0) {
    return
  }
  const parent = getAtPath(root, tokens.slice(0, -1))
  const leafKey = tokens.at(-1)
  if (leafKey === undefined) {
    return
  }
  if (Array.isArray(parent) && /^\d+$/.test(leafKey)) {
    const idx = Number(leafKey)
    if (idx >= 0 && idx < parent.length) {
      parent.splice(idx, 1)
    }
    return
  }
  if (isPlainObject(parent) && hasOwn(parent, leafKey)) {
    Reflect.deleteProperty(parent, leafKey)
  }
}

/**
 * Checks whether a report element resolves through inline containers in the raw document
 * without passing through any `$ref` object or already being a `$ref`.
 */
export const hasParent = (
  reportElement: Pick<ReportElement, 'path' | 'action'> | { path: string; action: string },
  asyncapiFile: unknown
): boolean => {
  const tokens = parsePathTokens(reportElement.path)
  if (tokens.length < 2 || !isPlainObject(asyncapiFile)) {
    return false
  }
  let current: unknown = asyncapiFile
  const ancestorTokens = tokens.slice(0, -1)
  for (const key of ancestorTokens) {
    if (isPlainObject(current) && hasOwn(current, '$ref')) {
      return false
    }
    current = getOwnProperty(current, key)
    if (current === undefined || current === null || typeof current !== 'object') {
      return false
    }
  }
  if (isPlainObject(current) && hasOwn(current, '$ref')) {
    return false
  }
  const leafKey = tokens.at(-1)
  if (leafKey === undefined) {
    return false
  }
  const leafValue = getOwnProperty(current, leafKey)
  if (leafValue === undefined) {
    return false
  }
  if (
    reportElement.action !== 'remove' &&
    isPlainObject(leafValue) &&
    hasOwn(leafValue, '$ref')
  ) {
    return false
  }
  return true
}

export const createReport = (
  reportFn: (
    optimizableComponent: OptimizableComponentGroup,
    rawDocument?: unknown
  ) => ReportElement[],
  optimizeableComponents: OptimizableComponentGroup[],
  reporterType: string,
  rawDocument?: unknown
): Report => {
  const elements = optimizeableComponents.flatMap((optimizeableComponent) =>
    reportFn(optimizeableComponent, rawDocument)
  )

  const type = reporterType
  return { type, elements }
}

export const sortReportElements = (report: Report): Report => {
  report.elements.sort(
    (a, b) =>
      parsePathTokens(b.path).length - parsePathTokens(a.path).length ||
      b.path.length - a.path.length
  )
  return report
}

// Utility function to get all targets of reports with type 'reuseComponents'
const getReuseComponentTargets = (
  reports: { type: string; elements: ReportElement[] }[]
): Set<string> => {
  const targets = new Set<string>()
  for (const report of reports) {
    if (report.type === 'reuseComponents') {
      for (const element of report.elements) {
        if (element.target) {
          targets.add(element.target)
        }
      }
    }
  }
  return targets
}

// Main function to filter report elements
export const filterReportElements = (
  reports: { type: string; elements: ReportElement[] }[]
): Report[] => {
  const reuseTargets = getReuseComponentTargets(reports)

  return reports.map((report) => {
    if (report.type === 'removeComponents') {
      const filteredElements = report.elements.filter((element) => {
        return !reuseTargets.has(element.path)
      })
      return { type: report.type, elements: filteredElements }
    }
    return report
  })
}

const isExtension = (fieldName: string): boolean => {
  return fieldName.startsWith('x-')
}

const isParserExtension = (fieldName: string): boolean => {
  return fieldName.startsWith('x-parser-')
}

const shouldSkipExtension = (fieldName: string, compareUserExtensions: boolean): boolean => {
  return compareUserExtensions ? isParserExtension(fieldName) : isExtension(fieldName)
}

const backwardsCheck = (x: any, y: any, compareUserExtensions = false): boolean => {
  for (const p in y) {
    if (compareUserExtensions && isParserExtension(p)) {
      continue
    }
    if (_.has(y, p) && !_.has(x, p)) {
      return false
    }
  }
  return true
}

const compareComponents = (x: any, y: any, compareUserExtensions = false): boolean => {
  // if they are not strictly equal, they both need to be Objects
  if (!(x instanceof Object) || !(y instanceof Object)) {
    return false
  }
  for (const p in x) {
    //extensions have different values for objects that are equal (duplicated.) If you don't skip the extensions this function always returns false.
    if (shouldSkipExtension(p, compareUserExtensions)) {
      continue
    }
    if (!_.has(x, p)) {
      continue
    }

    // allows to compare x[ p ] and y[ p ] when set to undefined
    if (!_.has(y, p)) {
      return false
    }

    // if they have the same strict value or identity then they are equal
    if (x[String(p)] === y[String(p)]) {
      continue
    }

    // Numbers, Strings, Functions, Booleans must be strictly equal
    if (typeof x[String(p)] !== 'object') {
      return false
    }

    // Objects and Arrays must be tested recursively
    if (!compareComponents(x[String(p)], y[String(p)], compareUserExtensions)) {
      return false
    }
  }
  return backwardsCheck(x, y, compareUserExtensions)
}

/**
 *
 * @param component1 The first component that you want to compare with the second component.
 * @param component2 The second component.
 * @param referentialEqualityCheck If `true` the function will return true if the two components have referential equality OR they have the same structure. If `false` the it will only return true if they have the same structure but they are NOT referentially equal.
 * @param compareUserExtensions If `true`, user-defined `x-*` extensions are compared while internal `x-parser-*` extensions remain ignored.
 * @returns whether the two components are equal.
 */
const isEqual = (
  component1: any,
  component2: any,
  referentialEqualityCheck: boolean,
  compareUserExtensions = false
): boolean => {
  if (referentialEqualityCheck) {
    return component1 === component2 || compareComponents(component1, component2, compareUserExtensions)
  }
  return component1 !== component2 && compareComponents(component1, component2, compareUserExtensions)
}

const getOutsideComponents = (
  allComponents: OptimizableComponent[],
  insideComponentsSection: OptimizableComponent[],
  rawDocument?: unknown
): OptimizableComponent[] => {
  return allComponents.filter(
    (component) =>
      !isInComponents(component) &&
      (rawDocument === undefined || hasParent({ path: component.path, action: 'move' }, rawDocument)) &&
      insideComponentsSection.filter((inCSC) => isEqual(component.component, inCSC.component, true))
        .length === 0
  )
}

/**
 * checks if a component is located in `components` section of an asyncapi document.
 */
const isInComponents = (optimizableComponent: OptimizableComponent): boolean => {
  return optimizableComponent.path.startsWith('components.')
}

/**
 * checks if a component is located in `channels` section of an asyncapi document.
 */
const isInChannels = (component: OptimizableComponent): boolean => {
  return component.path.startsWith('channels.')
}

/**
 * Converts JSON or YAML string object.
 */
const toJS = (asyncapiYAMLorJSON: any): any => {
  if (asyncapiYAMLorJSON.constructor?.name === 'Object') {
    return (globalThis as unknown as { structuredClone: <T>(value: T) => T }).structuredClone(
      asyncapiYAMLorJSON
    )
  }
  if (typeof asyncapiYAMLorJSON === 'string') {
    return YAML.load(asyncapiYAMLorJSON)
  }
  throw new OptimizerInputError(
    OptimizerErrorCode.INPUT_INVALID,
    'Unknown input: Please make sure that your input is an Object/String of a valid AsyncAPI specification document.'
  )
}

const getComponentName = (component: OptimizableComponent): string => {
  if (component.component['x-origin']) {
    return String(component.component['x-origin']).split('/').reverse()[0]
  }
  const tokens = parsePathTokens(String(component.path))
  return tokens.at(-1) ?? ''
}

export {
  compareComponents,
  getOutsideComponents,
  isEqual,
  isInComponents,
  isInChannels,
  toJS,
  getComponentName,
}
