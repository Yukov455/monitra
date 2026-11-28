import { describe, expect, it } from 'vitest'
import { firstName } from './userName'
import type { User } from './api'

describe('firstName', () => {
  it('uses first word of display_name', () => {
    const user = { id: '1', email: 'a@b.c', display_name: 'Алексей Иванов' } as User
    expect(firstName(user)).toBe('Алексей')
  })

  it('falls back to email local part', () => {
    const user = { id: '1', email: 'demo@monitra.local', display_name: null } as User
    expect(firstName(user)).toBe('Demo')
  })

  it('uses fallback when empty', () => {
    expect(firstName(null)).toBe('друг')
  })
})
