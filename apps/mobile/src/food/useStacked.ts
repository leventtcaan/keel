import { useWindowDimensions } from 'react-native';

import { tokens } from '@/theme/tokens';

/**
 * Whether the text is large enough that side-by-side texts go one under the other (K-1341, walk-through of 30 Nov #11): at the largest
 * sizes a meal's name beside its calories and two buttons broke letter by letter, three macros a digit per line.
 */
export function useStacked(): boolean {
  return useWindowDimensions().fontScale >= tokens.stackFromScale;
}
