import { NativeTabs } from 'expo-router/unstable-native-tabs';
import { useState } from 'react';

import { t } from '@/copy';
import { AddSheet } from '@/navigation/AddSheet';
import { ADD, TABS } from '@/navigation/tabs';
import { useReturnPrompt } from '@/return/useReturnPrompt';
import { useTheme } from '@/theme/theme';

/**
 * The tab bar is the system layer (ADR-016): native tabs — Liquid Glass on iOS 26, the standard bar before — with the
 * system background. The brand colour appears only on the selected tab. The tabs are up only for someone signed in, onboarded
 * and past the gate, so this is where the app, on opening, asks the server whether to ask about coming back (K-981).
 * The "+" beside them (ADR-286) cannot be selected: the bar only tells of the tap, and the add sheet opens over the tab in view.
 */
export default function TabsLayout() {
  const { color } = useTheme();
  const [adding, setAdding] = useState(false);
  useReturnPrompt();
  const sheet = adding ? <AddSheet onClose={() => setAdding(false)} /> : null;
  return (
    <>
      <NativeTabs tintColor={color.accent}>
        {TABS.map((tab) => (
          <NativeTabs.Trigger key={tab.name} name={tab.name}>
            <NativeTabs.Trigger.Label>{t(tab.titleKey)}</NativeTabs.Trigger.Label>
            <NativeTabs.Trigger.Icon sf={tab.icon} />
          </NativeTabs.Trigger>
        ))}
        <NativeTabs.Trigger name={ADD.name} role="search" disabled accessibilityLabel={t(ADD.titleKey)} listeners={{ tabPress: () => setAdding(true) }}>
          <NativeTabs.Trigger.Label>{t(ADD.titleKey)}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={ADD.icon} />
        </NativeTabs.Trigger>
      </NativeTabs>
      {sheet}
    </>
  );
}
