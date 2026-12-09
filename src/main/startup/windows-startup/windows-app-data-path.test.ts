import { describe, expect, it } from 'vitest'
import { ensureWindowsAppDataPath, type WindowsAppDataPathHost } from './windows-app-data-path'

function createHost(overrides: {
  appData?: string
  name?: string
  hasUserDataDirSwitch?: boolean
}): {
  host: WindowsAppDataPathHost
  setCalls: { name: 'appData' | 'userData'; value: string }[]
} {
  const setCalls: { name: 'appData' | 'userData'; value: string }[] = []
  const host: WindowsAppDataPathHost = {
    getPath: () => overrides.appData ?? 'C:\\Users\\alice\\AppData\\Roaming',
    setPath: (name, value) => {
      setCalls.push({ name, value })
    },
    getName: () => overrides.name ?? 'orca',
    commandLine: {
      hasSwitch: (flag) => flag === 'user-data-dir' && Boolean(overrides.hasUserDataDirSwitch)
    }
  }
  return { host, setCalls }
}

describe('ensureWindowsAppDataPath', () => {
  it('pins Windows userData to Coseat even when package.json app name is still orca', () => {
    const { host, setCalls } = createHost({
      appData: 'C:\\Users\\alice\\AppData\\Roaming',
      name: 'orca'
    })
    ensureWindowsAppDataPath(host, {}, 'win32')
    expect(setCalls).toEqual([
      { name: 'userData', value: 'C:\\Users\\alice\\AppData\\Roaming\\Coseat' }
    ])
  })

  it('preserves explicit --user-data-dir overrides', () => {
    const { host, setCalls } = createHost({ hasUserDataDirSwitch: true })
    ensureWindowsAppDataPath(host, {}, 'win32')
    expect(setCalls).toEqual([])
  })
})
