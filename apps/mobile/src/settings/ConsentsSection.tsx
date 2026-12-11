import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { ProblemText } from '@/components/ProblemText';
import { Button } from '@/components/Button';
import { Panel } from '@/components/Panel';
import {
  type ConsentStatus,
  connectAppleHealth,
  grantConsent,
  loadConsents,
  type PhoneConsentStatus,
  withdrawConsent,
} from '@/consent/consents';
import { ConsentText } from '@/consent/ConsentText';
import { has, t } from '@/copy';
import { useAppServices } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import { Confirm } from './Confirm';
import { Section } from './Section';
import { useAction } from './useAction';

/** The consents given from the phone. The AI consent joins with its provider (K-511); the server refuses it until then. */
const KINDS = ['HEALTH_DATA', 'APPLE_HEALTH'] as const;
type Kind = (typeof KINDS)[number];

const WORDS = { NoConnection: 'settings.consents.failed', HealthSheetFailed: 'settings.consents.sheetFailed' };

/**
 * Each consent: its state, the text it was given to (View), and Allow or Withdraw (ADR-007: separately, at any time).
 * Withdrawing asks first; withdrawing the health data consent deletes the health entries for good (K-231), so its
 * question says so and offers the export before. Apple Health brings in health data, so it needs the health data consent, and HealthKit in the
 * build. `why` puts the first line of its text, what it reads and what for, under the name without a tap (the Apple Health page: the
 * reason is the first thing to know, the legal words stay behind View). After every change the states are read again from the server, the truth; `onChanged` then tells the screen it holds (K-982).
 */
export function ConsentsSection({ onChanged, only, bare = false, why = false }: { onChanged?: () => void; only?: Kind; bare?: boolean; why?: boolean } = {}) {
  const { api, health, consents, withdrawHealthData, exportData } = useAppServices();
  const { color } = useTheme();
  const [states, setStates] = useState<Partial<Record<Kind, PhoneConsentStatus>> | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [open, setOpen] = useState<Kind | null>(null);
  const [asking, setAsking] = useState<Kind | null>(null);
  const { busy, problem, run } = useAction();
  // On its own page (Settings › Health data consent) the page's title is the heading, and only that consent is shown.
  const heading = bare ? undefined : t('settings.consents.title');

  const load = useCallback(
    () =>
      loadConsents(api).then(
        (found) => {
          setLoadFailed(false);
          setStates(found);
        },
        () => setLoadFailed(true),
      ),
    [api],
  );
  useEffect(() => {
    void load();
  }, [load]);

  // A change that went through is shown at once, as the server answered it; then the states are read again (the
  // truth). If that read fails, the failure shows — never an old state passed off as current.
  const change = async (kind: Kind, to: ConsentStatus, action: () => Promise<void>) => {
    setAsking(null);
    if (!(await run(action, WORDS))) return;
    // The phone knows at once (K-402 review): offline, nothing is read or kept on a consent just withdrawn.
    await consents.remember(kind, to).catch(() => undefined);
    setStates((current) => ({ ...current, [kind]: to }));
    await load();
    onChanged?.(); // Settings' other groups follow the consent (K-982)
  };

  if (states === null) {
    const retry = loadFailed ? <Button label={t('settings.consents.retry')} variant="secondary" size="sm" onPress={() => void load()} /> : null;
    return (
      <Section title={heading}>
        {loadFailed && <Text style={[styles.text, { color: color.text }]}>{t('settings.consents.loadFailed')}</Text>}
        {retry}
      </Section>
    );
  }

  const healthGranted = states.HEALTH_DATA === 'GRANTED';
  const rows = (only === undefined ? KINDS : [only]).map((kind) => {
    const name = t(`settings.consents.${kind}`);
    const granted = states[kind] === 'GRANTED';
    // Given to a text since revised (K-429): not given, and both ways open — allow the text shown now, or withdraw.
    const outdated = states[kind] === 'OUTDATED';
    // Apple Health: only with the health data consent, and where HealthKit is in the build.
    const blocked =
      kind === 'APPLE_HEALTH' && !granted
        ? !health.available
          ? t('settings.consents.unavailable')
          : !healthGranted
            ? t('settings.consents.needsHealthConsent')
            : null
        : null;
    const allow = () => change(kind, 'GRANTED', () => (kind === 'APPLE_HEALTH' ? connectAppleHealth(api, health) : grantConsent(api, kind)));
    const withdrawButton = (
      <Button
        label={t('settings.consents.withdraw')}
        accessibilityLabel={`${t('settings.consents.withdraw')} ${name}`}
        variant="secondary"
        size="sm"
        onPress={() => {
          setOpen(null); // the question first: the long text would push it off the screen
          setAsking(kind);
        }}
        disabled={busy}
      />
    );
    const allowButton =
      blocked === null ? (
        <Button
          label={t('settings.consents.allow')}
          accessibilityLabel={`${t('settings.consents.allow')} ${name}`}
          variant="secondary"
          size="sm"
          onPress={() => void allow()}
          disabled={busy}
        />
      ) : null;
    const toggle = granted ? (
      withdrawButton
    ) : outdated ? (
      <>
        {withdrawButton}
        {allowButton}
      </>
    ) : (
      allowButton
    );
    const status = granted ? 'settings.consents.allowed' : outdated ? 'settings.consents.outdated' : 'settings.consents.notAllowed';
    // The health data consent's withdrawal deletes on the server and on the phone, through the one service that does both.
    const withdraw = () => (kind === 'HEALTH_DATA' ? withdrawHealthData() : withdrawConsent(api, kind));
    const exportFirst =
      kind === 'HEALTH_DATA' ? (
        <Button
          label={t('settings.withdrawConfirm.exportFirst')}
          variant="secondary"
          size="sm"
          onPress={() => void run(exportData, { NoConnection: 'settings.export.failed' })}
          disabled={busy}
        />
      ) : undefined;
    const text = open === kind ? <ConsentText kind={kind} panels /> : null;
    const reason = why && has(`settings.consents.why.${kind}`) ? <Text style={[styles.text, { color: color.text }]}>{t(`settings.consents.why.${kind}`)}</Text> : null;
    const confirm =
      asking === kind ? (
        <Confirm
          title={t(`settings.withdrawConfirm.${kind}.title`)}
          body={t(`settings.withdrawConfirm.${kind}.body`)}
          confirmLabel={t('settings.withdrawConfirm.confirm')}
          keepLabel={t('settings.withdrawConfirm.keep')}
          onConfirm={() => void change(kind, 'WITHDRAWN', withdraw)}
          onKeep={() => setAsking(null)}
          busy={busy}
          aside={exportFirst}
        />
      ) : null;
    return (
      <View key={kind} style={styles.stack}>
        <Panel testID={`consent-${kind}`}>
        <View style={styles.head}>
          <View style={styles.name}>
            <Text style={[styles.text, { color: color.text }]}>{name}</Text>
            <Text style={[styles.small, { color: color.textSecondary }]}>{t(status)}</Text>
          </View>
          <Button
            label={open === kind ? t('settings.consents.hide') : t('settings.consents.view')}
            accessibilityLabel={`${open === kind ? t('settings.consents.hide') : t('settings.consents.view')} ${name}`}
            variant="secondary"
            size="sm"
            onPress={() => setOpen(open === kind ? null : kind)}
          />
          {toggle}
        </View>
        {reason}
        {blocked !== null && <Text style={[styles.small, { color: color.textSecondary }]}>{blocked}</Text>}
        </Panel>
        {text}
        {confirm}
      </View>
    );
  });

  const reloadFailed = loadFailed ? (
    <View style={styles.row}>
      <Text style={[styles.text, { color: color.text }]}>{t('settings.consents.loadFailed')}</Text>
      <Button label={t('settings.consents.retry')} variant="secondary" size="sm" onPress={() => void load()} />
    </View>
  ) : null;
  return (
    <Section title={heading}>
      {rows}
      {problem !== null && <ProblemText style={[styles.text, { color: color.text }]}>{problem}</ProblemText>}
      {reloadFailed}
    </Section>
  );
}

const styles = StyleSheet.create({
  stack: { gap: tokens.space.md },
  row: { borderTopWidth: tokens.border.hairline, paddingTop: tokens.space.sm, gap: tokens.space.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm },
  name: { flex: 1 },
  text: { fontSize: tokens.type.body },
  small: { fontSize: tokens.type.bodySmall },
});
