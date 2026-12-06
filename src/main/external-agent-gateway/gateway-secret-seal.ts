import type { SecretStore } from '../../shared/secure-storage/secret-store'

const SEALED_PREFIX = 'enc:'
const PLAIN_PREFIX = 'plain:'

export function sealGatewaySecret(plain: string, secretStore?: SecretStore | null): string {
  if (!plain) {
    return ''
  }
  try {
    if (secretStore?.isEncryptionAvailable()) {
      return `${SEALED_PREFIX}${secretStore.encryptString(plain).toString('base64')}`
    }
  } catch {
    // Fall back to tagged plaintext when OS keyring is unavailable.
  }
  return `${PLAIN_PREFIX}${Buffer.from(plain, 'utf8').toString('base64')}`
}

export function unsealGatewaySecret(
  stored: string | null | undefined,
  secretStore?: SecretStore | null
): string | null {
  if (!stored) {
    return null
  }
  if (stored.startsWith(SEALED_PREFIX)) {
    try {
      if (!secretStore?.isEncryptionAvailable()) {
        return null
      }
      const cipher = Buffer.from(stored.slice(SEALED_PREFIX.length), 'base64')
      return secretStore.decryptString(cipher)
    } catch {
      return null
    }
  }
  if (stored.startsWith(PLAIN_PREFIX)) {
    try {
      return Buffer.from(stored.slice(PLAIN_PREFIX.length), 'base64').toString('utf8')
    } catch {
      return null
    }
  }
  return stored
}
