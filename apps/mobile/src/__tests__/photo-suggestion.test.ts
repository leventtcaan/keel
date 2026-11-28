/**
 * The meal photo screen is gone (K-1277), so nothing suggests it: the AI is never "available" for logging, and the paywall
 * never names a meal reading (subscription/words.ts reads `aiLoggingAvailable`).
 */
import { aiLoggingAvailable } from '@/food/aiLogging';
import { RETIRED } from '@/navigation/tabs';

test('the AI is as available as the meal photo screen is: gone today, so off; back on the surface, on', () => {
  expect(RETIRED).toContain('meal-photo');
  expect(aiLoggingAvailable()).toBe(false);
  expect(aiLoggingAvailable(RETIRED.filter((screen) => screen !== 'meal-photo'))).toBe(true);
});
