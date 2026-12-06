import { BookOpen, Radio, Sparkles } from 'lucide-react'
import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import type { SettingsNavSection } from '@/components/settings/navigation/settings-navigation-types'
import type { SettingsNavigationBuildOptions } from './settings-navigation-build-options'

export function buildImCapabilitySettingsSections(
  { isWebClient }: SettingsNavigationBuildOptions,
  t: Translate = translate
): SettingsNavSection[] {
  const showDesktopOnlySettings = !isWebClient
  return [
    ...(showDesktopOnlySettings
      ? [
          {
            id: 'external-gateway',
            title: t('imShell.settings.catGateway', 'Remote Assistants & Gateway'),
            description: t(
              'imShell.settings.catGatewayDesc',
              'Edge relay, remote pairing, and local gateway'
            ),
            icon: Radio,
            searchEntries: [
              {
                title: t('imShell.settings.catGateway', 'Remote Assistants & Gateway'),
                description: t(
                  'imShell.settings.catGatewayDesc',
                  'Edge relay, remote pairing, and local gateway'
                ),
                keywords: t(
                  'imShell.settings.catGatewayKeywords',
                  'gateway relay webhook sse remote pairing external'
                ).split(/\s+/)
              }
            ],
            group: 'capabilities' as const
          },
          {
            id: 'smart-router',
            title: t('imShell.settings.catSmartRouter', 'Smart Routing'),
            description: t(
              'imShell.settings.catSmartRouterDesc',
              'Built-in hosted routing quota and max responders limit'
            ),
            icon: Sparkles,
            searchEntries: [
              {
                title: t('imShell.settings.catSmartRouter', 'Smart Routing'),
                description: t(
                  'imShell.settings.catSmartRouterDesc',
                  'Built-in hosted routing quota and max responders limit'
                ),
                keywords: t(
                  'imShell.settings.catSmartRouterKeywords',
                  'smart router routing hosted quota coseat max responders'
                ).split(/\s+/)
              }
            ],
            group: 'capabilities' as const
          }
        ]
      : []),
    {
      id: 'skills',
      title: t('auto.components.skills.SkillsPage.f43ad6edf3', 'Skills'),
      description: t(
        'settings.skills.description',
        'Browse, install, share, and manage agent skills on this host.'
      ),
      icon: BookOpen,
      searchEntries: [
        {
          title: t('auto.components.skills.SkillsPage.f43ad6edf3', 'Skills'),
          description: t(
            'settings.skills.description',
            'Browse, install, share, and manage agent skills on this host.'
          ),
          keywords: t('settings.skills.keywords', 'skills agent install share manage').split(/\s+/)
        }
      ],
      group: 'capabilities' as const
    }
  ]
}
