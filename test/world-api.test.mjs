import assert from 'node:assert';
import { refresh } from '../api/world.js';
import * as W from '../lib/world.js';
const now = Date.now();
const store = new Map();
const db = { collection: () => ({ doc: id => ({ get: async () => ({ data: () => store.get(id) }), set: async d => { store.set(id, JSON.parse(JSON.stringify(d))); } }) }) };
const d = h => new Date(now - h * 3600e3).toUTCString();
const rss = items => `<rss version="2.0"><channel>${items.map(i => `<item><title>${i[0]}</title><link>${i[1]}</link><pubDate>${i[3] || d(3)}</pubDate><description>${i[2]}</description></item>`).join('')}</channel></rss>`;
const feeds = {
  'project-syndicate.org': rss([['The Global South Cannot Afford a Russian Victory', 'https://www.project-syndicate.org/commentary/x', 'A Russian win in Ukraine would weaken sanctions and international law.']]),
  'cfr.org': rss([['Russia’s war in Ukraine and the Global South', 'https://www.cfr.org/articles/y', 'Why Global South states hedge on the Ukraine war and Russia.'], ['Old piece on Ukraine war', 'https://www.cfr.org/articles/old', 'Ukraine war analysis.', d(24 * 9)]]),
  'lowyinstitute.org': '<html>not a feed</html>',
};
let geminiCalls = 0;
globalThis.fetch = async (url, opt) => {
  const u = new URL(url);
  if (u.hostname === 'generativelanguage.googleapis.com') {
    geminiCalls++;
    if (u.pathname.includes('gemini-3.8-flash')) return new Response('{}', { status: 404 });
    const prompt = JSON.parse(opt.body).contents[0].parts[0].text;
    const ks = [...prompt.matchAll(/"k":"([^"]+)"/g)].map(m => m[1]);
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(ks.map(k => ({ k, s: 8, why: 'It shapes the Ukraine war’s end.' }))) }] } }] }), { status: 200 });
  }
  const host = Object.keys(feeds).find(h => u.hostname.endsWith(h));
  if (host) return new Response(feeds[host], { status: 200 });
  return new Response('nope', { status: 503 });
};
process.env.GEMINI_API_KEY = 'test';
const wk = W.weekKeyOf(now);
const doc = await refresh(db, now, wk);
console.log('weeks stored:', [...store.keys()], 'items this week:', doc.items.length, 'feeds:', Object.entries(doc.feeds).map(([k, v]) => k + ':' + (v.ok ? 'ok ' + v.n : v.error)).join(' | '));
const dg = W.buildDigest(doc.items, doc.ai);
console.log(dg.stories.map(s => [s.sig, s.sources, s.ai, s.lead.title]));
assert.equal(dg.significant, 1); assert.equal(geminiCalls, 4, 'two weeks rated, each falling back to the next model after 404');
assert.ok(doc.feeds.lowy.ok === false && doc.feeds.aje.ok === false);
const prevWk = W.shiftWeek(wk, -1);
// second refresh: nothing new to rate → no Gemini call
await refresh(db, now + 1000, wk); assert.equal(geminiCalls, 4, 'nothing new to rate → no Gemini call');
console.log('api refresh OK');
