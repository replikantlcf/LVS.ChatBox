import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { loggerWarn, userDataRoot } = vi.hoisted(() => ({
  loggerWarn: vi.fn(),
  userDataRoot: { current: '' },
}))

vi.mock('electron', () => ({
  app: {
    getPath: vi.fn(() => userDataRoot.current),
  },
}))

vi.mock('../util', () => ({
  getLogger: () => ({
    warn: loggerWarn,
    error: vi.fn(),
    info: vi.fn(),
  }),
}))

vi.mock('./builtin', () => ({
  builtinSkills: [
    {
      metadata: { name: 'seed-skill', description: 'seed' },
      body: 'seed body',
      version: 1,
    },
  ],
}))

import { getBuiltinSkillsDir, syncBuiltinSkills } from './builtin-sync'

describe('syncBuiltinSkills', () => {
  beforeEach(() => {
    userDataRoot.current = fs.mkdtempSync(path.join(os.tmpdir(), 'chatbox-builtin-skills-'))
    loggerWarn.mockClear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    fs.rmSync(userDataRoot.current, { recursive: true, force: true })
  })

  it('seeds the local snapshot and never touches the network', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    await expect(syncBuiltinSkills()).resolves.toBe(false)

    const skillMdPath = path.join(getBuiltinSkillsDir(), 'seed-skill', 'SKILL.md')
    expect(fs.readFileSync(skillMdPath, 'utf-8')).toContain('seed body')
    expect(fetchMock).not.toHaveBeenCalled()
    expect(loggerWarn).not.toHaveBeenCalled()
  })
})
