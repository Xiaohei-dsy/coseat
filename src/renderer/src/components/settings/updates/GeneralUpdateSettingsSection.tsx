import type React from 'react'
import { useEffect, useState } from 'react'
import { SearchableSetting } from '../section-layout/SearchableSetting'
import { SettingsGroup } from '../section-layout/SettingsGroup'
import { useTranslate } from '@/i18n/use-translate'

// Downstream Coseat standalone build retains About/version display without upstream Orca auto-updater controls.
export function GeneralUpdateSettingsSection({
  headerAction,
  children
}: { headerAction?: React.ReactNode; children?: React.ReactNode } = {}): React.JSX.Element {
  const t = useTranslate()
  const [appVersion, setAppVersion] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void window.api.updater.getVersion().then((version) => {
      if (!cancelled) {
        setAppVersion(version)
      }
    })
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <SettingsGroup
      key="updates"
      title={t('settings.general.about.title', 'About')}
      action={headerAction ? <div className="pe-2">{headerAction}</div> : undefined}
    >
      <SearchableSetting
        title={t('settings.general.about.title', 'About')}
        description={t(
          'imShell.settings.about.standaloneNotice',
          'Automatic updates are disabled in this standalone build.'
        )}
        keywords={['about', 'version']}
        className="space-y-1.5 py-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm font-medium">
            {t('settings.general.about.version', 'Coseat {{version}}', {
              version: appVersion ?? '…'
            })}
          </span>
        </div>
        <p className="text-xs text-muted-foreground">
          {t(
            'imShell.settings.about.standaloneNotice',
            'Automatic updates are disabled in this standalone build.'
          )}
        </p>
      </SearchableSetting>
      {children}
    </SettingsGroup>
  )
}
