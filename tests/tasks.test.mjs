// Tasks pay exactly once, a new day brings new ones, and nothing pays for less than was asked.
import assert from 'node:assert';
import { ACHIEVEMENTS, DAILY, DAILY_BONUS, dailyOf, finishRun, open } from '../src/core/tasks.js';

for (const a of [...ACHIEVEMENTS, ...DAILY]) assert(a.goals.length === a.pay.length && a.goals.every((g, i) => !i || (g > a.goals[i - 1] && a.pay[i] > a.pay[i - 1])), a.id);
const seen = new Set();
for (let i = 1; i < 29; i++) { const l = dailyOf(`2026-02-${String(i).padStart(2, '0')}`); assert(new Set(l).size === 3); l.forEach(d => seen.add(d.id)); }
assert.equal(seen.size, DAILY.length);

const stats = { runs: 0, modes: {} }, total = {};
let s, sum = 0;
const play = (run, day) => {
  stats.runs++; (stats.modes[run.mode] ||= { runs: 0 }).runs++;
  const r = finishRun(JSON.parse(JSON.stringify(s ?? null)), { hits: 0, acc: 0, streak: 0, on: 0, ...run }, stats, day);
  s = r.state; for (const w of r.won) { sum += w.coins; total[w.id] = (total[w.id] || 0) + 1; }
  return r.won.map(w => (w.daily ? 'day ' : '') + (w.id || 'all') + (w.goal || ''));
};
assert.deepEqual(play({ mode: 'gridshot', hits: 10, acc: 100, streak: 10 }, '2026-01-01').filter(w => !w.startsWith('day')), ['runs1'], '10 hits are too few for the accuracy one');
const first = play({ mode: 'gridshot', hits: 85, acc: 91, streak: 31 }, '2026-01-01');
for (const w of ['acc80', 'acc90', 'streak15', 'streak30', 'gridshot50', 'gridshot80']) assert(first.includes(w), w);
assert(!first.includes('acc95'));
assert.deepEqual(play({ mode: 'gridshot', hits: 85, acc: 91, streak: 31 }, '2026-01-01').filter(w => !w.startsWith('day')), [], 'paid twice');
assert(play({ mode: 'tracking', tracking: true, acc: 61, on: 37, streak: 99 }, '2026-01-01').includes('tracking60'));
assert(s.best.streak === 31, 'seconds on target are no hits in a row');
// everything of a day, then again: the bonus comes once a day
for (const day of ['2026-01-02', '2026-01-03', '2026-01-04']) {
  const got = []; for (let i = 0; i < 4; i++) for (const r of [{ mode: 'gridshot', hits: 200, acc: 100, streak: 200 }, { mode: 'tracking', tracking: true, acc: 95, on: 57 }, { mode: 'microshot', hits: 100, acc: 99, streak: 90 }]) got.push(...play(r, day).filter(w => w.startsWith('day')));
  assert(got.length === 4 && got.filter(w => w === 'day all').length === 1, `${day}: ${got}`);
}
assert.deepEqual(open(s, '2026-01-05').today, {});
for (const a of ACHIEVEMENTS) assert((total[a.id] || 0) <= a.goals.length + 5);
console.log(`tasks: all checks passed (all achievements ${ACHIEVEMENTS.flatMap(a => a.pay).reduce((x, y) => x + y)} coins, a full day ${DAILY_BONUS + 1150} or so)`);
