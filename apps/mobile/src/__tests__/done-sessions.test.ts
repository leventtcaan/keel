/**
 * The finished sessions of this week and the last (K-1488): the server's list (kept on the phone) joined with what the phone has
 * not sent yet, each workout once; only a finished one; its active time as the server counts it (K-998: the length less the time
 * paused, whole minutes rounded half up); the week is the user's Monday week.
 */
import type { components } from '@/api/schema';
import type { LocalRecord } from '@/sync/store';
import { activeMinutes, doneSessions, mondayOf, recentRange, weeksOf } from '@/train/doneSessions';

type Schemas = components['schemas'];

let seq = 0;
const record = (kind: string, clientId: string, body: unknown, parent: string | null = null, state: LocalRecord['state'] = 'PENDING', serverId: string | null = null): LocalRecord => ({
  seq: ++seq,
  clientId,
  kind,
  parentClientId: parent,
  body,
  state,
  serverId,
  serverBody: null,
  errorCode: null,
});
const set = (clientId: string, exerciseId: string, setType: Schemas['SetType'] = 'WORKING') => ({ clientId, exerciseId, setType, loadKg: 60, reps: 8, rir: 2 });
const server = (clientId: string, startedAt: string, extra: Partial<Schemas['Workout']> = {}): Schemas['Workout'] => ({
  id: `srv-${clientId}`,
  clientId,
  startedAt,
  pausedSeconds: 0,
  sets: [{ ...set(`${clientId}-1`, 'bench_press'), id: `srv-${clientId}-1` }],
  ...extra,
});

describe('activeMinutes', () => {
  test('the length less the time paused, in whole minutes rounded half up (the server rule, K-998)', () => {
    expect(activeMinutes('2026-09-29T07:00:00Z', '2026-09-29T07:52:30Z', 0)).toBe(53);
    expect(activeMinutes('2026-09-29T07:00:00Z', '2026-09-29T07:52:29Z', 0)).toBe(52);
    expect(activeMinutes('2026-09-29T07:00:00Z', '2026-09-29T08:00:00Z', 300)).toBe(55);
  });

  test('never below zero, whatever the clocks say', () => {
    expect(activeMinutes('2026-09-29T08:00:00Z', '2026-09-29T07:00:00Z', 0)).toBe(0);
    expect(activeMinutes('2026-09-29T07:00:00Z', '2026-09-29T07:10:00Z', 900)).toBe(0);
  });
});

describe('the week', () => {
  test('Monday of the day, the day itself on a Monday', () => {
    expect(mondayOf('2026-10-01')).toBe('2026-09-28');
    expect(mondayOf('2026-09-28')).toBe('2026-09-28');
    expect(mondayOf('2026-10-04')).toBe('2026-09-28');
  });

  test('the range asked: last Monday week to today', () => {
    expect(recentRange('2026-10-01')).toEqual({ from: '2026-09-21', to: '2026-10-01' });
  });
});

describe('doneSessions', () => {
  test('the server finished sessions newest first, with when, how long, the sets and the moves in the order first done', () => {
    const sessions = doneSessions(
      [
        server('w1', '2026-09-29T07:00:00Z', {
          endedAt: '2026-09-29T08:00:00Z',
          pausedSeconds: 240,
          programDayId: 'a',
          note: 'Good one',
          sets: [
            { ...set('s1', 'bench_press', 'WARM_UP'), id: 'x1' },
            { ...set('s2', 'bench_press'), id: 'x2' },
            { ...set('s3', 'row'), id: 'x3' },
            { ...set('s4', 'bench_press'), id: 'x4' },
          ],
        }),
        server('w2', '2026-10-01T18:00:00Z', { endedAt: '2026-10-01T18:40:00Z' }),
      ],
      [],
    );
    expect(sessions.map((s) => s.clientId)).toEqual(['w2', 'w1']);
    expect(sessions[1]).toMatchObject({
      serverId: 'srv-w1',
      editable: true,
      startedAt: '2026-09-29T07:00:00Z',
      endedAt: '2026-09-29T08:00:00Z',
      pausedSeconds: 240,
      minutes: 56,
      pausedMinutes: 4,
      programDayId: 'a',
      note: 'Good one',
      moves: ['bench_press', 'row'],
      workingSets: 3,
    });
    expect(sessions[1].sets).toHaveLength(4);
  });

  test('a session not finished is not one: the one under way is left out', () => {
    expect(doneSessions([server('w1', '2026-09-29T07:00:00Z')], [])).toEqual([]);
    const open = [record('workout', 'w3', { clientId: 'w3', startedAt: '2026-09-29T07:00:00Z' }), record('set', 's9', set('s9', 'squat'), 'w3')];
    expect(doneSessions(null, open)).toEqual([]);
  });

  test('a session finished on the phone and not sent yet: its finish, its pause, its sets; not editable until the server has it', () => {
    const records = [
      record('workout', 'w3', { clientId: 'w3', startedAt: '2026-09-30T07:00:00Z', programDayId: 'b' }),
      record('set', 's9', set('s9', 'squat'), 'w3'),
      record('set', 's10', set('s10', 'squat'), 'w3'),
      record('finish', 'f3', { endedAt: '2026-09-30T07:45:00Z', pausedSeconds: 600 }, 'w3'),
    ];
    const [session] = doneSessions(null, records);
    expect(session).toMatchObject({ clientId: 'w3', editable: false, minutes: 35, pausedMinutes: 10, programDayId: 'b', moves: ['squat'], workingSets: 2 });
    expect(session.serverId).toBeUndefined();
  });

  test('a finish still on the phone is newer than the server copy; a refused one counts for nothing', () => {
    const list = [server('w1', '2026-09-29T07:00:00Z', { endedAt: '2026-09-29T07:30:00Z' })];
    const later = [
      record('workout', 'w1', { clientId: 'w1', startedAt: '2026-09-29T07:00:00Z' }, null, 'SYNCED', 'srv-w1'),
      record('finish', 'f1', { endedAt: '2026-09-29T08:00:00Z', pausedSeconds: 60 }, 'w1'),
    ];
    expect(doneSessions(list, later)[0]).toMatchObject({ endedAt: '2026-09-29T08:00:00Z', pausedSeconds: 60, minutes: 59 });
    const refused = [record('workout', 'w5', { clientId: 'w5', startedAt: '2026-09-29T07:00:00Z' }), record('finish', 'f5', { endedAt: '2026-09-29T08:00:00Z' }, 'w5', 'REJECTED')];
    expect(doneSessions(null, refused)).toEqual([]);
  });
});

describe('weeksOf', () => {
  test('this Monday week and the last, by the day each session started on the phone calendar; older ones left out', () => {
    const at = (clientId: string, day: string) => server(clientId, `${day}T12:00:00Z`, { endedAt: `${day}T13:00:00Z` });
    const sessions = doneSessions([at('old', '2026-09-20'), at('last1', '2026-09-21'), at('last2', '2026-09-27'), at('this1', '2026-09-28'), at('this2', '2026-10-01')], []);
    const { thisWeek, lastWeek } = weeksOf(sessions, '2026-10-01');
    expect(thisWeek.map((s) => s.clientId)).toEqual(['this2', 'this1']);
    expect(lastWeek.map((s) => s.clientId)).toEqual(['last2', 'last1']);
  });
});
