/**
 * The answers waiting on the phone meet an account (K-1588, ADR-286 #2): an account with its own profile is never written over, a
 * new one gets them, a sign-in with no answer from the server keeps them, and a sign-out takes them off the phone.
 */
import { emptyDraft } from '@/onboarding/draft';
import { createAppServices } from '@/services/appServices';

import { nodeSqlite } from './support/nodeSqlite';

const SESSION = { accessToken: 'a1', accessTokenExpiresAt: '2030-01-01T00:00:00Z', refreshToken: 'r1' };
const PROFILE = {
  goal: 'LOSE_FAT', sex: 'FEMALE', heightCm: 170, birthYear: 1990, programChoice: 'BRING_MY_OWN', units: 'METRIC',
  schedule: { trainingDays: ['MONDAY'], checkInDay: 'MONDAY', timeZone: 'Europe/Istanbul' },
};
const ANSWERS = { ...emptyDraft, planFirst: true, goal: 'BUILD_MUSCLE' as const, weight: '84', healthConsent: 'granted' as const };

async function phone(profile: 'held' | 'none' | 'offline') {
  const items = new Map<string, string>();
  const kv = {
    getItemAsync: async (key: string) => items.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => void items.set(key, value),
    removeItemAsync: async (key: string) => void items.delete(key),
  };
  let session: typeof SESSION | null = null;
  const sent: string[] = [];
  const fetch = async (request: Request) => {
    const path = new URL(request.url).pathname;
    sent.push(`${request.method} ${path}`);
    if (path === '/v1/profile' && profile === 'offline') throw new TypeError('Network request failed');
    if (path === '/v1/profile' && profile === 'held') return Response.json(PROFILE);
    return Response.json({ code: 'NOT_FOUND' }, { status: 404 });
  };
  const open = () =>
    createAppServices({
      baseUrl: 'https://example.test', db: nodeSqlite(), fetch, report: () => {}, kv, locale: 'en-US',
      storage: { load: async () => session, save: async (next) => void (session = next), clear: async () => void (session = null) },
    });
  const services = await open();
  await services.keptAnswers.keep(ANSWERS);
  return { services, items, sent, open };
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

test('an account that has a profile: it opens as it is, nothing is written to it, and the answers leave the phone', async () => {
  const { services, items, sent } = await phone('held');
  await services.session.signIn(SESSION);
  await settle();
  expect(services.profile.current()).toBe('done');
  expect(services.keptAnswers.current()).toBeNull();
  expect(items.has('onboarding.draft')).toBe(false);
  expect(sent.filter((line) => /^(PUT|POST) \/v1\/(profile|program|consents|weigh-ins)/.test(line))).toEqual([]);
});

test('a new account: the answers are still there to be written to it', async () => {
  const { services } = await phone('none');
  await services.session.signIn(SESSION);
  await settle();
  expect(services.profile.current()).toBe('needed');
  expect(services.keptAnswers.current()).toEqual(ANSWERS);
});

test('signed in and no answer to whose profile it is: nothing is lost, also after the app is closed', async () => {
  const { services, open } = await phone('offline');
  await services.session.signIn(SESSION);
  await settle();
  expect(services.profile.current()).toBe('unknown');
  expect((await open()).keptAnswers.current()).toEqual(ANSWERS);
});

test('opened again with no session: the answers wait; a sign-out takes them', async () => {
  const { services, items, open } = await phone('none');
  expect((await open()).keptAnswers.current()).toEqual(ANSWERS);
  await services.session.signIn(SESSION);
  await services.signOut();
  await settle();
  expect(services.keptAnswers.current()).toBeNull();
  expect(items.has('onboarding.draft')).toBe(false);
});
