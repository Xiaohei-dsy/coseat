import { useEffect, useState } from 'react'
import type { CoseatCloudAccountStatus } from '../../../../shared/external-agents/coseat-cloud-auth-types'
import {
  getCachedCloudAccount,
  getCloudAccount,
  onCloudAccountChanged
} from './coseat-cloud-account-client'

export function useCloudAccountStatus(): {
  account: CoseatCloudAccountStatus | null
  signedIn: boolean
  loading: boolean
} {
  const [account, setAccount] = useState<CoseatCloudAccountStatus | null>(() =>
    getCachedCloudAccount()
  )
  const [loading, setLoading] = useState(() => getCachedCloudAccount() === null)

  useEffect(() => {
    let active = true
    const unsubscribe = onCloudAccountChanged((next) => {
      if (!active) {
        return
      }
      setAccount(next)
      setLoading(false)
    })
    if (getCachedCloudAccount() === null) {
      void getCloudAccount(false)
        .catch(() => undefined)
        .finally(() => {
          if (active) {
            setLoading(false)
          }
        })
    }
    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  return {
    account,
    signedIn: Boolean(account?.signedIn && account.user),
    loading
  }
}
