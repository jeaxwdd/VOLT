// Tasks for the training drills: three new ones every day, and achievements that stay.
// Pure logic, so it can be tested without the game. `saved` is what the settings keep.
const tier = (id, text, goals, pay, drill) => ({ id, text, goals, pay, drill });
const HIT = '{1}: hit {0} targets in one run', LOCK = '{1}: stay on target {0}% of a run';

export const ACHIEVEMENTS = [
  tier('runs', 'Finish {0} drills', [1, 10, 50, 200], [250, 500, 1500, 5000]),
  tier('drills', 'Play {0} different drills', [3, 7], [300, 1000]),
  tier('hits', 'Hit {0} targets in total', [250, 1000, 5000, 20000], [300, 800, 2500, 8000]),
  tier('acc', 'Reach {0}% accuracy with 30 hits or more', [80, 90, 95, 100], [300, 700, 1500, 4000]),
  tier('streak', 'Hit {0} in a row without missing', [15, 30, 60, 100], [250, 700, 2000, 5000]),
  tier('gridshot', HIT, [50, 80, 110], [300, 800, 2500], 'Gridshot'),
  tier('spidershot', HIT, [35, 55, 75], [300, 800, 2500], 'Spidershot'),
  tier('microshot', HIT, [30, 50, 70], [300, 800, 2500], 'Microshot'),
  tier('reflex360', HIT, [25, 40, 55], [300, 800, 2500], 'Reflex 360'),
  tier('strafing', HIT, [30, 50, 70], [300, 800, 2500], 'Strafe Targets'),
  tier('tracking', LOCK, [40, 60, 80], [300, 800, 2500], 'Sphere Tracking'),
  tier('strafe_tracker', LOCK, [40, 60, 80], [300, 800, 2500], 'Strafe Tracker')
];
export const DAILY = [
  tier('runs', 'Finish {0} drills', [3], [300]),
  tier('hits', 'Hit {0} targets today', [150], [400]),
  tier('drills', 'Play {0} different drills', [3], [350]),
  tier('acc', 'Reach {0}% accuracy with 30 hits or more', [85], [400]),
  tier('streak', 'Hit {0} in a row without missing', [20], [350]),
  tier('lock', 'Stay on target for {0} seconds in tracking drills', [45], [400]),
  tier('most', 'Hit {0} targets in one run', [60], [400])
];
export const DAILY_BONUS = 500; // for all three of a day

const dayNumber = (day) => Math.round(Date.parse(day + 'T00:00:00Z') / 864e5);
export const dailyOf = (day) => [0, 2, 4].map(k => DAILY[(dayNumber(day) + k) % DAILY.length]);

// Fresh copy of what is saved; a new day starts its own counting
export function open(saved, day) {
  const s = { best: { ...saved?.best }, paid: { ...saved?.paid }, day, today: {}, got: [] };
  if (saved?.day === day) { s.today = { ...saved.today }; s.got = [...(saved.got || [])]; }
  return s;
}

// One finished run: { mode, tracking, hits, acc (percent), streak, on (seconds on target) }.
// `stats` are the totals of the profile, this run already counted. Gives the new state and what was earned.
export function finishRun(saved, run, stats, day) {
  const s = open(saved, day), max = (o, k, v) => { o[k] = Math.max(o[k] || 0, v); }, add = (o, k, v) => { o[k] = (o[k] || 0) + v; };
  s.best.runs = stats.runs;
  s.best.drills = Object.values(stats.modes).filter(m => m.runs > 0).length;
  add(s.today, 'runs', 1);
  s.today.modes = [...new Set([...(s.today.modes || []), run.mode])];
  s.today.drills = s.today.modes.length;
  if (run.tracking) { max(s.best, run.mode, run.acc); add(s.today, 'lock', run.on); } else {
    max(s.best, run.mode, run.hits); max(s.today, 'most', run.hits);
    for (const o of [s.best, s.today]) { add(o, 'hits', run.hits); max(o, 'streak', run.streak); if (run.hits >= 30) max(o, 'acc', run.acc); }
  }
  const won = [];
  for (const a of ACHIEVEMENTS) for (let n = s.paid[a.id] || 0; n < a.goals.length && (s.best[a.id] || 0) >= a.goals[n]; n++) {
    s.paid[a.id] = n + 1;
    won.push({ ...a, goal: a.goals[n], coins: a.pay[n] });
  }
  const list = dailyOf(day);
  for (const d of list) if (!s.got.includes(d.id) && (s.today[d.id] || 0) >= d.goals[0]) { s.got.push(d.id); won.push({ ...d, goal: d.goals[0], coins: d.pay[0], daily: true }); }
  if (!s.got.includes('all') && list.every(d => s.got.includes(d.id))) { s.got.push('all'); won.push({ text: 'All daily tasks done', coins: DAILY_BONUS, daily: true }); }
  return { state: s, won };
}
