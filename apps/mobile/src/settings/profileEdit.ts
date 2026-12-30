/**
 * Changing one answer of the profile after onboarding (K-1062). The contract has one write, `PUT /v1/profile`, which replaces
 * the profile whole, so a change is read-modify-write in one go: the profile is read now, `change` says what is different,
 * and the whole of it goes back, the rest as the server just gave it. Nothing is written from a copy kept earlier on a screen,
 * which could be older than another edit (training days, units, foods); and without the health data consent the server's
 * read leaves the foods out and its write keeps the stored list (ProfileController), so a change here never empties them.
 * What the server answers with reaches the reminders at once: the check-in morning follows the check-in day.
 */
import { useCallback } from 'react';

import type { ApiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { type AnyProfile, readAnyProfile, writeAnyProfile } from '@/profile/anyProfile';
import { useSavedSignal } from '@/saved/saved';
import { useAppServices } from '@/services/ServicesProvider';

export type Profile = components['schemas']['Profile'];
type Schedule = components['schemas']['Schedule'];
type Answer<P> = { data?: P; response: Response };

/** By name, so the screen's action can word it (V3: never the body). */
function failure(name: 'NoConnection' | 'ProfileReadFailed' | 'ProfileSaveFailed', message: string): Error {
  const error = new Error(message);
  error.name = name;
  return error;
}

async function edit<P extends AnyProfile>(get: () => Promise<Answer<P>>, write: (changed: P) => Promise<Answer<P>>, change: (current: P) => P): Promise<P> {
  let read;
  try {
    read = await get();
  } catch {
    throw failure('NoConnection', 'profile read: no answer');
  }
  if (read.data === undefined) throw failure('ProfileReadFailed', `profile read failed with HTTP ${read.response.status}`);
  let put;
  try {
    put = await write(change(read.data));
  } catch {
    throw failure('NoConnection', 'profile save: no answer');
  }
  if (put.data === undefined) throw failure('ProfileSaveFailed', `profile save failed with HTTP ${put.response.status}`);
  return put.data;
}

type Api = Pick<ApiClient, 'GET' | 'PUT'>;

/** Reads the profile, applies `change`, writes it back whole and returns what the server holds now. */
export const editProfile = (api: Api, change: (current: Profile) => Profile): Promise<Profile> =>
  edit<Profile>(() => api.GET('/v1/profile'), (body) => api.PUT('/v1/profile', { body }), change);

/** The same for the schedule, which an account without the health answers has too (its basics, K-1591). */
export const editSchedule = (api: Api, change: (current: Schedule) => Schedule): Promise<AnyProfile> =>
  edit<AnyProfile>(() => readAnyProfile(api), (changed) => writeAnyProfile(api, changed), (now) => ({ ...now, schedule: change(now.schedule) }));

/**
 * The edit, as a screen uses it: saved, the reminders keep the new schedule (the check-in day) and the screens that read the
 * profile are told to read it again, with no banner (the page closes on the row that shows the new value).
 */
function useEdit<C>(run: (api: Api, change: C) => Promise<AnyProfile>): (change: C) => Promise<void> {
  const { api, reminders } = useAppServices();
  const changed = useSavedSignal();
  return useCallback(
    async (change) => {
      const held = await run(api, change);
      // A reminder that cannot be planned is reported by the reminders themselves and is not the edit failing.
      void reminders.keepSchedule(held.schedule).catch(() => undefined);
      changed();
    },
    [api, reminders, changed, run],
  );
}
export const useProfileEdit = () => useEdit(editProfile);
export const useScheduleEdit = () => useEdit(editSchedule);
