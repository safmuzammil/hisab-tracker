// node test/world.test.mjs — checks the "This week" parsing, lanes, grouping and significance.
import assert from 'node:assert';
import * as W from '../lib/world.js';
import { WORLD_SOURCES } from '../lib/world-config.js';
const S = id => WORLD_SOURCES.find(s => s.id === id);
const now = Date.parse('2026-12-18T06:00:00Z');
const d = h => new Date(now - h * 3600e3).toUTCString();

const rss = (items) => `<?xml version="1.0"?><rss version="2.0"><channel><title>x</title>${items.map(i => `<item><title><![CDATA[${i[0]}]]></title><link>${i[1]}</link><pubDate>${i[3] || d(5)}</pubDate><description><![CDATA[<p>${i[2]}</p>]]></description></item>`).join('')}</channel></rss>`;
const atom = (items) => `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><title>x</title>${items.map(i => `<entry><title>${i[0]}</title><link rel="alternate" type="text/html" href="${i[1]}"/><published>${new Date(now - 7200e3).toISOString()}</published><summary type="html">${i[2]}</summary></entry>`).join('')}</feed>`;

// Parsing
const ps = W.parseFeed(rss([
    ['Would an AI Bust Cause a Severe Global Recession?', 'https://www.project-syndicate.org/commentary/ai-bust-recession-2026-12?utm_source=rss', 'If the AI investment boom ends badly, the global economy could tip into recession &amp;hellip; says an economist.'],
    ['The Global South Cannot Afford a Russian Victory', 'https://www.project-syndicate.org/commentary/global-south-russia-ukraine-war', 'A Russian win in Ukraine would embolden aggression and weaken the sanctions regime and international law.'],
]));
assert.equal(ps.length, 2); assert.ok(ps[0].desc.includes('…'), 'double-encoded entities decoded');
const conv = W.parseFeed(atom([
    ['Russia&#8217;s war in Ukraine: why the Global South is hedging', 'https://theconversation.com/russias-war-in-ukraine-why-the-global-south-is-hedging-12345', '&lt;p&gt;Many Global South states avoid taking sides on Russia and Ukraine.&lt;/p&gt;'],
    ['GLP-1 drugs are forcing retailers to overhaul return policies for clothes', 'https://theconversation.com/glp-1-drugs-retailers-999', 'Weight-loss drugs change shopping.'],
    ['India and China agree to reopen border trade', 'https://theconversation.com/india-china-border-777', 'New Delhi and Beijing diplomacy.'],
]));
assert.equal(conv[0].title, 'Russia’s war in Ukraine: why the Global South is hedging'); assert.ok(conv[0].link.startsWith('https://theconversation.com/'));
const aje = W.parseFeed(rss([
    ['ICC issues arrest warrants for two Venezuelan officials', 'https://www.aljazeera.com/news/2026/12/17/icc-warrants', 'News report.'],
    ['Analysis: What a Russian win in Ukraine means for the Global South', 'https://www.aljazeera.com/news-analysis/2026/12/16/russia-ukraine-global-south', 'Why Global South countries fear a Russian victory in the war.'],
    ['Watch: Gaza ceasefire talks', 'https://www.aljazeera.com/video/newsfeed/2026/12/16/gaza', 'Video.'],
]));
const cfr = W.parseFeed(rss([
    ['How China Obtained Export-Controlled AI Chips—and How to Stop It', 'https://www.cfr.org/articles/how-china-obtained-ai-chips', 'Export controls on advanced semiconductors are leaking.'],
    ['The Biggest Economic Risks of 2027', 'https://www.cfr.org/podcasts/presidents-inbox/the-biggest-economic-risks-of-2027', 'Podcast.'],
    ['The Biggest Economic Risks of 2027', 'https://www.cfr.org/articles/the-biggest-economic-risks-of-2027', 'Tariffs, debt and an AI bubble top the list of risks to the global economy.'],
]));
const row = W.parseFeed(rss([['Apple’s iPhone makers are fighting over talent in India', 'https://restofworld.org/2026/apple-iphone-india-talent/', 'Foxconn and Tata compete for engineers as manufacturing shifts.']]));
const mint = W.parseFeed(rss([
    ['RBI rate cut: why the timing is right', 'https://www.livemint.com/opinion/rbi-rate-cut-1167.html', 'Inflation has cooled and growth is slowing, so the central bank should ease.'],
    ['Bihar polls show the opposition is back', 'https://www.livemint.com/opinion/bihar-polls-1168.html', 'The election results and the opposition.'],
]));

const all = [];
const run = (p, id) => { const r = W.itemsFromFeed(p, S(id), now); all.push(...r.items); return r; };
const rPs = run(ps, 'ps'); assert.equal(rPs.items.length, 2); assert.ok(!rPs.items[0].link.includes('utm_'));
assert.equal(rPs.items[0].lane, 'econ'); assert.equal(rPs.items[1].lane, 'world');
const rConv = run(conv, 'conv'); assert.equal(rConv.items.length, 1, 'off-topic GLP-1 and India-centred world piece dropped'); assert.equal(rConv.skipped.india, 1); assert.equal(rConv.skipped.offTopic, 1);
const rAje = run(aje, 'aje'); assert.equal(rAje.items.length, 1, 'only analysis kept from Al Jazeera'); assert.equal(rAje.skipped.notAnalysis, 2);
const rCfr = run(cfr, 'cfr'); assert.equal(rCfr.items.length, 2, 'podcast dropped'); assert.equal(rCfr.items[0].lane, 'tech');
assert.ok(!S('row') && !S('iex'), 'news-reporting sources removed');
const rowItem = { id: 'rowx', src: 'row', title: 'Apple’s iPhone makers are fighting over talent in India', link: 'https://restofworld.org/x', at: now, lane: 'tech', intro: '' };
all.push(rowItem); // saved earlier from a source that has since been removed
const rMint = run(mint, 'mint'); assert.equal(rMint.items.length, 1, 'Indian domestic politics not taken from Indian sources'); assert.equal(rMint.items[0].lane, 'econ');

// Grouping + significance
const dg = W.buildDigest(all);
console.log(dg.stories.map(s => `${s.sig ? '★' : ' '} ${s.score.toFixed(2)} [${s.lane}] ${s.lead.srcName}: ${s.lead.title}${s.also.length ? '  + ' + s.also.map(a => a.srcName).join(', ') : ''}`).join('\n'));
const ru = dg.stories.find(s => /Russian/i.test(s.lead.title) || s.also.some(a => /Russian/.test(a.title)));
assert.equal(ru.sources, 3, 'Russia/Global South story grouped across 3 sources'); assert.ok(ru.sig);
assert.ok(!dg.stories.some(s => /Apple/.test(s.lead.title)), 'pieces from removed sources are not shown');
const rbi = dg.stories.find(s => /RBI/.test(s.lead.title)); assert.ok(!rbi.sig);
// Gemini rating overrides
const dg2 = W.buildDigest(all, { [rbi.key]: { s: 8, why: 'Rate cuts change loan EMIs.' }, [ru.key]: { s: 5 } });
assert.ok(dg2.stories.find(s => s.key === rbi.key).sig); assert.ok(!dg2.stories.find(s => s.key === ru.key).sig);
// Weeks
assert.equal(W.weekKeyOf(Date.parse('2026-12-18T06:00:00Z')), '2026-12-14');
assert.equal(W.weekKeyOf(Date.parse('2026-12-13T20:00:00Z')), '2026-12-14', 'Sunday 20:00 UTC is Monday in IST');
assert.equal(W.shiftWeek('2026-12-14', -1), '2026-12-07'); assert.ok(W.isWeekKey('2026-12-14')); assert.ok(!W.isWeekKey('2026-12-15'));
// Merge
const merged = W.mergeItems(all.slice(0, 3), all.slice(2), now); assert.equal(merged.length, all.length);
console.log('world tests OK');

// Articles only: news reports, features and explainers are dropped
const aje2 = W.parseFeed(rss([
    ['The people who keep Gaza’s hospitals running', 'https://www.aljazeera.com/features/2026/12/16/gaza-hospitals', 'A feature.'],
    ['Opinion: Europe must stop outsourcing its security', 'https://www.aljazeera.com/opinions/2026/12/16/europe-security', 'Europe’s defence and NATO after the war in Ukraine.'],
]));
const rAje2 = W.itemsFromFeed(aje2, S('aje'), now); assert.equal(rAje2.items.length, 1, 'features dropped, opinion kept');
const newsy = W.parseFeed(rss([
    ['Live: Ukraine ceasefire talks', 'https://www.project-syndicate.org/commentary/live-1', 'Russia Ukraine war ceasefire.'],
    ['What we know about the China tariff deal', 'https://www.project-syndicate.org/commentary/wwk-2', 'China tariffs trade deal.'],
    ['Explainer: the EU sanctions package', 'https://www.project-syndicate.org/commentary/exp-3', 'EU sanctions on Russia.'],
]));
assert.equal(W.itemsFromFeed(newsy, S('ps'), now).items.length, 0, 'news-style headlines dropped');
const cfr2 = W.parseFeed(rss([['What Is the G20?', 'https://www.cfr.org/backgrounders/what-g20', 'G20 summit and the world economy.']]));
assert.equal(W.itemsFromFeed(cfr2, S('cfr'), now).items.length, 0, 'CFR backgrounders dropped');

// Only very important: at most MAX_PER_LANE per lane
const { MAX_PER_LANE } = await import('../lib/world-config.js');
const many = Array.from({ length: 8 }, (_, i) => ({ id: 'm' + i, src: 'ps', title: ['Sudan war: the ceasefire collapse', 'Yemen blockade and the nuclear crisis', 'Congo coup brings sanctions and a crisis', 'Haiti elections after the attacks and a coup', 'Myanmar invasion threat and the treaty talks collapse', 'Sahel summit deal on airstrikes', 'Libya default crisis and a blockade', 'Somalia escalation, airstrikes and a ceasefire'][i], link: 'https://www.project-syndicate.org/m' + i, at: now - i * 3600e3, lane: 'world', intro: '' }));
const dg3 = W.buildDigest(many);
assert.equal(dg3.stories.filter(s => s.sig && s.lane === 'world').length, MAX_PER_LANE, 'capped per lane');
assert.equal(dg3.total, 8, 'the rest stay under Show all');
console.log('world: articles-only and importance cap OK');
