/**
 * Consents from the phone (K-312, K-204, ADR-007): a grant names the version of the text the user saw, and the server
 * accepts only its current one. The phone's texts (data/copy/en.json › consent) and the server's versions
 * (backend application.yml › keel.consent.versions) must name the same version, or every grant is refused.
 */
import * as fs from 'fs';
import * as path from 'path';

import { createApiClient } from '@/api/client';
import { consentVersion, coveredVersions, grantConsent, HEALTH_POINTS, loadConsents, withdrawConsent } from '@/consent/consents';
import { has, t } from '@/copy';
import tr from '../../../../data/copy/tr.json';

const ROOT = path.resolve(__dirname, '../../../..');
const BASE = 'https://api.example.test';

function serverVersions(): Record<string, string> {
  const lines = fs.readFileSync(path.join(ROOT, 'backend/src/main/resources/application.yml'), 'utf8').split('\n');
  const at = lines.findIndex((line) => line.trim() === 'versions:');
  const found: Record<string, string> = {};
  for (const line of lines.slice(at + 1)) {
    const match = /^\s+([A-Z_]+): (\S+)$/.exec(line);
    if (match === null) break;
    found[match[1]] = match[2];
  }
  return found;
}

/** The earlier texts a grant still stands for (application.yml › keel.consent.covers): each lists only texts that asked for more. */
function serverCovers(): Record<string, string[]> {
  const lines = fs.readFileSync(path.join(ROOT, 'backend/src/main/resources/application.yml'), 'utf8').split('\n');
  const at = lines.findIndex((line) => line.trim() === 'covers:');
  const found: Record<string, string[]> = {};
  if (at < 0) return found;
  for (const line of lines.slice(at + 1)) {
    const match = /^\s+([A-Z_]+): \[(.*)\]$/.exec(line);
    if (match === null) break;
    found[match[1]] = match[2].split(',').map((version) => version.trim()).filter((version) => version !== '');
  }
  return found;
}

test('the earlier Apple Health text still stands (Levent, 29 Nov): the new one asks for less, so no one is asked again', () => {
  expect(serverCovers()).toEqual({ HEALTH_DATA: ['5', '6', '7', '8'], APPLE_HEALTH: ['1-draft'] });
  expect(coveredVersions('APPLE_HEALTH')).toEqual(['1-draft']);
  expect(coveredVersions('THIRD_PARTY_AI')).toEqual([]);
});

test('the health data texts 5 to 8 still stand for 9 (ADR-130, ADR-275, ADR-276; K-1591): 9 asks for less or the same, so no one is asked again', () => {
  expect(coveredVersions('HEALTH_DATA')).toEqual(['5', '6', '7', '8']);
  expect(t('consent.health_data.points.collected')).not.toMatch(/avoid/i);
  expect(tr.consent.health_data.covers).toBe('5, 6, 7, 8');
});

test('text 7 no longer names what the app stopped collecting: the photo conclusion and the look (ADR-275)', () => {
  expect(t('consent.health_data.points.collected')).not.toMatch(/look|photo/i);
  expect(tr.consent.health_data.points.collected).not.toMatch(/görünüm|fotoğraf/i);
});

test('since text 8 the text no longer names what the server stopped keeping: sleep and active energy (ADR-276)', () => {
  // K1 (K-1591): was '8'; text 9 says the same in the app's new words.
  expect(t('consent.health_data.version')).toBe('9');
  expect(tr.consent.health_data.version).toBe('9');
  expect(t('consent.health_data.points.collected')).not.toMatch(/\bsleep\b|active energy|energy/i);
  expect(tr.consent.health_data.points.collected).not.toMatch(/uyku|aktif enerji|enerji/i);
  // What is still collected is still named.
  expect(t('consent.health_data.points.collected')).toMatch(/weight, waist and steps/);
  expect(tr.consent.health_data.points.collected).toMatch(/kilon, belin ve adımların/i);
});

test('deleting the health data no longer lists sleep among what goes: none is kept (ADR-276)', () => {
  expect(t('settings.withdrawConfirm.HEALTH_DATA.body')).not.toMatch(/\bsleep\b/i);
  expect(tr.settings.withdrawConfirm.HEALTH_DATA.body).not.toMatch(/uyku/i);
  expect(t('settings.withdrawConfirm.HEALTH_DATA.body')).toMatch(/weigh-ins, waist, photo checks, steps, meals/);
});

test('a grant to a covered earlier text reads as given, not OUTDATED; any other earlier text is OUTDATED', async () => {
  const fetch = jest.fn(async () =>
    new Response(
      JSON.stringify([
        { kind: 'APPLE_HEALTH', status: 'GRANTED', textVersion: '1-draft', at: '2026-11-01T00:00:00Z' },
        { kind: 'HEALTH_DATA', status: 'GRANTED', textVersion: '4', at: '2026-11-01T00:00:00Z' },
      ]),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    ),
  );
  const api = createApiClient({ baseUrl: BASE, accessToken: async () => 't', fetch: fetch as unknown as typeof globalThis.fetch });
  const states = await loadConsents(api);
  expect(states.APPLE_HEALTH).toBe('GRANTED');
  expect(states.HEALTH_DATA).toBe('OUTDATED');
});

test.each(['HEALTH_DATA', 'APPLE_HEALTH', 'THIRD_PARTY_AI'] as const)('%s: the text the phone shows is the version the server accepts', (kind) => {
  expect(consentVersion(kind)).toBe(serverVersions()[kind]);
});

/** The health data text as the consent screen reads it: its points, one after the other (version 5: a list, not a paragraph). */
const points = () => HEALTH_POINTS.map((point) => t(`consent.health_data.points.${point}`));
const whole = () => points().join(' ');

test('the health data text is 3 to 4 short points: what is kept, what for, how to withdraw (version 5, Levent 15 Oct)', () => {
  expect(HEALTH_POINTS).toEqual(['collected', 'purpose', 'withdraw', 'scope']);
  for (const text of points()) {
    expect(text).not.toMatch(/^\[missing/);
    // Short: a point is read at a glance, not a paragraph of its own.
    expect(text.split(/\s+/).length).toBeLessThanOrEqual(60);
  }
  // The old paragraph is gone: the screens ask for the points, never for one block.
  expect(has('consent.health_data.body')).toBe(false);
});

test('the health data text says a withdrawal deletes the data it covers (K-429, ADR-037 #36)', () => {
  // K-231: withdrawing deletes for good; the text the consent is given to must say so, not only that the updates stop.
  expect(t('consent.health_data.points.withdraw')).toMatch(/withdraw[^.]*delet/i);
  // Training is not deleted (ADR-007, ConsentWithdrawalDeletionTests): the text must not promise it is.
  expect(t('consent.health_data.points.withdraw')).toMatch(/withdraw[^.]*except your training/i);
  expect(t('consent.health_data.points.withdraw')).toMatch(/updates stop[^.]*allow it again/i);
  expect(consentVersion('HEALTH_DATA')).not.toBe('1-draft');
});

test('the health data text classes data as the code does: the training log is not health data (K-808, ADR-059 #2)', () => {
  // ADR-007/ADR-026: training needs no consent and stays when it is withdrawn, so the opening sentence, which says what
  // the health data is, must not name it (question 57); the privacy policy uses the same classing.
  const [opening] = t('consent.health_data.points.collected').split('.');
  expect(opening).toMatch(/health data/i);
  expect(opening).not.toMatch(/training/i);
  expect(t('consent.health_data.points.withdraw')).toMatch(/training log[^.]*(isn't|is not) health data/i);
});

test('the health data text: sick and pain are health data, traveling, a busy week and a new gym are not and stay (K-1021)', () => {
  // Version 3 listed "away" among the health data and said everything above is deleted; neither is true any more.
  expect(whole()).not.toMatch(/\baway\b/i);
  expect(t('consent.health_data.points.collected')).toMatch(/sick or in pain/i);
  expect(t('consent.health_data.points.scope')).toMatch(/traveling[^.]*busy week[^.]*new gym[^.]*(isn't|aren't|is not|are not) health data/i);
  expect(t('consent.health_data.points.scope')).toMatch(/if you withdraw[^.]*stays[^.]*account/i);
});

test('nothing of the paragraph is dropped: what is kept, what for, never sold, export and delete, imports, withdrawal (K-1032)', () => {
  const kept = t('consent.health_data.points.collected');
  // K1 (ADR-275): text 7 drops the photo conclusion and the look (the app no longer collects them); K1 (ADR-276): text 8 drops
  // sleep and active energy (the server no longer keeps them). Everything else is still named.
  for (const what of ['weight', 'waist', 'steps', 'meals and recipes', 'plan', 'weekly update answers', 'sick or in pain']) {
    expect(kept).toContain(what);
  }
  expect(t('consent.health_data.points.scope')).toMatch(/importing past workouts[^.]*another app[^.]*consent[^.]*weight/i);
  const purpose = t('consent.health_data.points.purpose');
  expect(purpose).toMatch(/weekly updates/i);
  expect(purpose).toMatch(/progress/i);
  // ADR-081 (Levent 15 Oct): the totals we count to learn whether the weekly updates work (the coaching, until text 9, K-1591) are said in the text.
  expect(purpose).toMatch(/also count[^.]*totals across all users[^.]*never per person or by value[^.]*weekly updates work/i);
  expect(purpose).not.toMatch(/nothing else/i);
  expect(purpose).toMatch(/never sell[^.]*ads/i);
  expect(purpose).toMatch(/export or delete[^.]*any time/i);
});

test('a new text is a new version (GDPR Art. 7(1)): version 9 (K-1591), so a yes to version 4 is asked again', () => {
  expect(consentVersion('HEALTH_DATA')).toBe('9');
});

test('a grant the server holds to version 4 reads OUTDATED: not given, asked again, to the text shown now', async () => {
  const answer = { data: [{ kind: 'HEALTH_DATA', status: 'GRANTED', textVersion: '4' }], response: new Response(null, { status: 200 }) };
  expect(await loadConsents({ GET: async () => answer } as never)).toEqual({ HEALTH_DATA: 'OUTDATED' });
  const current = { data: [{ kind: 'HEALTH_DATA', status: 'GRANTED', textVersion: '9' }], response: new Response(null, { status: 200 }) };
  expect(await loadConsents({ GET: async () => current } as never)).toEqual({ HEALTH_DATA: 'GRANTED' });
});

test('a yes to version 8, the text in the store now, still reads GRANTED: 9 asks for the same, so nobody is asked again (K-1591)', async () => {
  const kept = { data: [{ kind: 'HEALTH_DATA', status: 'GRANTED', textVersion: '8' }], response: new Response(null, { status: 200 }) };
  expect(consentVersion('HEALTH_DATA')).not.toBe('8');
  expect(await loadConsents({ GET: async () => kept } as never)).toEqual({ HEALTH_DATA: 'GRANTED' });
});

function server(status = 200) {
  const seen: { method: string; path: string; body: unknown }[] = [];
  const fetch = jest.fn(async (request: Request) => {
    seen.push({ method: request.method, path: request.url.slice(BASE.length), body: await request.json() });
    const body = status === 200 ? { kind: 'HEALTH_DATA', status: 'GRANTED' } : { code: 'VALIDATION_FAILED', message: 'x' };
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  });
  return { fetch, seen };
}

test('a grant is a PUT of the version shown, and nothing else (no provider for the health consents)', async () => {
  const fake = server();
  await grantConsent(createApiClient({ baseUrl: BASE, accessToken: async () => 't', fetch: fake.fetch }), 'HEALTH_DATA');
  expect(fake.seen).toEqual([{ method: 'PUT', path: '/v1/consents/HEALTH_DATA', body: { textVersion: consentVersion('HEALTH_DATA') } }]);
});

test('a refused grant throws: the screen must not go on as if the consent were given', async () => {
  const fake = server(400);
  const api = createApiClient({ baseUrl: BASE, accessToken: async () => 't', fetch: fake.fetch });
  await expect(grantConsent(api, 'APPLE_HEALTH')).rejects.toThrow('400');
});

test('no answer is NoConnection, an answer that refuses is ConsentRefused: the screen words them differently', async () => {
  const offline = createApiClient({ baseUrl: BASE, accessToken: async () => 't', fetch: async () => { throw new TypeError('Network request failed'); } });
  await expect(grantConsent(offline, 'HEALTH_DATA')).rejects.toMatchObject({ name: 'NoConnection' });
  const refusing = createApiClient({ baseUrl: BASE, accessToken: async () => 't', fetch: server(400).fetch });
  await expect(grantConsent(refusing, 'HEALTH_DATA')).rejects.toMatchObject({ name: 'ConsentRefused' });
});

test('a withdrawal is a DELETE of that consent', async () => {
  const fake = server();
  const fetch = jest.fn(async (request: Request) => {
    fake.seen.push({ method: request.method, path: request.url.slice(BASE.length), body: null });
    return new Response(JSON.stringify({ kind: 'HEALTH_DATA', status: 'WITHDRAWN' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  });
  await withdrawConsent(createApiClient({ baseUrl: BASE, accessToken: async () => 't', fetch }), 'HEALTH_DATA');
  expect(fake.seen).toEqual([{ method: 'DELETE', path: '/v1/consents/HEALTH_DATA', body: null }]);
});

// K-1271, ADR-098 #4: sleep and active energy are no longer read from Apple Health, so no text says they are, and the
// consent text is a new version (a yes to version 1-draft was a yes to reading them).
describe('what Apple Health is read for is what the texts say (K-1271)', () => {
  const english = () => [
    t('consent.apple_health.body'),
    t('settings.consents.why.APPLE_HEALTH'),
    t('health.jit.reads'),
    t('permissions.healthRead'),
  ];
  const turkish = () => [tr.consent.apple_health.body, tr.settings.consents.why.APPLE_HEALTH, tr.health.jit.reads, tr.permissions.healthRead];

  test.each([
    ['English', english],
    ['Turkish', turkish],
  ])('%s: the consent, the Settings line, the card and the iOS permission text do not name sleep, active energy, workouts or the calorie cut', (_, texts) => {
    // The sentence about adding your own workouts to Apple Health is the separate write choice, not a read. K1 (K-1443, ADR-245, the
    // founder's decision of 2 Dec): iOS's own permission text names the cardio workouts read at a timed cardio's end (asked there, apart); nothing else does.
    const apart = /(reads your steps, weight and cardio workouts|adımlarını, kilonu ve kardiyo egzersizlerini okur)/;
    for (const text of texts().map((one) => one.replace(/(Adding your logged workouts|Kaydettiğin antrenmanları)[^.]*\./, '').replace(apart, ''))) {
      expect(text).not.toMatch(/\bsleep\b|active energy|workout|\buyku|aktif enerji|antrenman|calorie cut|kalori kısıtı|definasyon/i);
    }
  });

  test('they name what is read: steps and weight', () => {
    for (const text of english()) expect(text.toLowerCase()).toMatch(/steps.*weight|weight.*steps/);
  });

  test('a new text is a new version: a yes to 1-draft is asked again', () => {
    expect(consentVersion('APPLE_HEALTH')).toBe('2');
    expect(tr.consent.apple_health.version).toBe('2');
  });
});

/**
 * What a withdrawal deletes on the server (the listeners of ConsentWithdrawn in profile, measurement, nutrition and decision), each by
 * its own name: it can't be undone, so the question says it all first. The program and the workouts are not among them (K-1591).
 */
test('the question before the withdrawal names everything the server deletes, in both languages', () => {
  const en = t('settings.withdrawConfirm.HEALTH_DATA.body');
  for (const word of ['height', 'sex', 'birth year', 'activity', 'recipes', 'your own foods', 'weekly updates', 'plan']) expect(en).toContain(word);
  const words = tr.settings.withdrawConfirm.HEALTH_DATA.body;
  for (const word of ['boy', 'cinsiyet', 'doğum yılı', 'aktivite', 'tarifler', 'kendi eklediğin yiyecekler', 'haftalık güncellemeler', 'plan']) expect(words).toContain(word);
});
