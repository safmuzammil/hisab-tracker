// Compare free AI services on Kitab answers (test only; the app is not changed).
// node scripts/kitab-compare-ai.mjs [--only groq,gemini] [--q 3]
// Needs kitab/.ai-keys.json (never commit it):
//   { "service_url": "https://kitab-search-....run.app", "gemini": "...", "groq": "...", "openrouter": "...", "cerebras": "...",
//     "models": { "groq": "openai/gpt-oss-120b", "cerebras": "gpt-oss-120b", "openrouter": "<a :free model id>" } }
// and kitab/.service-key. For each question it gets the same passages the app uses, asks each AI with the app's
// prompt, and checks the reply with the app's own checker (quotes must be in the book, sources must exist).
// Writes kitab-compare.md (table + every answer) for reading.
import { readFileSync, writeFileSync } from 'node:fs';
import * as K from '../lib/kitab.js';

const cfg = JSON.parse(readFileSync(new URL('../kitab/.ai-keys.json', import.meta.url), 'utf8'));
const svcKey = readFileSync(new URL('../kitab/.service-key', import.meta.url), 'utf8').trim();
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const only = arg('only', '') ? arg('only').split(',') : null;

const QUESTIONS = [
    { q: 'what is the ruling of raising sound by imam for his movements to inform the followers in daily prayers', expect: 'Sunnah for the imam (and a relayer when needed); must intend dhikr (or dhikr + informing), informing only invalidates; disliked for others. Fath 1:108-109, 1:144' },
    { q: 'ما حكم جهر الإمام بتكبير الانتقال والمبلغ؟', expect: 'same as above, Fath 1:108-109' },
    { q: 'What is the youngest age at which menstruation can occur?', expect: 'About nine lunar years (approximate). Kanz 1:112, Fath 1:65' },
    { q: 'What are the obligatory parts of wudu?', expect: 'Six: intention, face, arms with elbows, wiping part of head, feet with ankles, order. Kanz 1:51, Fath 1:46' },
    { q: 'സ്വർണ്ണത്തിന്റെ നിസാബ് എത്ര?', expect: '20 mithqal of gold. Kanz 2:27, Fath 1:231' },
    { q: 'How far must a traveller go before he may shorten the prayer?', expect: 'Two marhalas (48 Hashimi miles). Kanz 1:299' },
    { q: 'If someone forgets the first tashahhud, should he do the prostration of forgetfulness?', expect: 'Yes, sujud al-sahw is sunnah for leaving the first tashahhud. Kanz 1:223-224, Fath 1:134-135' },
    { q: 'ما عدة المطلقة التي تحيض؟', expect: 'Three quru (purities). Kanz 4:41, Fath 1:524' },
].slice(0, parseInt(arg('q', '99'), 10));

const OPENAI_LIKE = {
    groq: { url: 'https://api.groq.com/openai/v1/chat/completions', model: 'openai/gpt-oss-120b' },
    cerebras: { url: 'https://api.cerebras.ai/v1/chat/completions', model: 'gpt-oss-120b' },
    openrouter: { url: 'https://openrouter.ai/api/v1/chat/completions', model: '' },
};

async function search(q) {
    const r = await fetch(cfg.service_url.replace(/\/$/, '') + '/search', { method: 'POST', headers: { 'X-Kitab-Key': svcKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ q, top_k: 10 }) });
    if (!r.ok) throw new Error('search HTTP ' + r.status);
    return (await r.json()).results.map(K.slimPassage).slice(0, 8);
}
async function askGemini(prompt) {
    const model = (cfg.models || {}).gemini || 'gemini-flash-latest';
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cfg.gemini },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature: 0.1, responseMimeType: 'application/json', thinkingConfig: { thinkingLevel: 'low' } } }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`HTTP ${r.status} ${(j.error || {}).message || ''}`.slice(0, 160));
    return { text: j.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '', model };
}
async function askOpenAI(name, prompt) {
    const p = OPENAI_LIKE[name], model = (cfg.models || {})[name] || p.model;
    if (!model) throw new Error('set models.' + name + ' in .ai-keys.json');
    let r;
    for (let tries = 0; tries < 4; tries++) {
        r = await fetch(p.url, {
            method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + cfg[name] },
            body: JSON.stringify({ model, temperature: 0.1, response_format: { type: 'json_object' }, messages: [{ role: 'user', content: prompt }] }),
        });
        if (r.status !== 429) break;
        const wait = Math.min(90, parseFloat(r.headers.get('retry-after')) || 20); // free per-minute limit
        await new Promise(ok => setTimeout(ok, wait * 1000));
    }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`HTTP ${r.status} ${JSON.stringify(j.error || j).slice(0, 160)}`);
    return { text: j.choices?.[0]?.message?.content || '', model };
}

const providers = ['gemini', 'groq', 'cerebras', 'openrouter'].filter(p => cfg[p] && (!only || only.includes(p)));
const rows = [], detail = [];
for (const item of QUESTIONS) {
    const lang = K.detectLang(item.q);
    const passages = await search(item.q);
    const prompt = K.answerPrompt(item.q, lang, passages);
    detail.push(`\n## ${item.q}\nExpected: ${item.expect}\nPassages: ${passages.map((p, i) => `[${i + 1}] ${p.ref}`).join(', ')}\n`);
    for (const p of providers) {
        const t = Date.now();
        let out, err = '', model = '';
        try { const r = p === 'gemini' ? await askGemini(prompt) : await askOpenAI(p, prompt); model = r.model; out = K.checkAnswer(r.text, passages); if (!out) err = 'reply unusable (bad JSON or no valid sources)'; }
        catch (e) { err = e.message; }
        const sec = ((Date.now() - t) / 1000).toFixed(1);
        const q = out && out.quotes ? out.quotes.length : 0, dropped = out && out.droppedQuotes || 0;
        rows.push(`| ${item.q.slice(0, 40)} | ${p} | ${sec}s | ${err ? 'ERROR' : out.found === false ? 'said not found' : 'answered'} | ${q} ok / ${dropped} invented | ${out && out.used ? out.used.map(n => passages[n - 1].ref).join(', ') : ''} |`);
        detail.push(`### ${p} (${model}, ${sec}s)\n${err ? 'Error: ' + err : out.found === false ? 'Said the passages do not answer it.' : `${out.answer}\n\n${out.points.map(x => `- ${x.text} [${x.sources.join(',')}]`).join('\n')}\n\nQuotes kept: ${out.quotes.map(x => '«' + x.arabic + '»').join(' ')}\nInvented quotes dropped: ${dropped}\nViews: ${out.views.map(v => v.view + (v.preferred ? ' (preferred)' : '')).join(' | ')}`}\n`);
        console.log(p, sec + 's', err || 'ok');
        await new Promise(ok => setTimeout(ok, 2500)); // stay under free per-minute limits
    }
}
const md = `# Kitab: free AI comparison\n\n| Question | AI | Time | Result | Arabic quotes | Pages used |\n|---|---|---|---|---|---|\n${rows.join('\n')}\n\n# Every answer\n${detail.join('\n')}`;
writeFileSync('kitab-compare.md', md);
console.log('Wrote kitab-compare.md');
