import { describe, expect, test } from 'vitest'
import { MemoryToolContextSchema, projectKeyFromWorkingDirectory } from './agent-persona'

describe('projectKeyFromWorkingDirectory', () => {
  test('returns undefined for missing/blank input', () => {
    expect(projectKeyFromWorkingDirectory(undefined)).toBeUndefined()
    expect(projectKeyFromWorkingDirectory('')).toBeUndefined()
    expect(projectKeyFromWorkingDirectory('   ')).toBeUndefined()
  })

  test('normalizes separators and trailing slashes', () => {
    expect(projectKeyFromWorkingDirectory('C:\\repo\\project\\')).toBe('C:/repo/project')
    expect(projectKeyFromWorkingDirectory('/home/user/project/')).toBe('/home/user/project')
    expect(projectKeyFromWorkingDirectory('/home/user/project///')).toBe('/home/user/project')
  })

  test('keeps a stable key for the same folder', () => {
    expect(projectKeyFromWorkingDirectory('/home/user/project')).toBe(projectKeyFromWorkingDirectory('/home/user/project'))
    expect(projectKeyFromWorkingDirectory('C:\\repo')).toBe(projectKeyFromWorkingDirectory('C:/repo'))
  })

  test('capitalizes the drive letter on Windows paths', () => {
    expect(projectKeyFromWorkingDirectory('c:\\repo')).toBe('C:/repo')
  })

  test('rejects a slash-only path', () => {
    expect(projectKeyFromWorkingDirectory('//')).toBeUndefined()
  })
})

describe('MemoryToolContextSchema project scope', () => {
  test('accepts a project scope with a non-empty key', () => {
    const parsed = MemoryToolContextSchema.parse({
      version: 1,
      enabled: true,
      scope: { type: 'project', projectKey: '/repo/a' },
    })
    expect(parsed.scope).toEqual({ type: 'project', projectKey: '/repo/a' })
  })

  test('rejects an empty project key', () => {
    expect(MemoryToolContextSchema.safeParse({ version: 1, enabled: true, scope: { type: 'project', projectKey: '' } }).success).toBe(false)
  })
})
