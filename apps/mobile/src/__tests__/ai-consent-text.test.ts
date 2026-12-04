/**
 * The AI consent, text 3 (K-1483, ADR-277 #9; V2, Apple 5.1.2(i)): it names, in both languages, every kind of data the server's
 * consent is to (backend application.yml › keel.consent.third-party-ai.data-types), and that list holds every type a coach tool
 * carries (data/coach/tools.json). The server's own test (ConsentDataTypesTests) holds the list against the tools and purposes;
 * this one holds the words against the list. A type added to a tool without a sentence here fails both.
 */
import * as fs from 'fs';
import * as path from 'path';

import { consentVersion } from '@/consent/consents';
import { t } from '@/copy';
import tools from '../../../../data/coach/tools.json';
import tr from '../../../../data/copy/tr.json';

const ROOT = path.resolve(__dirname, '../../../..');

/** keel.consent.third-party-ai.data-types, as the server reads it (one flow list under third-party-ai). */
function consentedTypes(): string[] {
  const lines = fs.readFileSync(path.join(ROOT, 'backend/src/main/resources/application.yml'), 'utf8').split('\n');
  const at = lines.findIndex((line) => line.trim() === 'third-party-ai:');
  const match = /^\s+data-types: \[(.*)\]$/.exec(lines[at + 1] ?? '');
  if (at < 0 || match === null) throw new Error('keel.consent.third-party-ai.data-types not found');
  return match[1].split(',').map((type) => type.trim());
}

/** Where each type is named in the text: the words a reader meets it by, in English and Turkish. */
const NAMED: Record<string, [RegExp, RegExp]> = {
  'coach question': [/what you write to it/, /ona yazdıkların/],
  'meal note': [/a meal you describe in words/, /bir öğünü yazıyla anlattığında/],
  progress: [/your progress \(the weekly trend weight and how many lifts got stronger\)/, /gelişimini \(haftalık trend kilo ve kaç kaldırışının güçlendiği\)/],
  'training plan': [/today's training plan/, /bugünkü antrenman planını/],
  'meal log': [/meal log/, /öğün kaydın/],
  'workout log': [/workout log/, /antrenman kaydın/],
  'weight log': [/weight log/, /kilo kaydın/],
  'coach memory': [/what you asked it to remember/, /hatırlamasını istediğin/],
};

const english = () => t('consent.third_party_ai.body');
const turkish = () => tr.consent.third_party_ai.body;

test('the server consents to every type a tool carries, and the text has a sentence for each type it consents to', () => {
  const carried = new Set(tools.tools.map((tool) => tool.dataType));
  const consented = consentedTypes();
  for (const type of carried) expect(consented).toContain(type);
  expect(Object.keys(NAMED).sort()).toEqual([...consented].sort());
});

test.each(Object.entries(NAMED))('"%s" is named in English and in Turkish', (_, [en, trWords]) => {
  expect(english()).toMatch(en);
  expect(turkish()).toMatch(trWords);
});

test('both languages name the provider in the same places and say what never goes', () => {
  for (const body of [english(), turkish()]) expect(body.match(/\{provider\}/g)).toHaveLength(2);
  expect(english()).toMatch(/Never your photos, name, email or account, and nothing straight from Apple Health/);
  expect(turkish()).toMatch(/Fotoğrafların, adın, e-postan ya da hesabın asla gitmez; Apple Health'ten doğrudan hiçbir şey gitmez/);
  // The meal photo is retired (#971): text 2 offered to send one, text 3 does not.
  expect(english()).not.toMatch(/analy[sz]e a meal|meal photo/i);
  expect(turkish()).not.toMatch(/analiz|öğün fotoğraf/i);
});

test('both say the provider does not train on it and keeps it 30 days at most, the coach never decides and never saves', () => {
  expect(english()).toMatch(/does not use what it receives through its API to train its models[^.]*up to 30 days to check for abuse/);
  expect(turkish()).toMatch(/modellerini eğitmek için kullanmaz; kötüye kullanımı denetlemek için en fazla 30 gün/);
  expect(english()).toMatch(/explains; it doesn't decide/);
  expect(turkish()).toMatch(/anlatır, karar vermez/);
  expect(english()).toMatch(/never saves anything itself: an entry is saved only when you tap Save/);
  expect(turkish()).toMatch(/kendisi hiçbir şeyi kaydetmez: bir giriş yalnız sen Kaydet'e dokununca kaydedilir/);
  // The button the text names is the card's own (coach.draft.save).
  expect(t('coach.draft.save')).toBe('Save');
  expect(tr.coach.draft.save).toBe('Kaydet');
  expect(english()).toMatch(/30 days at most[^.]*until you delete it\. You can withdraw this in Settings at any time; withdrawing deletes both\./);
  expect(turkish()).toMatch(/en fazla 30 gün kalır[^.]*sen silene kadar\. Bunu Ayarlar'dan istediğin zaman geri çekebilirsin; geri çekmek ikisini de siler\./);
});

test('a new text is a new version in both languages: a yes to 2-draft is asked again (GDPR Art. 7(1))', () => {
  // K1 (K-1487, ADR-277 Ek 10): '3-draft' until the product owner approved text 3 as written (4 Dec 2026).
  expect(consentVersion('THIRD_PARTY_AI')).toBe('3');
  expect(tr.consent.third_party_ai.version).toBe('3');
  // The Turkish title is the English one's, no longer the meal photo's (text 2 said "before analyzing a meal").
  expect(t('consent.third_party_ai.title')).toBe('Before the coach talks with you');
  expect(tr.consent.third_party_ai.title).toBe('Koç seninle konuşmadan önce');
});
