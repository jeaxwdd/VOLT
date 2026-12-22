// Timed lyrics: reading them, finding the line for a moment, colors of a cover, the song coming from the desktop app
import assert from 'node:assert/strict';
globalThis.localStorage = { getItem: () => null, setItem() {} };
const asked = [];
let answer = {};
globalThis.fetch = async (url) => { asked.push(url); const a = answer[url.includes('/get?') ? 'get' : 'search']; return { ok: !!a, status: a ? 200 : 404, json: async () => a }; };
const { parseLrc, lineAt, plainTitle, bestMatch, coverColors, heard, song } = await import('../src/online/lyrics.js');
const lines = parseLrc('[ar: X]\n[00:10.50] one\n[01:02.00][00:20.00] two\n[00:30.00]\n[00:40.00] <00:40.10> three');
assert.deepEqual(lines, [{ at: 10500, text: 'one' }, { at: 20000, text: 'two' }, { at: 30000, text: '' }, { at: 40000, text: 'three' }, { at: 62000, text: 'two' }]);
assert.deepEqual([0, 10499, 10500, 29999, 999999].map(ms => lineAt(lines, ms)), [-1, -1, 0, 1, 4]);
assert.equal(lineAt([], 5), -1); assert.deepEqual(parseLrc(null), []);
assert.equal(plainTitle('Song (feat. Y) - Remastered 2011'), 'Song'); assert.equal(plainTitle('A - B'), 'A - B'); assert.equal(plainTitle('Live Forever'), 'Live Forever');
assert.equal(bestMatch([{ duration: 300, syncedLyrics: 'x' }, { duration: 201, syncedLyrics: 'y' }, { duration: 200 }], 200).syncedLyrics, 'y');
assert.equal(bestMatch({ error: 1 }, 200), undefined);
const px = (...c) => new Uint8Array(c.flatMap(([n, ...rgb]) => Array(n).fill([...rgb, 255]).flat()));
assert.deepEqual(coverColors(px([1000, 90, 90, 90])), ['#ffffff', '#d5dbe8']);
const [a, b] = coverColors(px([700, 120, 10, 10], [300, 10, 20, 140])), rgb = (h) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
assert(rgb(a)[0] === 255 && rgb(a)[2] < 140 && rgb(b)[2] === 255 && rgb(b)[0] < 140, a + b);
// not in the first list, but in the search
answer = { search: [{ duration: 100, syncedLyrics: '[00:01.00] hi' }] };
await heard({ title: 'T', artist: 'A, B', playing: true, at: 5000, length: 100 }, 6000);
assert(song.start === 1000 && song.lines[0].text === 'hi' && asked.length === 2 && asked[1].includes('artist_name=A') && !asked[1].includes('B'));
heard({ title: 'T', artist: 'A, B', playing: false, at: 7000, length: 100 }, 9000); assert(!song.playing && song.start === 2000 && asked.length === 2); // same song: not asked again
// skipping on while the old answer is still under way: the old one is ignored
const slow = heard({ title: 'Old', artist: 'A', playing: true, at: 0, length: 100 }); answer = {}; const last = heard({ title: 'New', artist: 'A', playing: true, at: 0, length: 90 }); await slow; await last;
assert(song.title === 'New' && song.lines.length === 0);
heard({ title: '' }); assert(!song.playing && !song.lines);
console.log('lyrics: all checks passed');
