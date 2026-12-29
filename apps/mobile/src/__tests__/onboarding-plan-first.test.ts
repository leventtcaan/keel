/**
 * The plan before the account (K-1588, ADR-286 #2, ADR-287): the walk before sign-in, what the plan is asked for, the answers kept
 * on the phone until an account has them, and how they reach that account. The screens are onboarding-plan-first-flow.test.tsx.
 */
import type { ApiClient } from '@/api/client';
import { consentVersion } from '@/consent/consents';
import { type Draft, emptyDraft, profileReady, toProfile, withoutHealth } from '@/onboarding/draft';
import { createKeptAnswers } from '@/onboarding/keptAnswers';
import { LONGEST_FIRST_WALK, answered, walkAfterAccount, walkBeforeAccount } from '@/onboarding/planFirst';
import { previewRequest, readPreview } from '@/onboarding/planPreview';
import { type SaveOptions, saveAnswers } from '@/onboarding/saveAnswers';

const THIS_YEAR = 2026;
const NOW = new Date('2026-12-29T10:00:00Z');
const ZONE = 'Europe/Istanbul';

const body = { height: { cm: '180', feet: '', inches: '' }, birthYear: '1998', sex: 'MALE', activityLevel: 'ACTIVE', weight: '84' } as const;
const built: Draft = {
  ...emptyDraft,
  planFirst: true,
  goal: 'BUILD_MUSCLE',
  experience: 'Y1_3',
  programChoice: 'BUILD_ONE_FOR_ME',
  equipment: 'DUMBBELLS_AND_BENCH',
  trainingDays: ['MONDAY', 'THURSDAY'],
  healthConsent: 'granted',
  ...body,
  ids: { weighIn: 'weigh-1', waist: 'waist-1' },
};
const own: Draft = { ...built, programChoice: 'BRING_MY_OWN', equipment: null };
const log: Draft = { ...own, justLog: true };
const declined = (draft: Draft): Draft => ({ ...draft, ...withoutHealth, healthConsent: 'declined' });

describe('the walk before the account', () => {
  test('a program built: eight questions, the consent before anything about the body', () => {
    expect(walkBeforeAccount(built)).toEqual(['goal', 'experience', 'program', 'equipment', 'days', 'consent', 'about', 'activity']);
    expect(LONGEST_FIRST_WALK).toBe(8);
  });

  test.each([['a program of their own', own], ['only logging', log]])('%s: no equipment and no days are asked', (_, draft) => {
    expect(walkBeforeAccount(draft)).toEqual(['goal', 'experience', 'program', 'consent', 'about', 'activity']);
  });

  test('without the consent nothing about the body or the day is asked', () => {
    expect(walkBeforeAccount(declined(built))).toEqual(['goal', 'experience', 'program', 'equipment', 'days', 'consent']);
    expect(walkBeforeAccount(declined(log))).toEqual(['goal', 'experience', 'program', 'consent']);
  });

  test('a program of their own is brought in once there is an account to keep it; nobody else has a question left', () => {
    expect(walkAfterAccount(own).slice(0, 2)).toEqual(['ownProgram', 'review']);
    expect(walkAfterAccount(built)).toEqual([]);
    expect(walkAfterAccount(log)).toEqual([]);
  });

  test('18 or older is said once and the birth year still counts: a year under 18 goes no further (ADR-027 #13)', () => {
    const young = { ...built, adult: true, birthYear: String(THIS_YEAR - 17) };
    expect(answered(young, 'METRIC', THIS_YEAR)).toBe(false);
    expect(profileReady(young, 'METRIC', THIS_YEAR)).toBe(false);
    expect(() => toProfile(young, { units: 'METRIC', timeZone: ZONE, thisYear: THIS_YEAR })).toThrow();
  });

  test('answered: every question of this walk, no more', () => {
    for (const draft of [built, own, log, declined(built), declined(log)]) expect(answered(draft, 'METRIC', THIS_YEAR)).toBe(true);
    expect(answered({ ...built, equipment: null }, 'METRIC', THIS_YEAR)).toBe(false);
    expect(answered({ ...built, weight: '' }, 'METRIC', THIS_YEAR)).toBe(false);
    expect(answered({ ...built, birthYear: '2012' }, 'METRIC', THIS_YEAR)).toBe(false);
    expect(answered({ ...emptyDraft, planFirst: true }, 'METRIC', THIS_YEAR)).toBe(false);
  });
});

describe('what the plan is asked for', () => {
  test('the days, the equipment and the body answers with the version of the text agreed to', () => {
    expect(previewRequest(built, 'METRIC', ZONE)).toEqual({
      timeZone: ZONE,
      trainingDays: ['MONDAY', 'THURSDAY'],
      equipment: 'DUMBBELLS_AND_BENCH',
      health: { consentTextVersion: consentVersion('HEALTH_DATA'), sex: 'MALE', birthYear: 1998, heightCm: 180, weightKg: 84, activityLevel: 'ACTIVE' },
    });
  });

  test('without the consent no health data goes, even when it is still in the draft', () => {
    expect(previewRequest({ ...built, healthConsent: 'declined' }, 'METRIC', ZONE)).toEqual({
      timeZone: ZONE,
      trainingDays: ['MONDAY', 'THURSDAY'],
      equipment: 'DUMBBELLS_AND_BENCH',
    });
  });

  test('only logging, or a program of their own: the food alone; without the consent there is nothing to ask', () => {
    for (const draft of [log, own]) {
      expect(Object.keys(previewRequest(draft, 'METRIC', ZONE) ?? {}).sort()).toEqual(['health', 'timeZone']);
      expect(previewRequest(declined(draft), 'METRIC', ZONE)).toBeNull();
    }
  });

  test('imperial answers go out metric, rounded once', () => {
    const imperial: Draft = { ...built, height: { cm: '', feet: '5', inches: '11' }, weight: '180' };
    expect(previewRequest(imperial, 'IMPERIAL', ZONE)?.health).toMatchObject({ heightCm: 180, weightKg: 81.65 });
  });

  test('no connection and a server that refuses are told apart; neither throws', async () => {
    const request = previewRequest(built, 'METRIC', ZONE)!;
    const api = (POST: jest.Mock) => ({ POST }) as unknown as ApiClient;
    await expect(readPreview(api(jest.fn().mockRejectedValue(new TypeError('x'))), request)).resolves.toEqual({ kind: 'offline' });
    await expect(readPreview(api(jest.fn().mockResolvedValue({ response: { status: 429 } })), request)).resolves.toEqual({ kind: 'failed' });
    const POST = jest.fn().mockResolvedValue({ data: { firstWorkout: undefined }, response: { status: 200 } });
    await expect(readPreview(api(POST), request)).resolves.toEqual({ kind: 'ready', plan: { firstWorkout: undefined } });
    expect(POST).toHaveBeenCalledWith('/v1/auth/plan-preview', { body: request });
  });
});

describe('the answers kept on the phone until an account has them', () => {
  const phone = () => {
    const items = new Map<string, string>();
    return {
      items,
      getItemAsync: async (key: string) => items.get(key) ?? null,
      setItemAsync: async (key: string, value: string) => void items.set(key, value),
      removeItemAsync: async (key: string) => void items.delete(key),
    };
  };
  const report = jest.fn();

  test('the app closed and opened again: the same answers, with the same record ids', async () => {
    const kv = phone();
    await (await createKeptAnswers({ kv, report })).keep(built);
    expect((await createKeptAnswers({ kv, report })).current()).toEqual(built);
  });

  test('the last answer kept is the one that stays, however the writes end', async () => {
    const kv = phone();
    const slow = { ...kv, setItemAsync: jest.fn(async (key: string, value: string) => {
      if (slow.setItemAsync.mock.calls.length === 1) await new Promise((resolve) => setTimeout(resolve, 5));
      kv.items.set(key, value);
    }) };
    const kept = await createKeptAnswers({ kv: slow, report });
    await Promise.all([kept.keep({ ...built, weight: '80' }), kept.keep(built)]);
    expect((await createKeptAnswers({ kv, report })).current()?.weight).toBe('84');
  });

  test('forgotten: gone from the phone, a write still on its way with it', async () => {
    const kv = phone();
    const kept = await createKeptAnswers({ kv, report });
    void kept.keep(built);
    await kept.forget();
    expect(kept.current()).toBeNull();
    expect(kv.items.size).toBe(0);
  });

  test.each([['an older text', '"0"'], ['no text named', 'null']])('a consent given to %s is asked again; the other answers stay', async (_, version) => {
    const kv = phone();
    await (await createKeptAnswers({ kv, report })).keep(built);
    const kept = kv.items.get('onboarding.draft')!;
    const older = kept.replace(`"consentText":"${consentVersion('HEALTH_DATA')}"`, `"consentText":${version}`);
    expect(older).not.toBe(kept);
    kv.items.set('onboarding.draft', older);
    const current = (await createKeptAnswers({ kv, report })).current();
    expect(current).toEqual({ ...built, healthConsent: null });
    expect(answered(current!, 'METRIC', THIS_YEAR)).toBe(false);
    expect(previewRequest(current!, 'METRIC', ZONE)).not.toHaveProperty('health');
  });

  test('what cannot be read as answers is no answers', async () => {
    const kv = phone();
    for (const broken of ['{', '[]', 'null', '{"version":0,"draft":{}}']) {
      kv.items.set('onboarding.draft', broken);
      expect((await createKeptAnswers({ kv, report })).current()).toBeNull();
    }
  });
});

describe('the profile the answers make', () => {
  test('without the consent it holds nothing about the body', () => {
    const profile = toProfile(declined(built), { units: 'METRIC', timeZone: ZONE, thisYear: THIS_YEAR });
    for (const field of ['sex', 'heightCm', 'birthYear', 'activityLevel']) expect(profile).not.toHaveProperty(field);
    expect(profile.schedule.trainingDays).toEqual(['MONDAY', 'THURSDAY']);
  });

  test('only logging, or a program not brought in yet, has no training days', () => {
    for (const draft of [log, own]) {
      expect(profileReady(draft, 'METRIC', THIS_YEAR)).toBe(true);
      expect(toProfile(draft, { units: 'METRIC', timeZone: ZONE, thisYear: THIS_YEAR })).toMatchObject({ programChoice: 'BRING_MY_OWN', schedule: { trainingDays: [] } });
    }
  });
});

describe('the answers written to the account, right after sign-in', () => {
  type Call = [method: string, path: string, body?: unknown];
  /** A server that keeps what it is sent; `fail` names a path that answers 503 once. */
  function server({ program = null as unknown, fail = '' } = {}) {
    const calls: Call[] = [];
    let failing = fail;
    const ok = (data: unknown) => ({ data, response: { ok: true, status: 200 } });
    const answer = (method: string) => async (path: string, init?: { body?: unknown; params?: { path?: { kind?: string } } }) => {
      calls.push([method, path, init?.body]);
      if (path === failing) {
        failing = '';
        return { response: { ok: false, status: 503 } };
      }
      if (method === 'GET' && path === '/v1/program') return program === null ? { response: { ok: false, status: 404 } } : ok(program);
      if (path === '/v1/program/generate') return ok({ source: 'GENERATED', days: [] });
      if (path === '/v1/first-weeks') return ok({ firstCallOn: '2027-01-04' });
      return ok({});
    };
    return { calls, api: { GET: answer('GET'), PUT: answer('PUT'), POST: answer('POST') } as unknown as ApiClient };
  }
  function run(draft: Draft, { api, calls }: ReturnType<typeof server>, over: Partial<SaveOptions> = {}) {
    const options: SaveOptions = {
      draft,
      api,
      units: 'METRIC',
      now: NOW,
      timeZone: ZONE,
      profile: { store: async (profile) => (calls.push(['STORE', '/v1/profile', profile]), profile) },
      queue: { record: async (record) => (calls.push(['RECORD', record.kind, record.body]), true), drain: async () => void calls.push(['DRAIN', '']) },
      consents: { remember: async () => {}, held: async () => false },
      withdrawHealthData: async () => void calls.push(['WITHDRAW', '']),
      keepFirstCall: async () => {},
      report: () => {},
      ...over,
    };
    return saveAnswers(options);
  }
  const paths = (calls: Call[]) => calls.map(([method, path]) => `${method} ${path}`.trim());

  test('the consent first, then the profile, the weigh-in and the program for the kit', async () => {
    const at = server();
    await expect(run(built, at)).resolves.toBe('saved');
    expect(paths(at.calls).slice(0, 3)).toEqual(['PUT /v1/consents/{kind}', 'STORE /v1/profile', 'RECORD weighIn']);
    expect(at.calls[0][2]).toEqual({ textVersion: consentVersion('HEALTH_DATA') });
    expect(at.calls.find(([, path]) => path === '/v1/program/generate')?.[2]).toEqual({ trainingDays: ['MONDAY', 'THURSDAY'], equipment: 'DUMBBELLS_AND_BENCH' });
    expect(paths(at.calls)).toContain('PUT /v1/profile/plan-seen');
  });

  test('without the consent: none recorded, no weigh-in, nothing about the body in anything sent', async () => {
    const at = server();
    await expect(run(declined(built), at)).resolves.toBe('saved');
    expect(paths(at.calls)).not.toContain('PUT /v1/consents/{kind}');
    expect(paths(at.calls)).not.toContain('PUT /v1/profile/plan-seen'); // there is no weekly update to start
    expect(at.calls.filter(([method]) => method === 'RECORD')).toEqual([]);
    expect(JSON.stringify(at.calls)).not.toMatch(/heightCm|birthYear|"sex"|"kg"|weightKg|activityLevel/);
  });

  test('declined now, with a grant an earlier walk left on the account: taken back before anything else', async () => {
    const at = server();
    await run(declined(built), at, { consents: { remember: async () => {}, held: async () => true } });
    expect(paths(at.calls)[0]).toBe('WITHDRAW');
  });

  test('a consent the server did not record stops there: no answer is sent', async () => {
    const at = server({ fail: '/v1/consents/{kind}' });
    await expect(run(built, at)).rejects.toMatchObject({ name: 'ConsentRefused' });
    expect(at.calls).toHaveLength(1);
  });

  test('tried again after a failure: the same record id, and a program already there is not built again', async () => {
    const first = server({ fail: '/v1/program/generate' });
    await expect(run(built, first)).rejects.toMatchObject({ name: 'ServerError' });
    const again = server({ program: { source: 'GENERATED', days: [] } });
    await expect(run(built, again)).resolves.toBe('saved');
    const id = (calls: Call[]) => (calls.find(([method]) => method === 'RECORD')?.[2] as { clientId: string }).clientId;
    expect(id(again.calls)).toBe(id(first.calls));
    expect(paths(again.calls)).not.toContain('POST /v1/program/generate');
  });

  test('a program of their own: the answers are saved, then it is asked for; set aside for later, or only logging, no program is made', async () => {
    const waiting = server();
    await expect(run(own, waiting)).resolves.toBe('ownProgram');
    expect(paths(waiting.calls)).toContain('STORE /v1/profile');
    for (const draft of [{ ...own, ownLater: true }, log]) {
      const at = server();
      await expect(run(draft, at)).resolves.toBe('saved');
      expect(paths(at.calls)).not.toContain('POST /v1/program/generate');
    }
  });
});
