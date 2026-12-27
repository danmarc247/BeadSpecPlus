import { useSettings } from '../../../contexts/SettingsContext'
import { useLiveModeStore } from '../../../stores/liveModeStore'
import { useOwnCity } from '../../../hooks/useNeedsYou'
import type { NotificationPrefs } from '../../../stores/settingsStore'
import { useHasPlans } from '../../notifications/useHasPlans'
import { SettingsGroup, SwitchRow } from '../parts'

export function NotificationsPage() {
  const { settings, updateSettings } = useSettings()
  const hasPlans = useHasPlans()
  const hasCity = useOwnCity().match !== undefined
  const live = useLiveModeStore(s => s.enabled)
  const prefs = settings.notificationPrefs
  const update = (patch: Partial<NotificationPrefs>) => updateSettings({ notificationPrefs: { ...prefs, ...patch } })
  return (
    <>
      <SettingsGroup>
        <SwitchRow
          label="Show messages"
          description={live
            ? 'Shows a short message in the app and keeps a list under the bell'
            : hasCity ? 'Live is off now, so only messages about agents that need you arrive'
            : 'Works while Live is on. Live is off now, so no messages arrive.'}
          checked={prefs.enabled}
          onChange={enabled => update({ enabled })}
        />
      </SettingsGroup>
      {prefs.enabled && (
        <SettingsGroup title="About what">
          <SwitchRow label="Issues" description="When someone else or an agent closes an issue" checked={prefs.issues} onChange={issues => update({ issues })} />
          {hasPlans && (
            <SwitchRow
              label="Plans and specs"
              description="When all tasks of an OpenSpec plan are done, or the plan is closed"
              checked={prefs.plans}
              onChange={plans => update({ plans })}
            />
          )}
          {hasCity && (
            <SwitchRow
              label="Agents that need you"
              description="When something in Gas City waits for your answer or permission, writes to you, gets stuck or fails. Works without Live."
              checked={prefs.needs}
              onChange={needs => update({ needs })}
            />
          )}
        </SettingsGroup>
      )}
    </>
  )
}
