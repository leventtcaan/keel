/** Why the waist is asked (K-1589): it keeps the plan's calorie changes safe; none of its texts speaks of a coach. */
import en from '../../../../data/copy/en.json';
import tr from '../../../../data/copy/tr.json';

test.each([['en', en, /coach/i], ['tr', tr, /koç/i]] as const)('%s: the waist texts name no coach', (_, copy, coach) => {
  for (const why of [copy.waist.why, copy.checkIn.screen.waist.why, copy.onboarding.about.waist.why]) expect(why).not.toMatch(coach);
});
