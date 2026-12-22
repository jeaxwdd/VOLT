// A connection that went silent must not hold up anybody's position
import assert from 'node:assert/strict';
import { sendFast, bundler } from '../src/online/p2p.js';

const line = (bufferedAmount = 0, readyState = 'open') => ({ bufferedAmount, readyState, got: [], send(s) { this.got.push(s); } });
const send = (ch, n) => { for (let i = 0; i < n; i++) sendFast(ch, String(i)); };

const old = { fast: line(), lanes: [], turn: 0 };
send(old, 6);
assert.equal(old.fast.got.length, 6, 'older versions: everything on the one channel');

const ch = { fast: line(), lanes: [line(), line(), line()], turn: 0 };
send(ch, 9);
assert.deepEqual(ch.lanes.map(l => l.got.length), [3, 3, 3]);
assert.equal(ch.fast.got.length, 0);
ch.lanes[1].bufferedAmount = 300; // silent
send(ch, 9);
assert.equal(ch.lanes[1].got.length, 3, 'a silent lane is skipped');
ch.lanes[2].readyState = 'closed';
send(ch, 3);
assert.equal(ch.lanes[2].got.length + ch.lanes[0].got.length, 18);
ch.lanes.forEach(l => { l.bufferedAmount = 5000; });
send(ch, 5);
assert.equal(ch.lanes.reduce((n, l) => n + l.got.length, 0), 21, 'old positions never queue');

// Bundles: at once when alone, otherwise the newest position of everybody, together
const out = [], put = bundler(s => out.push(s));
put('1', 'a1');
assert.deepEqual(out, ['a1']);
put('1', 'a2'); put('2', 'b1'); put('1', 'a3');
assert.equal(out.length, 1);
await new Promise(r => setTimeout(r, 40));
assert.deepEqual(out, ['a1', 'a3\nb1']);
console.log('p2p: all checks passed');
process.exit(0); // the library keeps timers running
