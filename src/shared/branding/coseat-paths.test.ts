import { describe, expect, it } from 'vitest'
import {
  COSEAT_DEV_USER_DATA_DIR_NAME,
  COSEAT_HOME_DOT_DIR,
  getCoseatUserDataDirName,
  getDefaultCoseatPlatformUserDataPath
} from './coseat-paths'

describe('coseat-paths', () => {
  it('resolves isolated platform userData names distinct from upstream Orca', () => {
    expect(COSEAT_HOME_DOT_DIR).toBe('.coseat')
    expect(COSEAT_DEV_USER_DATA_DIR_NAME).toBe('coseat-dev')
    expect(getCoseatUserDataDirName('darwin')).toBe('Coseat')
    expect(getCoseatUserDataDirName('win32')).toBe('Coseat')
    expect(getCoseatUserDataDirName('linux')).toBe('coseat')
  })

  it('computes cross-platform default userData directories', () => {
    expect(getDefaultCoseatPlatformUserDataPath('darwin', '/Users/alice', {})).toBe(
      '/Users/alice/Library/Application Support/Coseat'
    )
    expect(
      getDefaultCoseatPlatformUserDataPath('win32', 'C:\\Users\\alice', {
        APPDATA: 'C:\\Users\\alice\\AppData\\Roaming'
      })
    ).toBe('C:\\Users\\alice\\AppData\\Roaming\\Coseat')
    expect(getDefaultCoseatPlatformUserDataPath('win32', 'C:\\Users\\alice', {})).toBeNull()
    expect(getDefaultCoseatPlatformUserDataPath('linux', '/home/alice', {})).toBe(
      '/home/alice/.config/coseat'
    )
    expect(
      getDefaultCoseatPlatformUserDataPath('linux', '/home/alice', {
        XDG_CONFIG_HOME: '/custom/xdg'
      })
    ).toBe('/custom/xdg/coseat')
  })
})
