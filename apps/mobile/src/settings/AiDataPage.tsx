import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { ProblemText } from '@/components/ProblemText';
import { Text } from '@/components/Text';
import { withdrawConsent } from '@/consent/consents';
import { t } from '@/copy';
import { useAppServices } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { useReadOnFocus } from '@/today/useReadOnFocus';

import { readAiData, standing } from './aiData';
import { Section } from './Section';
import { useAction } from './useAction';

const WORDS = { NoConnection: 'settings.coach.failed' };

/** A change that did not take: named, so the failure is worded and never carries the server's message (V3). */
const refused = (name: 'Refused' | 'NoConnection'): Error => Object.assign(new Error('ai data'), { name });

/** One deletion on the server; throws where it did not happen. */
async function deleted(request: () => Promise<{ response: Response }>): Promise<void> {
  const answer = await request().catch(() => {
    throw refused('NoConnection');
  });
  if (!answer.response.ok) throw refused('Refused');
}

/**
 * Settings › Health and data › the AI consent and the chat (K-1591, ADR-286 #4; before it, Settings › Coach): what an earlier version's
 * coach was given, each with its way back. The consent, with its text word for word (V2; withdrawing deletes the other two on the
 * server), what it was asked to remember, and the conversation. Only what stands is shown; nothing here can be given again.
 */
export function AiDataPage() {
  const { api, consents } = useAppServices();
  const { color } = useTheme();
  const { busy, problem, run } = useAction();
  const [outcome, setOutcome] = useState<string | null>(null);
  // Read whenever the page comes into view, and again after a change.
  const { data, reload } = useReadOnFocus(useCallback(() => readAiData(api), [api]));

  const change = async (action: () => Promise<void>, said: string | null) => {
    setOutcome(null);
    if (!(await run(action, WORDS))) return;
    setOutcome(said);
    reload();
  };
  const withdraw = () =>
    change(async () => {
      await withdrawConsent(api, 'THIRD_PARTY_AI');
      await consents.remember('THIRD_PARTY_AI', 'WITHDRAWN').catch(() => undefined);
    }, null);
  const forget = (item: components['schemas']['CoachMemoryItem']) =>
    change(() => deleted(() => api.DELETE('/v1/coach/memory/{id}', { params: { path: { id: item.id } } })), t('settings.coach.forgot'));
  const clear = () => change(() => deleted(() => api.DELETE('/v1/coach/history')), t('settings.coach.cleared'));

  if (data === null || data === undefined) return null;
  const line = (words: string) => <Text style={[styles.text, { color: color.text }]}>{words}</Text>;
  // Built outside the JSX children (the raw-text guard reads them).
  const unread = data.allowed === null || data.memory === null || data.talked === null;
  const top = standing(data) ? line(t('settings.coach.intro')) : line(t(unread ? 'settings.consents.loadFailed' : 'settings.coach.nothing'));
  const text =
    data.provider === null ? null : (
      // The text as consented to, word for word (versioned), set in paragraphs and the body's ink (tour O80: one long grey block).
      <View style={styles.paragraphs}>
        {paragraphs(t('consent.third_party_ai.body', { provider: data.provider })).map((paragraph) => (
          <Text key={paragraph} testID="consent-paragraph" style={[styles.text, { color: color.text }]}>
            {paragraph}
          </Text>
        ))}
      </View>
    );
  const consent =
    data.allowed !== true ? null : (
      <Section title={t('settings.coach.consent')}>
        {/* Given: said in so many words, not only by the button (tour O81). */}
        <View testID="coach-allowed" style={[styles.allowed, { backgroundColor: color.accentSoft }]}>
          <Icon name="checkmark.circle.fill" tone="accent" size="small" />
          <Text style={[styles.text, styles.itemText, { color: color.text }]}>{t('settings.coach.allowed')}</Text>
        </View>
        {text}
        <Button label={t('settings.coach.withdraw')} variant="secondary" size="sm" onPress={() => void withdraw()} disabled={busy} />
      </Section>
    );
  const items = data.memory ?? [];
  const memory =
    items.length === 0 ? null : (
      <Section title={t('settings.coach.memory')}>
        {items.map((item) => (
          <View key={item.id} style={styles.item}>
            <Text style={[styles.text, styles.itemText, { color: color.text }]}>{item.text}</Text>
            <Button
              label={t('settings.coach.forget')}
              accessibilityLabel={`${t('settings.coach.forget')}: ${item.text}`}
              variant="secondary"
              size="sm"
              onPress={() => void forget(item)}
              disabled={busy}
            />
          </View>
        ))}
      </Section>
    );
  const conversation =
    data.talked !== true ? null : (
      <Section title={t('settings.coach.conversation')}>
        {line(t('settings.coach.conversationLine'))}
        <Button label={t('settings.coach.clear')} variant="secondary" size="sm" onPress={() => void clear()} disabled={busy} />
      </Section>
    );
  return (
    <View style={styles.page}>
      {top}
      {consent}
      {memory}
      {conversation}
      {outcome === null ? null : <ProblemText style={[styles.text, { color: color.muted }]}>{outcome}</ProblemText>}
      {problem === null ? null : <ProblemText style={[styles.text, { color: color.text }]}>{problem}</ProblemText>}
    </View>
  );
}

/** Sentences in pairs: the same words, read a few lines at a time. */
const SENTENCES_A_PARAGRAPH = 2;

function paragraphs(text: string): string[] {
  const sentences = text.split(/(?<=[.!?])\s+(?=\S)/);
  const out: string[] = [];
  for (let at = 0; at < sentences.length; at += SENTENCES_A_PARAGRAPH) out.push(sentences.slice(at, at + SENTENCES_A_PARAGRAPH).join(' '));
  return out;
}

const styles = StyleSheet.create({
  page: { gap: tokens.space.xl },
  paragraphs: { gap: tokens.space.sm },
  allowed: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, padding: tokens.space.sm, borderRadius: tokens.radius.card },
  text: { fontSize: tokens.type.body },
  item: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: tokens.space.md },
  itemText: { flex: 1 },
});
