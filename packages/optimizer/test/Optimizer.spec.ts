import {
  inputJSON,
  inputYAML,
  outputJSON_mATCFalse_mDTCTrue_schemaFalse,
  outputYAML_mATCFalse_mDTCTrue_schemaFalse,
  outputYAML_mATCTrue_mDTCFalse_schemaFalse,
  outputJSON_mATCTrue_mDTCFalse_schemaFalse,
  outputYAML_mATCFalse_mDTCTrue_schemaTrue,
  outputJSON_mATCFalse_mDTCTrue_schemaTrue,
  outputYAML_mATCTrue_mDTCFalse_schemaTrue,
  outputJSON_mATCTrue_mDTCFalse_schemaTrue,
} from './fixtures'
import { Optimizer } from '../src'
import { Output } from '../src/Optimizer'
import { Parser } from '@asyncapi/parser'
import YAML from 'js-yaml'

describe('Optimizer', () => {
  it('should produce the correct optimized file with YAML input and `{ moveAllToComponents: false, moveDuplicatesToComponents: true }, disableOptimizationFor: { schema: false } }`.', async () => {
    const optimizer = new Optimizer(inputYAML)
    await optimizer.getReport()
    expect(
      optimizer
        .getOptimizedDocument({
          output: Output.YAML,
          rules: {
            reuseComponents: true,
            removeComponents: true,
            moveAllToComponents: false,
            moveDuplicatesToComponents: true,
          },
          disableOptimizationFor: {
            schema: false,
          },
        })
        .trim()
    ).toEqual(outputYAML_mATCFalse_mDTCTrue_schemaFalse.trim())
  })

  it('should produce the correct optimized file with JSON input and `{ moveAllToComponents: false, moveDuplicatesToComponents: true }, disableOptimizationFor: { schema: false } }`.', async () => {
    const optimizer = new Optimizer(inputJSON)
    await optimizer.getReport()
    expect(
      optimizer
        .getOptimizedDocument({
          output: Output.YAML,
          rules: {
            reuseComponents: true,
            removeComponents: true,
            moveAllToComponents: false,
            moveDuplicatesToComponents: true,
          },
          disableOptimizationFor: {
            schema: false,
          },
        })
        .trim()
    ).toEqual(outputYAML_mATCFalse_mDTCTrue_schemaFalse.trim())
  })

  it('should produce the correct JSON output and `{ moveAllToComponents: false, moveDuplicatesToComponents: true }, disableOptimizationFor: { schema: false } }`.', async () => {
    const optimizer = new Optimizer(inputYAML)
    await optimizer.getReport()
    expect(
      optimizer
        .getOptimizedDocument({
          output: Output.JSON,
          rules: {
            reuseComponents: true,
            removeComponents: true,
            moveAllToComponents: false,
            moveDuplicatesToComponents: true,
          },
          disableOptimizationFor: {
            schema: false,
          },
        })
        .trim()
    ).toEqual(outputJSON_mATCFalse_mDTCTrue_schemaFalse.trim())
  })

  it('should produce the correct optimized file with YAML input and `{ moveAllToComponents: true, moveDuplicatesToComponents: false }, disableOptimizationFor: { schema: false } }`.', async () => {
    const optimizer = new Optimizer(inputYAML)
    await optimizer.getReport()
    expect(
      optimizer
        .getOptimizedDocument({
          output: Output.YAML,
          rules: {
            reuseComponents: true,
            removeComponents: true,
            moveAllToComponents: true,
            moveDuplicatesToComponents: false,
          },
          disableOptimizationFor: {
            schema: false,
          },
        })
        .trim()
    ).toEqual(outputYAML_mATCTrue_mDTCFalse_schemaFalse.trim())
  })

  it('should produce the correct optimized file with JSON input and `{ moveAllToComponents: true, moveDuplicatesToComponents: false }, disableOptimizationFor: { schema: false } }`.', async () => {
    const optimizer = new Optimizer(inputJSON)
    await optimizer.getReport()
    expect(
      optimizer
        .getOptimizedDocument({
          output: Output.YAML,
          rules: {
            reuseComponents: true,
            removeComponents: true,
            moveAllToComponents: true,
            moveDuplicatesToComponents: false,
          },
          disableOptimizationFor: {
            schema: false,
          },
        })
        .trim()
    ).toEqual(outputYAML_mATCTrue_mDTCFalse_schemaFalse.trim())
  })

  it('should produce the correct JSON output and `{ moveAllToComponents: true, moveDuplicatesToComponents: false }, disableOptimizationFor: { schema: false } }`.', async () => {
    const optimizer = new Optimizer(inputYAML)
    await optimizer.getReport()
    expect(
      optimizer
        .getOptimizedDocument({
          output: Output.JSON,
          rules: {
            reuseComponents: true,
            removeComponents: true,
            moveAllToComponents: true,
            moveDuplicatesToComponents: false,
          },
          disableOptimizationFor: {
            schema: false,
          },
        })
        .trim()
    ).toEqual(outputJSON_mATCTrue_mDTCFalse_schemaFalse.trim())
  })

  it('should produce the correct optimized file with YAML input and `{ moveAllToComponents: false, moveDuplicatesToComponents: true }, disableOptimizationFor: { schema: true } }`.', async () => {
    const optimizer = new Optimizer(inputYAML)
    await optimizer.getReport()
    expect(
      optimizer
        .getOptimizedDocument({
          output: Output.YAML,
          rules: {
            reuseComponents: true,
            removeComponents: true,
            moveAllToComponents: false,
            moveDuplicatesToComponents: true,
          },
          disableOptimizationFor: {
            schema: true,
          },
        })
        .trim()
    ).toEqual(outputYAML_mATCFalse_mDTCTrue_schemaTrue.trim())
  })

  it('should produce the correct optimized file with JSON input and `{ moveAllToComponents: false, moveDuplicatesToComponents: true }, disableOptimizationFor: { schema: true } }`.', async () => {
    const optimizer = new Optimizer(inputJSON)
    await optimizer.getReport()
    expect(
      optimizer
        .getOptimizedDocument({
          output: Output.YAML,
          rules: {
            reuseComponents: true,
            removeComponents: true,
            moveAllToComponents: false,
            moveDuplicatesToComponents: true,
          },
          disableOptimizationFor: {
            schema: true,
          },
        })
        .trim()
    ).toEqual(outputYAML_mATCFalse_mDTCTrue_schemaTrue.trim())
  })

  it('should produce the correct JSON output and `{ moveAllToComponents: false, moveDuplicatesToComponents: true }, disableOptimizationFor: { schema: true } }`.', async () => {
    const optimizer = new Optimizer(inputYAML)
    await optimizer.getReport()
    expect(
      optimizer
        .getOptimizedDocument({
          output: Output.JSON,
          rules: {
            reuseComponents: true,
            removeComponents: true,
            moveAllToComponents: false,
            moveDuplicatesToComponents: true,
          },
          disableOptimizationFor: {
            schema: true,
          },
        })
        .trim()
    ).toEqual(outputJSON_mATCFalse_mDTCTrue_schemaTrue.trim())
  })

  it('should produce the correct optimized file with YAML input and `{ moveAllToComponents: true, moveDuplicatesToComponents: false }, disableOptimizationFor: { schema: true } }`.', async () => {
    const optimizer = new Optimizer(inputYAML)
    await optimizer.getReport()
    expect(
      optimizer
        .getOptimizedDocument({
          output: Output.YAML,
          rules: {
            reuseComponents: true,
            removeComponents: true,
            moveAllToComponents: true,
            moveDuplicatesToComponents: false,
          },
          disableOptimizationFor: {
            schema: true,
          },
        })
        .trim()
    ).toEqual(outputYAML_mATCTrue_mDTCFalse_schemaTrue.trim())
  })

  it('should produce the correct optimized file with JSON input and `{ moveAllToComponents: true, moveDuplicatesToComponents: false }, disableOptimizationFor: { schema: true } }`.', async () => {
    const optimizer = new Optimizer(inputJSON)
    await optimizer.getReport()
    expect(
      optimizer
        .getOptimizedDocument({
          output: Output.YAML,
          rules: {
            reuseComponents: true,
            removeComponents: true,
            moveAllToComponents: true,
            moveDuplicatesToComponents: false,
          },
          disableOptimizationFor: {
            schema: true,
          },
        })
        .trim()
    ).toEqual(outputYAML_mATCTrue_mDTCFalse_schemaTrue.trim())
  })

  it('should produce the correct JSON output and `{ moveAllToComponents: true, moveDuplicatesToComponents: false }, disableOptimizationFor: { schema: true } }`.', async () => {
    const optimizer = new Optimizer(inputYAML)
    await optimizer.getReport()
    expect(
      optimizer
        .getOptimizedDocument({
          output: Output.JSON,
          rules: {
            reuseComponents: true,
            removeComponents: true,
            moveAllToComponents: true,
            moveDuplicatesToComponents: false,
          },
          disableOptimizationFor: {
            schema: true,
          },
        })
        .trim()
    ).toEqual(outputJSON_mATCTrue_mDTCFalse_schemaTrue.trim())
  })

  it('produces parser-valid documents across all default rule combinations', async () => {
    const parser = new Parser()
    const combos = [
      { moveAllToComponents: true, moveDuplicatesToComponents: false },
      { moveAllToComponents: false, moveDuplicatesToComponents: true },
    ]
    for (const rules of combos) {
      const optimizer = new Optimizer(inputYAML)
      await optimizer.getReport()
      const output = optimizer.getOptimizedDocument({
        output: Output.YAML,
        rules: { reuseComponents: true, removeComponents: true, ...rules },
      })
      const parsed = await parser.parse(output)
      expect(parsed.diagnostics.filter((d) => d.severity === 0)).toEqual([])
      expect(parsed.document).toBeDefined()
    }
  })

  it('does not corrupt $ref messages or emit empty schemas (optimizer#309)', async () => {
    const spec = `asyncapi: 3.0.0
info:
  title: Account Service
  version: '1.0'
channels:
  userSignedUp:
    address: user/signedup
    messages:
      UserSignedUp:
        $ref: '#/components/messages/UserSignedUp'
components:
  messages:
    UserSignedUp:
      payload:
        type: object
        properties:
          email:
            type: string
`
    const optimizer = new Optimizer(spec)
    await optimizer.getReport()
    const optimized = optimizer.getOptimizedDocument()
    const parsedObj = YAML.load(optimized) as Record<string, any>

    expect(parsedObj.components.schemas).toBeUndefined()
    expect(parsedObj.components.channels.userSignedUp.messages.UserSignedUp).toEqual({
      $ref: '#/components/messages/UserSignedUp',
    })
    const validation = await new Parser().parse(optimized)
    expect(validation.diagnostics.filter((d) => d.severity === 0)).toEqual([])
  })

  it('handles v3 allOf + $ref messages and inline allOf items without invalid bracket refs (cli#1990)', async () => {
    const spec = `asyncapi: 3.0.0
id: urn:com:example
info:
  title: Envelope Service
  version: 1.4.0
operations:
  A:
    action: send
    channel:
      $ref: '#/channels/A'
    messages:
      - $ref: '#/channels/A/messages/A'
channels:
  A:
    address: events.a
    messages:
      A:
        $ref: '#/components/messages/A'
  B:
    address: events.b
    messages:
      B:
        payload:
          allOf:
            - $ref: '#/components/schemas/EventEnvelope'
            - type: object
              properties:
                inlineProp:
                  type: string
components:
  messages:
    A:
      payload:
        allOf:
          - $ref: '#/components/schemas/EventEnvelope'
          - type: object
            properties:
              data:
                $ref: '#/components/schemas/DataSchema'
  schemas:
    EventEnvelope:
      type: object
      properties:
        id:
          type: string
    DataSchema:
      type: object
      properties:
        value:
          type: string
`
    const optimizer = new Optimizer(spec)
    await optimizer.getReport()
    const optimized = optimizer.getOptimizedDocument()

    expect(optimized).not.toContain('#/components/schemas/[')
    expect(optimized).not.toContain('#/components/schemas/DataSchema/properties')
    expect(optimized).toContain('#/components/schemas/inlineProp')
    const validation = await new Parser().parse(optimized)
    expect(validation.diagnostics.filter((d) => d.severity === 0)).toEqual([])
    expect(validation.document).toBeDefined()
  })

  it('preserves dotted channel/operation names, removes dotted unused schemas, and disambiguates schema collisions', async () => {
    const spec = `asyncapi: 3.0.0
info:
  title: Dotted Names Service
  version: 1.0.0
channels:
  '{ENV}-user-created.fifo':
    address: '{ENV}-user-created.fifo'
    messages:
      first:
        payload:
          type: object
          properties:
            id:
              type: string
  otherChannel:
    address: other
    messages:
      second:
        payload:
          type: object
          properties:
            id:
              type: integer
components:
  schemas:
    unused.dotted.Schema:
      type: boolean
      description: Unused dotted schema
`
    const optimizer = new Optimizer(spec)
    await optimizer.getReport()
    const optimized = optimizer.getOptimizedDocument()
    const docObj = YAML.load(optimized) as Record<string, any>

    expect(docObj.components.schemas['unused.dotted.Schema']).toBeUndefined()
    expect(docObj.channels['{ENV}-user-created.fifo']).toEqual({
      $ref: '#/components/channels/{ENV}-user-created.fifo',
    })
    expect(docObj.components.schemas.id).toEqual({ type: 'string' })
    expect(docObj.components.schemas.id_2).toEqual({ type: 'integer' })
    const validation = await new Parser().parse(optimized)
    expect(validation.diagnostics.filter((d) => d.severity === 0)).toEqual([])
  })

  it('moves first and reuses remaining entries once when three duplicate schemas exist', async () => {
    const spec = `asyncapi: 3.0.0
info:
  title: Triple Dupes
  version: 1.0.0
channels:
  c1:
    address: a
    messages:
      m1:
        payload:
          type: object
          properties:
            token:
              type: string
  c2:
    address: b
    messages:
      m2:
        payload:
          type: object
          properties:
            token:
              type: string
  c3:
    address: c
    messages:
      m3:
        payload:
          type: object
          properties:
            token:
              type: string
`
    const optimizer = new Optimizer(spec)
    const report = await optimizer.getReport()
    const dupes = report.find((r) => r.type === 'moveDuplicatesToComponents')
    const tokenMoves = dupes?.elements.filter((e) => e.path.endsWith('.token')) ?? []
    expect(tokenMoves).toEqual([
      {
        path: 'channels.c1.messages.m1.payload.properties.token',
        action: 'move',
        target: 'components.schemas.token',
      },
      {
        path: 'channels.c2.messages.m2.payload.properties.token',
        action: 'reuse',
        target: 'components.schemas.token',
      },
      {
        path: 'channels.c3.messages.m3.payload.properties.token',
        action: 'reuse',
        target: 'components.schemas.token',
      },
    ])
  })

  it('does not leak orphaned reuse entries when a $ref-backed duplicate appears first', async () => {
    const spec = `asyncapi: 3.0.0
info:
  title: Dupe Ref Shadow
  version: 1.0.0
channels:
  c1:
    address: a
    messages:
      m1:
        $ref: '#/components/messages/Shared'
  c2:
    address: b
    messages:
      m2:
        summary: Second
        payload:
          type: object
          properties:
            token:
              type: string
  c3:
    address: c
    messages:
      m3:
        summary: Third
        payload:
          type: object
          properties:
            token:
              type: string
components:
  messages:
    Shared:
      summary: First
      payload:
        type: object
        properties:
          token:
            type: string
`
    const optimizer = new Optimizer(spec)
    const report = await optimizer.getReport()
    const dupes = report.find((r) => r.type === 'moveDuplicatesToComponents')?.elements ?? []
    const moveTargets = new Set(dupes.filter((e) => e.action === 'move').map((e) => e.target))
    const reuseEntries = dupes.filter((e) => e.action === 'reuse')

    for (const reuseEntry of reuseEntries) {
      expect(moveTargets.has(reuseEntry.target)).toBe(true)
    }

    const optimized = optimizer.getOptimizedDocument({
      rules: {
        reuseComponents: true,
        removeComponents: false,
        moveAllToComponents: false,
        moveDuplicatesToComponents: true,
      },
    })
    const docObj = YAML.load(optimized) as Record<string, any>
    expect(docObj.channels.c2.messages.m2.payload.$ref).toBe('#/components/schemas/payload')
    expect(docObj.channels.c3.messages.m3.payload.$ref).toBe('#/components/schemas/payload')
    expect(docObj.components.schemas.payload).toBeDefined()
    const validation = await new Parser().parse(optimized)
    expect(validation.diagnostics.filter((d) => d.severity === 0)).toEqual([])
  })

  it('does not reserve component names for $ref-backed entries or overwrite differing x-* extensions', async () => {
    const spec = `asyncapi: 3.0.0
info:
  title: Ref Reservation and Extension Preservation
  version: 1.0.0
channels:
  c1:
    address: a
    messages:
      m1:
        $ref: '#/components/messages/Shared'
      alert:
        x-owner: team-alpha
        payload:
          type: string
  c2:
    address: b
    messages:
      m2:
        payload:
          type: object
          properties:
            id:
              type: integer
      alert:
        x-owner: team-beta
        payload:
          type: string
components:
  messages:
    Shared:
      payload:
        type: object
        properties:
          id:
            type: string
`
    const optimizer = new Optimizer(spec)
    await optimizer.getReport()
    const optimized = optimizer.getOptimizedDocument()
    const docObj = YAML.load(optimized) as Record<string, any>

    expect(docObj.components.schemas.id).toEqual({ type: 'integer' })
    expect(docObj.components.schemas.id_2).toBeUndefined()
    expect(docObj.components.messages.alert['x-owner']).toBe('team-alpha')
    expect(docObj.components.messages.alert_2['x-owner']).toBe('team-beta')
    const validation = await new Parser().parse(optimized)
    expect(validation.diagnostics.filter((d) => d.severity === 0)).toEqual([])
  })
})
