import { afterEach, describe, expect, spyOn, test } from 'bun:test'
import { ValidationError } from 'elysia'
import { VisionCore } from '@getvision/core'
import { z } from 'zod'

import { close, createVision, type ErrorLogContext, type VisionConfig } from '../index'

const SECRET = 'SECRET-123'

type ErrorLog = NonNullable<VisionConfig['vision']>['errorLog']
type App = ReturnType<typeof createApp>

const apps: unknown[] = []

function createApp(vision: VisionConfig['vision']) {
  const app = createVision({ service: { name: 't' }, vision })
    .post('/x', () => 'ok', {
      body: z.object({ id: z.string().uuid(), secret: z.string() }),
    })
    .post('/boom', () => {
      throw new Error('boom')
    })
  apps.push(app)
  return app
}

function appWith(errorLog: ErrorLog) {
  return createApp({ enabled: false, errorLog })
}

function rejectedBody(app: App) {
  return app.handle(
    new Request('http://localhost/x', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: 'nope', secret: SECRET }),
    })
  )
}

/** Plain JSON.stringify drops Error message and stack, which would hide a leak through them. */
function serialize(value: unknown): string {
  const seen = new WeakSet<object>()
  return JSON.stringify(value, (_key, v: unknown) => {
    if (typeof v !== 'object' || v === null) return v
    if (seen.has(v)) return '[seen]'
    seen.add(v)
    return v instanceof Error ? { ...v, message: v.message, stack: v.stack } : v
  })
}

function spyConsoleError() {
  return spyOn(console, 'error').mockImplementation(() => {})
}

afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => close(app)))
})

describe('vision.errorLog', () => {
  test.each([['summary' as const], [undefined]])(
    'errorLog=%p keeps a rejected body out of the error log',
    async (errorLog) => {
      const app = appWith(errorLog)
      const spy = spyConsoleError()
      try {
        await rejectedBody(app)
        const logged = serialize(spy.mock.calls)
        expect(spy).toHaveBeenCalledTimes(1)
        expect(logged).not.toContain(SECRET)
        const line = String(spy.mock.calls[0]?.[0])
        expect(line).toContain('ERR request failed')
        expect(line).toContain('id')
        expect(line).toContain('Invalid UUID')
      } finally {
        spy.mockRestore()
      }
    }
  )

  test('errorLog=full writes the error as Elysia built it', async () => {
    const app = appWith('full')
    const spy = spyConsoleError()
    try {
      await rejectedBody(app)
      expect(spy).toHaveBeenCalledTimes(1)
      expect(spy.mock.calls[0]?.[1]).toBeInstanceOf(ValidationError)
      expect(serialize(spy.mock.calls)).toContain(SECRET)
    } finally {
      spy.mockRestore()
    }
  })

  test('errorLog=off writes nothing', async () => {
    const app = appWith('off')
    const spy = spyConsoleError()
    try {
      await rejectedBody(app)
      expect(spy).not.toHaveBeenCalled()
    } finally {
      spy.mockRestore()
    }
  })

  test('a formatter receives the error and code and its line is what gets logged', async () => {
    const seen: ErrorLogContext[] = []
    const app = appWith((ctx) => {
      seen.push(ctx)
      return `custom code=${ctx.code}`
    })
    const spy = spyConsoleError()
    try {
      await rejectedBody(app)
      expect(seen).toHaveLength(1)
      expect(seen[0]?.code).toBe('VALIDATION')
      expect(seen[0]?.error).toBeInstanceOf(ValidationError)
      expect(spy.mock.calls).toEqual([['custom code=VALIDATION']])
    } finally {
      spy.mockRestore()
    }
  })

  test('a formatter returning null writes nothing', async () => {
    const app = appWith(() => null)
    const spy = spyConsoleError()
    try {
      await rejectedBody(app)
      expect(spy).not.toHaveBeenCalled()
    } finally {
      spy.mockRestore()
    }
  })

  test('errorLog=summary keeps the message and stack of an ordinary error', async () => {
    const app = appWith('summary')
    const spy = spyConsoleError()
    try {
      await app.handle(new Request('http://localhost/boom', { method: 'POST' }))
      expect(spy).toHaveBeenCalledTimes(1)
      const [line, stack] = spy.mock.calls[0] ?? []
      expect(String(line)).toContain('error=boom')
      expect(typeof stack).toBe('string')
      expect(String(stack)).toContain('Error: boom')
    } finally {
      spy.mockRestore()
    }
  })

  test('errorLog=summary keeps a rejected body out of the trace error event', async () => {
    const start = spyOn(VisionCore.prototype, 'start').mockResolvedValue(undefined)
    const app = createApp({ enabled: true, port: 59_871, logging: false })
    const tracer = app.decorator.visionCore!.getTracer()
    const addEvent = spyOn(tracer, 'addEvent')
    const spy = spyConsoleError()
    try {
      await rejectedBody(app)
      const errorEvents = addEvent.mock.calls.filter(([, name]) => name === 'error')
      expect(errorEvents).toHaveLength(1)
      expect(serialize(errorEvents)).toContain('Invalid UUID')
      expect(serialize(errorEvents)).not.toContain(SECRET)
      expect(serialize(spy.mock.calls)).not.toContain(SECRET)
    } finally {
      spy.mockRestore()
      addEvent.mockRestore()
      start.mockRestore()
    }
  })
})
