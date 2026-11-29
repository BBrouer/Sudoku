import { type ReactNode, useId } from 'react';
import { Screen, Section } from '@/components/Screen';
import { Segmented } from '@/components/ui/segmented';
import { Switch } from '@/components/ui/switch';
import type { Settings } from '@/game/settings';
import { useSettings } from '@/lib/settings-context';

const canVibrate = typeof navigator !== 'undefined' && 'vibrate' in navigator;

export function SettingsScreen({ onBack }: { onBack: () => void }) {
  const { settings, updateSettings } = useSettings();

  const toggle = (key: keyof Settings, label: string, description?: string) => (
    <ToggleRow
      label={label}
      description={description}
      checked={settings[key] as boolean}
      onChange={(v) => updateSettings({ [key]: v })}
    />
  );

  return (
    <Screen title="Settings" onBack={onBack}>
      <Section title="Appearance">
        <Row label="Theme">
          <Segmented
            label="Theme"
            value={settings.theme}
            onChange={(theme) => updateSettings({ theme })}
            options={[
              { value: 'system', label: 'System' },
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
            ]}
          />
        </Row>
        {toggle('showTimer', 'Show timer', 'The time is still recorded when hidden.')}
      </Section>

      <Section title="Mistakes">
        <Row label="Mistake checking">
          <Segmented
            label="Mistake checking"
            value={settings.mistakeChecking}
            onChange={(mistakeChecking) => updateSettings({ mistakeChecking })}
            options={[
              { value: 'instant', label: 'Instant' },
              { value: 'off', label: 'Off' },
            ]}
          />
          <p className="text-xs text-muted-foreground">
            {settings.mistakeChecking === 'instant'
              ? 'Wrong numbers turn red straight away.'
              : 'No feedback while you play. Mistakes are still counted.'}
          </p>
        </Row>
        {canVibrate && toggle('haptics', 'Vibrate on mistakes')}
      </Section>

      <Section title="Highlighting">
        {toggle('highlightPeers', 'Row, column and box', 'Shade the cells related to the selected one.')}
        {toggle('highlightSameDigit', 'Same numbers', 'Shade every cell with the selected number.')}
        {toggle(
          'highlightConflicts',
          'Duplicates',
          'Mark numbers that repeat in a row, column or box, and notes for numbers already placed there.',
        )}
      </Section>

      <Section title="Notes">
        {toggle('autoRemoveNotes', 'Remove notes automatically', 'Placing a number clears it from related notes.')}
      </Section>
    </Screen>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 p-4">
      <span className="text-sm font-medium">{label}</span>
      {children}
    </div>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex items-center gap-4 p-4">
      <label htmlFor={id} className="flex-1">
        <span className="block text-sm font-medium">{label}</span>
        {description && <span className="block text-xs text-muted-foreground">{description}</span>}
      </label>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}
