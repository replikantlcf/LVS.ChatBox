import { describe, expect, test } from 'vitest'
import { MemoryToolContextSchema, projectKeyFromWorkingDirectory } from './agent-persona'

describe('projectKeyFromWorkingDirectory', () => {
  test('returns undefined for missing/blank input', () => {
    expect(projectKeyFromWorkingDirectory(undefined, 'linux')).toBeUndefined()
    expect(projectKeyFromWorkingDirectory('', 'linux')).toBeUndefined()
    expect(projectKeyFromWorkingDirectory('   ', 'linux')).toBeUndefined()
  })

  test('normalizes separators and trailing slashes', () => {
    expect(projectKeyFromWorkingDirectory('C:\\repo\\project\\', 'linux')).toBe('C:/repo/project')
    expect(projectKeyFromWorkingDirectory('/home/user/project/', 'linux')).toBe('/home/user/project')
    expect(projectKeyFromWorkingDirectory('/home/user/project///', 'linux')).toBe('/home/user/project')
  })

  test('keeps a stable key for the same folder', () => {
    expect(projectKeyFromWorkingDirectory('/home/user/project', 'linux')).toBe(
      projectKeyFromWorkingDirectory('/home/user/project', 'linux')
    )
    expect(projectKeyFromWorkingDirectory('C:\\repo', 'win32')).toBe(projectKeyFromWorkingDirectory('C:/repo', 'win32'))
  })

  test('lowercases case-insensitive platforms, preserves Linux case', () => {
    expect(projectKeyFromWorkingDirectory('C:\\Repo\\Project', 'win32')).toBe('c:/repo/project')
    expect(projectKeyFromWorkingDirectory('c:\\Repo', 'win32')).toBe('c:/repo')
    expect(projectKeyFromWorkingDirectory('/Users/user/Repo', 'darwin')).toBe('/users/user/repo')
    expect(projectKeyFromWorkingDirectory('/home/user/Repo', 'linux')).toBe('/home/user/Repo')
    expect(projectKeyFromWorkingDirectory('c:\\Repo', 'linux')).toBe('c:/Repo')
  })

  test('rejects a slash-only path', () => {
    expect(projectKeyFromWorkingDirectory('//', 'linux')).toBeUndefined()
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
    expect(
      MemoryToolContextSchema.safeParse({ version: 1, enabled: true, scope: { type: 'project', projectKey: '' } })
        .success
    ).toBe(false)
  })
})
