/**
 * What is left of today's food (K-409): the server's range (target minus the logged range, K-209), read as one of three
 * plain states — left, about at the target (the range spans zero), or past it — never blame, never a make-up for
 * tomorrow (U7), always a range where it is an estimate (U5).
 */
import { budgetLine, kcalShown } from '@/food/budget';
import { mid } from '@/food/single';

const left = (kcal: [number, number], protein: [number, number]) => ({
  kcal: { low: kcal[0], high: kcal[1] },
  proteinG: { low: protein[0], high: protein[1] },
});

test('left: the range as the server gave it', () => {
  expect(budgetLine(left([780, 950], [64, 80]))).toEqual({
    kcal: { kind: 'left', low: 780, high: 950 },
    protein: { kind: 'left', low: 64, high: 80 },
  });
});

test('a range across zero is about at the target: neither left nor past can be said', () => {
  expect(budgetLine(left([-120, 90], [-5, 10])).kcal).toEqual({ kind: 'around' });
  expect(budgetLine(left([0, 150], [0, 4])).kcal).toEqual({ kind: 'around' });
});

test('past the target: by how much, as a positive range', () => {
  expect(budgetLine(left([-400, -150], [10, 20])).kcal).toEqual({ kind: 'over', low: 150, high: 400 });
});

test('protein reached once even the low end has nothing left', () => {
  expect(budgetLine(left([500, 700], [-10, 0])).protein).toEqual({ kind: 'done' });
  expect(budgetLine(left([500, 700], [-10, 5])).protein).toEqual({ kind: 'left', low: 0, high: 5 });
});

// K-1591: 1,000 to 1,001 eaten of 2,000 read "1,001 eaten" and "1,000 left": both halves were rounded up.
test('the one number of what is left and the one of what was eaten add up to the target, whatever the range', () => {
  for (const target of [1500, 1999, 2000]) {
    for (let low = target - 40; low <= target + 40; low += 1) {
      for (const width of [0, 1, 2, 3, 24, 25]) {
        const eaten = { low, high: low + width };
        const { kcal } = budgetLine(left([target - eaten.high, target - eaten.low], [0, 0]));
        if (kcal.kind === 'around') continue;
        const shown = kcalShown(kcal);
        expect(Number.isInteger(shown) && shown > 0).toBe(true);
        expect(kcal.kind === 'left' ? mid(eaten) + shown : mid(eaten) - shown).toBe(target);
      }
    }
  }
});
