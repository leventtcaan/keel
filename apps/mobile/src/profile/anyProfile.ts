/**
 * The profile an account has: whole, or its basics alone (K-1594, ADR-287), as when the health data consent was never given or was
 * withdrawn, which deletes the height, the sex, the birth year and the activity (K-1591). `GET /v1/profile` is a 404 then, so what
 * both hold (the goal, the schedule, the choice of program, the units) is read and written here; a screen that needs the body
 * itself reads `/v1/profile`.
 */
import type { ApiClient } from '@/api/client';
import type { components } from '@/api/schema';

type Profile = components['schemas']['Profile'];
export type AnyProfile = Profile | components['schemas']['ProfileBasics'];

export const isWhole = (profile: AnyProfile): profile is Profile => 'sex' in profile;

type Answer = { data?: AnyProfile; error?: { code?: string }; response: Response };

/** The whole profile, or the basics where there is no whole one; a 404 when there is neither (onboarding not finished). */
export async function readAnyProfile(api: Pick<ApiClient, 'GET'>): Promise<Answer> {
  const whole = await api.GET('/v1/profile');
  return whole.data === undefined && whole.response.status === 404 ? api.GET('/v1/profile/basics') : whole;
}

/** Written back to where it was read from: the basics never carry a health answer, and a whole profile never loses one. */
export const writeAnyProfile = (api: Pick<ApiClient, 'PUT'>, profile: AnyProfile): Promise<Answer> =>
  isWhole(profile) ? api.PUT('/v1/profile', { body: profile }) : api.PUT('/v1/profile/basics', { body: profile });
