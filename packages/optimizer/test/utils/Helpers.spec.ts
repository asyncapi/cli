import YAML from 'yaml'
import _ from 'lodash'
import { Action } from '../../src'
import {
  compareComponents,
  decodeJsonPointer,
  encodeJsonPointer,
  formatPath,
  getAtPath,
  hasParent,
  isArrayIndexPath,
  isEqual,
  isInChannels,
  isInComponents,
  parsePathTokens,
  setAtPath,
  sortReportElements,
  toJS,
  unsetAtPath,
} from '../../src/utils'
import { OptimizerErrorCode, OptimizerInputError } from '../../src/errors'

describe('Helpers', () => {
  const testObject1 = {
    streetlightId: { schema: { type: 'string', 'x-extension': 'different_value' } },
  }
  const testObject1_copy = { streetlightId: { schema: { type: 'string', 'x-extension': 'value' } } }
  const testObject2 = { streetlightId: { schema: { type: 'number' } } }
  const testObject2_reference = testObject2

  describe('compareComponents', () => {
    test('should return true.', () => {
      expect(compareComponents(testObject1, testObject1_copy)).toEqual(true)
    })

    test('should return false.', () => {
      expect(compareComponents(testObject1, testObject2)).toEqual(false)
    })
  })
  describe('isEqual', () => {
    test('should return true.', () => {
      expect(isEqual(testObject2, testObject2_reference, true)).toEqual(true)
      expect(isEqual(testObject1, testObject1_copy, true)).toEqual(true)
      expect(isEqual(testObject1, testObject1_copy, false)).toEqual(true)
    })

    test('should return false.', () => {
      expect(isEqual(testObject2, testObject2_reference, false)).toEqual(false)
    })
  })

  describe('isInComponents', () => {
    test('should return true.', () => {
      expect(isInComponents({ component: {}, path: 'components.messages.message1' })).toEqual(true)
    })

    test('should return false.', () => {
      expect(isInComponents({ component: {}, path: 'channels.channel1.message' })).toEqual(false)
    })
  })

  describe('toJS', () => {
    const json_object = {
      components: {
        messages: {
          unusedMessage: { name: 'unusedMessage', title: 'Thismessageisnotusedinanychannel.' },
        },
      },
    }
    const json_string = JSON.stringify(json_object)
    const yaml_string = YAML.stringify(json_object)
    test('should convert all input types to Object.', () => {
      expect(_.isEqual(toJS(json_object), json_object)).toEqual(true)
      expect(_.isEqual(toJS(json_string), json_object)).toEqual(true)
      expect(_.isEqual(toJS(yaml_string), json_object)).toEqual(true)
    })

    test('should throw OptimizerInputError for unsupported input types.', () => {
      expect(() => toJS(42)).toThrow(OptimizerInputError)
      try {
        toJS(42)
      } catch (err) {
        expect(err).toBeInstanceOf(OptimizerInputError)
        expect((err as OptimizerInputError).code).toEqual(OptimizerErrorCode.INPUT_INVALID)
      }
    })
  })
  describe('isInChannels', () => {
    test('should return true.', () => {
      expect(isInChannels({ component: {}, path: 'channels.channel1.message' })).toEqual(true)
    })

    test('should return false.', () => {
      expect(isInChannels({ component: {}, path: 'components.messages.message1' })).toEqual(false)
    })
  })

  describe('path tokens and json pointers', () => {
    test('round-trips escaped dot, bracket, and slash keys cleanly', () => {
      const tokens = ['operations', 'user/deleteAccount.subscribe', 'item[0]\\raw']
      const formatted = formatPath(tokens)
      expect(formatted).toEqual('operations.user/deleteAccount\\.subscribe.item\\[0\\]\\\\raw')
      expect(parsePathTokens(formatted)).toEqual(tokens)
      expect(parsePathTokens('channels.A.messages.A.payload.allOf.[2]')).toEqual([
        'channels',
        'A',
        'messages',
        'A',
        'payload',
        'allOf',
        '2',
      ])
    })

    test('distinguishes array index segments from escaped literals', () => {
      expect(isArrayIndexPath('channels.A.messages.A.payload.allOf.[2]')).toEqual(true)
      expect(isArrayIndexPath('components.schemas.\\[2\\]')).toEqual(false)
      expect(isArrayIndexPath('channels.user.properties.0')).toEqual(false)
    })

    test('encodes and decodes RFC 6901 pointers preserving ~ and /', () => {
      const tokens = ['components', 'operations', 'user/delete~1.op']
      const ref = encodeJsonPointer(tokens)
      expect(ref).toEqual('#/components/operations/user~1delete~01.op')
      expect(decodeJsonPointer(ref.slice(1))).toEqual(tokens)
    })

    test('gets, sets, and unsets dotted keys and blocks prototype keys', () => {
      const doc: Record<string, unknown> = { operations: {} }
      const tokens = ['operations', 'user/deleteAccount.subscribe']
      setAtPath(doc, tokens, { action: 'send' })
      expect(getAtPath(doc, tokens)).toEqual({ action: 'send' })
      setAtPath(doc, ['__proto__', 'polluted'], true)
      expect(({} as Record<string, unknown>).polluted).toBeUndefined()
      unsetAtPath(doc, tokens)
      expect(getAtPath(doc, tokens)).toBeUndefined()
    })
  })

  describe('hasParent and sortReportElements', () => {
    const doc = {
      channels: {
        withRef: {
          messages: {
            UserSignedUp: {
              $ref: '#/components/messages/UserSignedUp',
            },
          },
        },
        inlineMsg: {
          messages: {
            SignedUp: {
              payload: {
                allOf: [{ type: 'object', properties: { email: { type: 'string' } } }],
              },
            },
          },
        },
      },
      components: {
        messages: {
          UserSignedUp: {
            payload: { type: 'object', properties: { email: { type: 'string' } } },
          },
        },
      },
    }

    test('returns false when any ancestor or leaf is a $ref or missing', () => {
      expect(
        hasParent(
          {
            path: 'channels.withRef.messages.UserSignedUp.payload.properties.email',
            action: Action.Move,
            target: 'components.schemas.email',
          },
          doc
        )
      ).toEqual(false)
      expect(
        hasParent(
          {
            path: 'channels.withRef.messages.UserSignedUp',
            action: Action.Reuse,
            target: 'components.messages.UserSignedUp',
          },
          doc
        )
      ).toEqual(false)
      expect(
        hasParent(
          {
            path: 'channels.missing.messages.X',
            action: Action.Move,
            target: 'components.messages.X',
          },
          doc
        )
      ).toEqual(false)
    })

    test('returns true for inline elements including elements inside allOf arrays', () => {
      expect(
        hasParent(
          {
            path: 'channels.inlineMsg.messages.SignedUp.payload.allOf.[0].properties.email',
            action: Action.Move,
            target: 'components.schemas.email',
          },
          doc
        )
      ).toEqual(true)
    })

    test('sorts deepest paths first regardless of action length', () => {
      const report = sortReportElements({
        type: 'moveDuplicatesToComponents',
        elements: [
          { path: 'channels.C', action: Action.Move, target: 'components.channels.C' },
          { path: 'channels.C.messages.M', action: Action.Reuse, target: 'components.messages.M' },
        ],
      })
      expect(report.elements.map((e) => e.path)).toEqual([
        'channels.C.messages.M',
        'channels.C',
      ])
    })
  })
})
