import { afterEach, beforeEach, describe, expect, test } from 'bun:test'

import { EventBus } from '../event-bus'

const ENV_KEYS = ['REDIS_URL', 'REDIS_HOST', 'REDIS_PORT', 'REDIS_PASSWORD'] as const

function connectionOf(bus: EventBus): { host?: string; port?: number; db?: number } {
  return (bus as unknown as { getRedisConnection(): { db?: number } }).getRedisConnection()
}

describe('EventBus Redis database index', () => {
  const saved: Record<string, string | undefined> = {}

  beforeEach(() => {
    for (const key of ENV_KEYS) {
      saved[key] = process.env[key]
      delete process.env[key]
    }
  })

  afterEach(() => {
    for (const key of ENV_KEYS) {
      if (saved[key] === undefined) delete process.env[key]
      else process.env[key] = saved[key]
    }
  })

  test('uses the database index from REDIS_URL', () => {
    process.env.REDIS_URL = 'redis://localhost:6379/6'
    const conn = connectionOf(new EventBus())
    expect(conn.host).toBe('localhost')
    expect(conn.port).toBe(6379)
    expect(conn.db).toBe(6)
  })

  test('leaves db unset when REDIS_URL has no path', () => {
    process.env.REDIS_URL = 'redis://localhost:6379'
    expect(connectionOf(new EventBus()).db).toBeUndefined()
  })

  test('ignores a non-numeric REDIS_URL path', () => {
    process.env.REDIS_URL = 'redis://localhost:6379/abc'
    expect(connectionOf(new EventBus()).db).toBeUndefined()
  })

  test('redis.db in config overrides the REDIS_URL index', () => {
    process.env.REDIS_URL = 'redis://localhost:6379/6'
    expect(connectionOf(new EventBus({ redis: { db: 3 } })).db).toBe(3)
  })

  test('undefined keys in config do not erase REDIS_URL values', () => {
    process.env.REDIS_URL = 'redis://cache:6380/6'
    const conn = connectionOf(new EventBus({ redis: { host: undefined, db: undefined } }))
    expect(conn.host).toBe('cache')
    expect(conn.port).toBe(6380)
    expect(conn.db).toBe(6)
  })

  test('redis.db in config applies without REDIS_URL', () => {
    expect(connectionOf(new EventBus({ redis: { host: 'redis', db: 2 } })).db).toBe(2)
  })
})
