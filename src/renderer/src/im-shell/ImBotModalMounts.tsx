import React, { Suspense } from 'react'
import { lazyWithRetry as lazy } from '@/app-shell/startup/lazy-with-retry'
import { useBotShareReceiveRequest } from '@/components/bots/sharing/bot-share-receive-open'
import { useAppStore } from '@/store'

const BotTemplatesDialog = lazy(() => import('@/components/bots/templates/BotTemplatesDialog'))
const BotShareReceiveFlow = lazy(() =>
  import('@/components/bots/sharing/BotShareReceiveFlow').then((module) => ({
    default: module.BotShareReceiveFlow
  }))
)

// Mirror AppWorkspaceShell's bot modal hosts while devShell has not mounted yet in IM-only startup.
export function ImBotModalMounts(): React.JSX.Element {
  const botTemplatesOpen = useAppStore((state) => state.activeModal === 'bot-templates')
  const botShareReceiveRequest = useBotShareReceiveRequest()
  return (
    <>
      {botTemplatesOpen ? (
        <Suspense fallback={null}>
          <BotTemplatesDialog />
        </Suspense>
      ) : null}
      {botShareReceiveRequest ? (
        <Suspense fallback={null}>
          <BotShareReceiveFlow key={botShareReceiveRequest.key} request={botShareReceiveRequest} />
        </Suspense>
      ) : null}
    </>
  )
}
