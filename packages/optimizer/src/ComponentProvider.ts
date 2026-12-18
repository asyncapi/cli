/* eslint-disable @typescript-eslint/ban-ts-comment */
/* eslint-disable security/detect-object-injection */
import type { AsyncAPIDocumentInterface } from '@asyncapi/parser'
import { OptimizableComponentGroup, OptimizableComponent } from 'types'

import { JSONPath } from 'jsonpath-plus'
import chain from 'lodash/chain'
import { decodeJsonPointer, escapePathToken, getAtPath } from './utils'

export const toLodashPath = (jsonPointer: string, rootJson?: unknown): string => {
  const tokens = decodeJsonPointer(jsonPointer)
  let current: unknown = rootJson

  return tokens
    .map((token) => {
      const parentIsArray = Array.isArray(current)
      if (current !== undefined) {
        current = getAtPath(current, [token])
      }
      if ((parentIsArray || rootJson === undefined) && /^\d+$/.test(token)) {
        return `[${token}]`
      }
      return escapePathToken(token)
    })
    .join('.')
}

export const parseComponentsFromPath = (
  asyncAPIDocument: AsyncAPIDocumentInterface,
  paths: string[]
): OptimizableComponent[] => {
  const rootJson = asyncAPIDocument.json()
  return chain(paths)
    .map((path) => {
      return JSONPath({
        resultType: 'all',
        json: rootJson,
        path,
      })
    })
    .flatten()
    .map((component) => ({
      path: toLodashPath(component.path, rootJson),
      component: component.value,
    }))
    .value()
}

export const getOptimizableComponents = (
  asyncAPIDocument: AsyncAPIDocumentInterface,
): OptimizableComponentGroup[] => {
  const rootJson = asyncAPIDocument.json()
  const optimizeableComponents: OptimizableComponentGroup[] = []
  const getAllComponents = (type: string) => {
    // @ts-ignore
    if (typeof asyncAPIDocument[type] !== 'function') return []
    // @ts-ignore
    return asyncAPIDocument[type]().all().concat(asyncAPIDocument.components()[type]().all())
  }
  const optimizableComponents = {
    servers: getAllComponents('servers'),
    messages: getAllComponents('messages'),
    channels: getAllComponents('channels'),
    schemas: getAllComponents('schemas'),
    operations: getAllComponents('operations'),
    securitySchemes: getAllComponents('securitySchemes'),
    serverVariables: getAllComponents('serverVariables'),
    parameters: getAllComponents('parameters'),
    correlationIds: getAllComponents('correlationIds'),
    replies: getAllComponents('replies'),
    replyAddresses: getAllComponents('replyAddresses'),
    externalDocs: getAllComponents('externalDocs'),
    tags: getAllComponents('tags'),
    operationTraits: getAllComponents('operationTraits'),
    messageTraits: getAllComponents('messageTraits'),
    serverBindings: getAllComponents('serverBindings'),
    channelBindings: getAllComponents('channelBindings'),
    operationBindings: getAllComponents('operationBindings'),
    messageBindings: getAllComponents('messageBindings'),
  }
  for (const [type, components] of Object.entries(optimizableComponents)) {
    if (components.length === 0) continue
    optimizeableComponents.push({
      type,
      components: components.map((component: any) => ({
        path: toLodashPath(component.jsonPath(), rootJson),
        // eslint-disable-next-line @typescript-eslint/ban-ts-comment
        // @ts-ignore
        component: component.json(),
      })),
    })
  }
  return optimizeableComponents
}
