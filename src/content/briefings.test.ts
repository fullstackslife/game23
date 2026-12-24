import { describe, expect, it } from 'vitest'
import { MODE_BRIEFINGS, briefingFor, isBriefingMode } from './briefings'

describe('Duel and CTF first-time briefings', () => {
  it('has concise briefings for both versus modes only', () => {
    expect(isBriefingMode('duel')).toBe(true)
    expect(isBriefingMode('ctf')).toBe(true)
    expect(isBriefingMode('classic')).toBe(false)
    expect(briefingFor('classic')).toBeNull()
    expect(briefingFor('duel')?.lines.join(' ')).toContain('Repair')
    expect(briefingFor('duel')?.lines.join(' ')).toContain('Income')
    expect(briefingFor('ctf')?.lines.join(' ')).toContain('9s')
    expect(MODE_BRIEFINGS.ctf.lines.length).toBeGreaterThanOrEqual(4)
  })
})
