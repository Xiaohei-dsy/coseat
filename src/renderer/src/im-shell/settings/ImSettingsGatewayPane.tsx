import React from 'react'
import { useExternalBots } from '../external-bots/use-external-bots'
import { ImSettingsGatewaySection } from './ImSettingsGatewaySection'

export function ImSettingsGatewayPane(): React.JSX.Element {
  const { agents, gatewayStatus, refresh } = useExternalBots()
  return (
    <ImSettingsGatewaySection
      gatewayStatus={gatewayStatus}
      externalAgents={agents}
      onRefreshExternal={refresh}
    />
  )
}
