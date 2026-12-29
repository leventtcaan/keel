/**
 * An account that finished onboarding without the health data consent (K-1594, K-1588): its answers go to /v1/profile/basics, which
 * holds nothing about the body, and it opens on the tabs as any other account that finished.
 */
import { createApiClient } from '@/api/client';
import { type ProfileBasics, createProfileStatus } from '@/onboarding/profileStatus';
import { createUnitsPreference } from '@/units/preference';

import { BASE, PROFILE, memoryKv } from './support/profileServer';

const BASICS: ProfileBasics = { goal: 'BUILD_MUSCLE', experience: 'Y1_3', programChoice: 'BUILD_ONE_FOR_ME', schedule: PROFILE.schedule, units: 'METRIC' };

async function phone({ basics = null as ProfileBasics | null, basicsStatus = 200 } = {}) {
  const sent: string[] = [];
  let held = basics;
  const fetch = async (request: Request) => {
    const path = new URL(request.url).pathname;
    sent.push(`${request.method} ${path}`);
    if (path !== '/v1/profile/basics') return Response.json({ code: 'NOT_FOUND' }, { status: 404 });
    if (request.method === 'PUT') held = (await request.json()) as ProfileBasics;
    if (basicsStatus !== 200) return Response.json({ code: 'X' }, { status: basicsStatus });
    return held === null ? Response.json({ code: 'NOT_FOUND' }, { status: 404 }) : Response.json(held);
  };
  const kv = memoryKv();
  const api = createApiClient({ baseUrl: BASE, accessToken: async () => 'tok', fetch });
  const units = await createUnitsPreference({ kv, api, locale: 'en-US' });
  const read = jest.fn(async () => {});
  return { sent, units, read, status: await createProfileStatus({ kv, api, units, onProfile: read }) };
}

test('no profile, but the basics are there: onboarding is done, with the units and the schedule they hold', async () => {
  const { status, units, read } = await phone({ basics: BASICS });
  await status.refresh();
  expect(status.current()).toBe('done');
  expect(units.current()).toBe('METRIC');
  expect(read).toHaveBeenCalledWith(BASICS);
});

test('neither: onboarding is needed', async () => {
  const { status } = await phone();
  await status.refresh();
  expect(status.current()).toBe('needed');
});

test('an error instead of the basics is not a verdict: nobody is asked the questions again over it', async () => {
  const { status } = await phone({ basicsStatus: 503 });
  await expect(status.refresh()).rejects.toMatchObject({ name: 'ProfileReadFailed' });
  expect(status.current()).toBe('unknown');
});

test('answers without the body are stored as basics, never on the profile; finishing opens the tabs', async () => {
  const { status, sent } = await phone();
  await status.store(BASICS);
  await status.finish();
  expect(sent).toEqual(['PUT /v1/profile/basics']);
  expect(status.current()).toBe('done');
});
