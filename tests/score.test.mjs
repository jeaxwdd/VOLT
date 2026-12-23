// A minute on target is worth the same on a slow and on a fast PC.
import assert from 'node:assert';
globalThis.localStorage ??= { getItem: () => null, setItem() {} };
const { ScoreSystem } = await import('../src/gamemodes/ScoreSystem.js');

const run = (fps) => { const s = new ScoreSystem(); for (let i = 0; i < fps * 20; i++) s.recordTrackingTick(1 / fps, true); return s.score; };
const slow = run(60), fast = run(900);
assert(slow > 4000 && Math.abs(slow - fast) < slow * 0.01, `${slow} at 60 FPS, ${fast} at 900`);
console.log('score ok');
