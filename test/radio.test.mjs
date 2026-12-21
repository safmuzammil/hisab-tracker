// node test/radio.test.mjs — Radio tab data and link parsing (runs radio.js in a tiny fake window).
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const store = {};
const win = { localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } } };
const ctx = vm.createContext({ URL, window: win, localStorage: win.localStorage, document: { readyState: 'complete', getElementById: () => null } });
vm.runInContext(readFileSync(new URL('../radio.js', import.meta.url), 'utf8'), ctx);
const R = win.HisabRadio;

const ids = R.STATIONS.flatMap(s => s.items.map(i => i.id));
assert.ok(ids.length >= 12, 'has a full station list');
assert.strictEqual(new Set(ids).size, ids.length, 'no duplicate ids');
ids.forEach(id => assert.match(id, /^[A-Za-z0-9]{22}$/, 'spotify id shape: ' + id));

assert.deepStrictEqual({ ...R.parseSpotifyLink('https://open.spotify.com/show/2Shpxw7dPoxRJCdfFXTWLE?si=abc') }, { kind: 'show', id: '2Shpxw7dPoxRJCdfFXTWLE' });
assert.deepStrictEqual({ ...R.parseSpotifyLink('https://open.spotify.com/intl-en/episode/4i1cHIuY2ZUNrp07IDgr7N') }, { kind: 'episode', id: '4i1cHIuY2ZUNrp07IDgr7N' });
assert.deepStrictEqual({ ...R.parseSpotifyLink('spotify:audiobook:5FPFTP7SCjW2OjUiD9Rji9') }, { kind: 'audiobook', id: '5FPFTP7SCjW2OjUiD9Rji9' });
assert.strictEqual(R.parseSpotifyLink('https://open.spotify.com/track/2Shpxw7dPoxRJCdfFXTWLE'), null, 'music tracks are not stations');
assert.strictEqual(R.parseSpotifyLink('https://evil.example/show/2Shpxw7dPoxRJCdfFXTWLE'), null);

const a = R.onAirToday(new Date(2026, 11, 21, 8)), b = R.onAirToday(new Date(2026, 11, 21, 23));
assert.strictEqual(a.id, b.id, 'same pick all day');
assert.notStrictEqual(a.kind, 'show', 'on air is an episode or audiobook');
const week = new Set(Array.from({ length: 7 }, (_, i) => R.onAirToday(new Date(2026, 11, 21 + i)).id));
assert.strictEqual(week.size, 7, 'a different pick each day of the week');
console.log('radio tests passed');

const yt = t => { const r = R.parseYouTubeLink(t); return r && { kind: r.kind, vid: r.vid, list: r.list, music: r.music }; };
assert.deepStrictEqual(yt('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10'), { kind: 'youtube', vid: 'dQw4w9WgXcQ', list: '', music: false });
assert.deepStrictEqual(yt('https://youtu.be/dQw4w9WgXcQ?si=x'), { kind: 'youtube', vid: 'dQw4w9WgXcQ', list: '', music: false });
assert.deepStrictEqual(yt('https://music.youtube.com/watch?v=dQw4w9WgXcQ&list=PLabcdefghij'), { kind: 'youtube', vid: 'dQw4w9WgXcQ', list: 'PLabcdefghij', music: true });
assert.deepStrictEqual(yt('https://www.youtube.com/playlist?list=PLabcdefghij'), { kind: 'youtube', vid: '', list: 'PLabcdefghij', music: false });
assert.deepStrictEqual(yt('https://m.youtube.com/shorts/dQw4w9WgXcQ'), { kind: 'youtube', vid: 'dQw4w9WgXcQ', list: '', music: false });
assert.strictEqual(yt('https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=RDdQw4w9WgXcQ').list, '', 'radio mixes are dropped');
assert.strictEqual(R.parseYouTubeLink('https://evil.example/watch?v=dQw4w9WgXcQ'), null);
assert.strictEqual(R.parseYouTubeLink('not a link'), null);
console.log('youtube link tests passed');
