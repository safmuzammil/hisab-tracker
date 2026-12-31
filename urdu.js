// Urdu tab: a grammar topic for each day with examples and exercises, a conversation that corrects every mistake,
// and those mistakes again for practice. Topics and mistakes work offline (lib/urdu-topics.js); only the
// conversation talks to the server (/api/urdu). Speech uses the phone's own voices and its own speech typing.
import { TOPICS, LEVELS, SCENES, todayTopic, matches, markChanges, shuffled, wordsOf, addMistake, dueMistakes, markMistake, openerFor, isUrdu } from './lib/urdu.js';

const KEY = 'hisab_urdu';
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const fresh = () => ({ who: '', level: 'beginner', scene: 'free', topic: '', roman: true, en: false, aloud: false, done: {}, mistakes: [], chat: [] });
function load() {
    try {
        const v = JSON.parse(localStorage.getItem(KEY) || 'null'), d = fresh();
        if (v && typeof v === 'object') for (const k in d) if (typeof v[k] === typeof d[k] && Array.isArray(v[k]) === Array.isArray(d[k]) && v[k]) d[k] = v[k]; else if (k === 'roman' && v[k] === false) d[k] = false;
        return d;
    } catch (e) { return fresh(); }
}
const data = load();
const save = () => { if (!st.busy && data.chat.length > 60) data.chat.splice(0, data.chat.length - 60); try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { } };
const st = { el: null, view: 'topic', topic: null, revision: false, run: null, prac: null, busy: false, rec: null, spoken: false, all: false, setup: false };
const $ = s => st.el.querySelector(s);

// Urdu words inside an English sentence get the Urdu typeface and direction.
const mix = s => esc(s).replace(/[\u0600-\u06FF](?:[\u0600-\u06FF\s…]*[\u0600-\u06FF])?/g, m => `<bdi lang="ur">${m}</bdi>`);
const ur = (s, cls = '') => isUrdu(s) ? `<span lang="ur" dir="rtl" class="${cls}">${esc(s)}</span>` : `<span class="ur-latin ${cls}">${esc(s)}</span>`;
const icon = { say: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13l-4.5 4zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>', mic: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/></svg>' };

// ---------- voice ----------
let voices = [];
function readVoices() { try { voices = window.speechSynthesis ? speechSynthesis.getVoices() : []; } catch (e) { voices = []; } }
function voiceFor(row) {
    const find = l => voices.find(v => String(v.lang).toLowerCase().replace('_', '-').startsWith(l));
    const u = find('ur'); if (u && isUrdu(row.ur)) return [u, row.ur];
    const h = find('hi'); if (h && row.hi) return [h, row.hi]; // spoken Hindi and Urdu share these words and sounds
    return null;
}
const sayBtn = row => voiceFor(row) ? `<button type="button" class="ur-say" data-say="${esc(row.ur)}" data-hi="${esc(row.hi || '')}" aria-label="Listen">${icon.say}</button>` : '';
function say(row) {
    const v = voiceFor(row); if (!v) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(v[1]); u.voice = v[0]; u.lang = v[0].lang; u.rate = data.level === 'advanced' ? 1 : .85;
    speechSynthesis.speak(u);
}
const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
function stopMic() { if (st.rec) { const r = st.rec; st.rec = null; try { r.abort(); } catch (e) { } } }
function listen() {
    if (st.rec) { try { st.rec.stop(); } catch (e) { } return; }
    try { speechSynthesis.cancel(); } catch (e) { }
    const r = new Rec(), box = $('#ur-text'), btn = $('#ur-mic'), note = $('#ur-note');
    st.rec = r; r.lang = 'ur-IN'; r.interimResults = true;
    const end = () => { if (st.rec === r) st.rec = null; btn.classList.remove('on'); btn.setAttribute('aria-pressed', 'false'); if (note.textContent === 'Listening. Speak in Urdu.') note.textContent = st.spoken ? 'Check the words, then send.' : ''; };
    r.onresult = e => { box.value = [...e.results].map(x => x[0].transcript).join(' ').trim(); st.spoken = true; };
    r.onerror = e => { note.textContent = { 'not-allowed': 'The microphone is blocked. Allow it for Hisab in your browser’s site settings.', 'service-not-allowed': 'This browser doesn’t allow speech typing. Use the microphone on your keyboard.', 'no-speech': 'I didn’t hear anything. Tap the microphone and try again.', 'language-not-supported': 'This browser can’t listen in Urdu. Use the microphone on your keyboard.', network: 'Speech typing needs the internet.' }[e.error] || 'The microphone didn’t work. Try again, or type.'; };
    r.onend = end;
    try { r.start(); st.spoken = false; note.textContent = 'Listening. Speak in Urdu.'; btn.classList.add('on'); btn.setAttribute('aria-pressed', 'true'); } catch (e) { end(); note.textContent = 'The microphone didn’t work. Try again, or type.'; }
}

// ---------- page ----------
function render() {
    const root = document.getElementById('urdu-body');
    if (!root) return;
    st.el = root; readVoices();
    if (root.dataset.built) { if (st.view === 'topic' && !st.run) { st.topic = null; drawTopic(); } drawPills(); return; }
    root.dataset.built = '1';
    root.innerHTML = '<div class="filter-pills ur-views" role="group" aria-label="View"></div><div id="ur-topic"></div><div id="ur-talk" hidden></div><div id="ur-mistakes" hidden></div>';
    root.addEventListener('click', onClick);
    root.addEventListener('submit', onSubmit);
    root.addEventListener('change', onChange);
    root.addEventListener('input', e => { if (e.target.id === 'ur-text') st.spoken = st.spoken && !!e.target.value; });
    root.addEventListener('keydown', e => { if (e.target.id === 'ur-text' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); e.target.form.requestSubmit(); } });
    // Phones load their voices a moment after the page: draw the listen buttons then, unless something is being typed.
    if (window.speechSynthesis) speechSynthesis.addEventListener?.('voiceschanged', () => { const had = voices.length; readVoices(); if (!had && voices.length && !st.el.querySelector('input:focus, textarea:focus') && !st.busy && !$('#ur-text')?.value) draw(); });
    draw();
}
function drawPills() {
    const due = dueMistakes(data.mistakes, today()).length;
    $('.ur-views').innerHTML = [['topic', 'Today’s topic'], ['talk', 'Conversation'], ['mistakes', 'My mistakes' + (due ? ` <span class="c">${due}</span>` : '')]]
        .map(([k, n]) => `<button type="button" class="filter-pill${st.view === k ? ' active' : ''}" data-view="${k}" aria-pressed="${st.view === k}">${n}</button>`).join('');
}
function draw() {
    drawPills();
    for (const v of ['topic', 'talk', 'mistakes']) $('#ur-' + v).hidden = st.view !== v;
    ({ topic: drawTopic, talk: drawTalk, mistakes: drawMistakes })[st.view]();
}
function go(view) { stopMic(); st.view = view; draw(); }

// ---------- today's topic ----------
const row = s => `<li><div class="ur-line">${ur(s.ur, 'ur-big')}${sayBtn(s)}</div><div class="ur-roman">${esc(s.roman)}</div><div class="ur-en">${esc(s.en)}</div></li>`;
function drawTopic() {
    const t0 = todayTopic(data.done, today());
    if (st.day !== today() && !st.run) st.topic = null; // a new day opens its own topic
    st.day = today();
    if (!st.topic) { st.topic = t0.topic; st.revision = !!t0.revision; }
    const t = st.topic, d = data.done[t.id], doneToday = d && d.day === today(), learnt = TOPICS.filter(x => data.done[x.id]).length;
    const head = doneToday ? 'Done today' : d ? 'Revision' : t0.topic === t ? 'Today’s topic' : 'Topic';
    $('#ur-topic').innerHTML = `
        <article class="ur-card">
            <header class="ur-head"><div class="ur-day">${head}<span>${t.n} of ${TOPICS.length}</span></div><h3>${mix(t.title)}</h3><div lang="ur" dir="rtl" class="ur-title">${esc(t.urTitle)}</div>
            <div class="ur-bar" role="img" aria-label="${learnt} of ${TOPICS.length} topics done">${TOPICS.map(x => `<i class="${data.done[x.id] ? 'on' : ''}${x === t ? ' now' : ''}"></i>`).join('')}</div></header>
            ${t.notes.map(n => `<p class="ur-p">${mix(n)}</p>`).join('')}
        </article>
        <section class="ur-card"><h4>Examples</h4><ul class="ur-rows">${t.examples.map(row).join('')}</ul></section>
        <section class="ur-card" id="ur-ex"></section>
        <button type="button" class="ur-second" data-all="1" aria-expanded="${st.all}">${st.all ? 'Hide the list' : 'See all 30 topics'}</button>
        ${st.all ? `<ol class="ur-list">${TOPICS.map(x => `<li><button type="button" data-topic="${x.id}"${x === t ? ' aria-current="true"' : ''}><b>${x.n}</b><span>${mix(x.title)}</span>${data.done[x.id] ? `<em>${data.done[x.id].first} of ${data.done[x.id].of}</em>` : ''}</button></li>`).join('')}</ol>` : ''}`;
    drawExercise();
}
function startRun() { const t = st.topic; st.run = { id: t.id, queue: t.exercises.map((e, i) => i), pos: 0, first: 0, tried: new Set(), placed: [], state: '', answer: '' }; }
function drawExercise(focus) {
    const box = $('#ur-ex'), t = st.topic, r = st.run && st.run.id === t.id ? st.run : null, d = data.done[t.id];
    if (!r) {
        const next = todayTopic(data.done, today()).next, doneToday = d && d.day === today();
        box.innerHTML = d ? `<h4>${doneToday ? 'Finished for today' : 'Exercises'}</h4><p class="ur-p">You got ${d.first} of ${d.of} right the first time.${doneToday && next ? ' The next topic opens tomorrow.' : ''}</p>
            <div class="ur-actions"><button type="button" class="ur-main" data-talktopic="1">Use it in a conversation</button><button type="button" class="ur-second" data-start="1">Do the exercises again</button>${doneToday && next ? '<button type="button" class="ur-second" data-ahead="1">Do the next topic now</button>' : ''}</div>`
            : `<h4>Exercises</h4><p class="ur-p">Six short ones. A wrong answer comes back at the end until you get it.</p><div class="ur-actions"><button type="button" class="ur-main" data-start="1">Start the exercises</button></div>`;
        return;
    }
    const e = t.exercises[r.queue[r.pos]], seed = t.id + r.queue[r.pos], ok = r.state === 'ok', shown = !!r.state;
    let body;
    if (e.kind === 'choose') {
        const [a, b] = e.gap.split('___');
        body = `<p class="ur-ask">Choose the missing word</p><p class="ur-en">${esc(e.en)}</p><p lang="ur" dir="rtl" class="ur-big ur-gap">${esc(a)}<span class="ur-blank">${shown ? esc(e.right) : '&nbsp;'}</span>${esc(b)}</p>
            <div class="ur-opts" dir="rtl">${shuffled([e.right, ...e.wrong], seed).map(o => `<button type="button" lang="ur" data-opt="${esc(o)}"${shown ? ' disabled' : ''} class="${shown && o === e.right ? 'ok' : shown && o === r.answer ? 'no' : ''}">${esc(o)}</button>`).join('')}</div>`;
    } else if (e.kind === 'order') {
        const words = shuffled(wordsOf(e.ur).map((w, i) => [w, i]), seed);
        body = `<p class="ur-ask">Put the words in order</p><p class="ur-en ur-say-this">${esc(e.en)}</p>
            <div class="ur-opts ur-placed" dir="rtl" aria-label="Your sentence">${r.placed.map((i, k) => `<button type="button" lang="ur" data-unplace="${k}"${shown ? ' disabled' : ''}>${esc(words.find(w => w[1] === i)[0])}</button>`).join('') || '<span class="ur-empty">Tap the words below</span>'}</div>
            <div class="ur-opts" dir="rtl" aria-label="Words">${words.map(([w, i]) => `<button type="button" lang="ur" data-place="${i}"${shown || r.placed.includes(i) ? ' disabled' : ''}>${esc(w)}</button>`).join('')}</div>`;
    } else {
        body = `<form data-form="write"><label class="ur-ask" for="ur-write">Write this in Urdu</label><p class="ur-en ur-say-this">${esc(e.en)}</p><input id="ur-write" type="text" dir="auto" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Urdu or roman letters" value="${esc(r.answer)}"${shown ? ' disabled' : ''}>${shown ? '' : '<div class="ur-actions"><button type="submit" class="ur-main">Check</button></div>'}</form>`;
    }
    const full = e.kind === 'choose' ? '' : `<div class="ur-line">${ur(e.ur, 'ur-big')}${sayBtn(e)}</div><div class="ur-roman">${esc(e.roman)}</div>`;
    const last = r.pos === r.queue.length - 1;
    box.innerHTML = `<div class="ur-count">Exercise ${r.pos + 1} of ${r.queue.length}</div>${body}
        <div aria-live="polite">${shown ? `<div class="ur-verdict ${ok ? 'ok' : 'no'}"><b>${ok ? 'Correct' : e.kind === 'choose' ? 'Not this one' : 'The usual answer is'}</b>${ok && e.kind === 'write' || !ok ? full : ok && e.kind === 'order' ? `<div class="ur-roman">${esc(e.roman)}</div>` : ''}${e.why ? `<p class="ur-p">${mix(e.why)}</p>` : ''}</div>
        <div class="ur-actions"><button type="button" class="ur-main" data-next="1">${last ? 'Finish' : 'Next'}</button>${!ok && e.kind === 'write' ? '<button type="button" class="ur-second" data-mine="1">Mine means the same</button>' : ''}</div>` : ''}</div>`;
    if (focus) (shown ? box.querySelector('[data-next]') : box.querySelector('input, .ur-opts button:not([disabled])'))?.focus({ preventScroll: true });
}
function answer(ok, given) {
    const r = st.run, i = r.queue[r.pos], e = st.topic.exercises[i];
    r.state = ok ? 'ok' : 'no'; r.answer = given;
    if (ok) { if (!r.tried.has(i)) r.first++; }
    else { r.queue.push(i); if (!r.tried.has(i)) { remember(e.kind === 'choose' ? { said: e.gap.replace('___', given), right: e.gap.replace('___', e.right), why: e.why, en: e.en } : { said: given, right: e.ur, roman: e.roman, hi: e.hi, why: `From “${st.topic.title}”`, en: e.en, alt: e.alt }); } }
    r.tried.add(i);
    drawExercise(true);
}
function remember(m) { addMistake(data.mistakes, m, today()); save(); drawPills(); }
const forget = right => { const i = data.mistakes.findIndex(m => m.right === right); if (i >= 0) { const m = data.mistakes[i]; if ((m.times || 1) > 1) m.times--; else data.mistakes.splice(i, 1); } save(); drawPills(); };
function nextExercise() {
    const r = st.run;
    if (r.pos < r.queue.length - 1) { Object.assign(r, { pos: r.pos + 1, state: '', answer: '', placed: [] }); drawExercise(true); return; }
    const old = data.done[st.topic.id], of = st.topic.exercises.length;
    // Repeating on the same day keeps the first score of that day.
    if (!old || old.day !== today()) data.done[st.topic.id] = { day: today(), first: r.first, of };
    st.run = null; save(); drawTopic(); $('#ur-ex').scrollIntoView({ block: 'nearest' }); $('#ur-ex .ur-main').focus({ preventScroll: true });
}

// ---------- conversation ----------
const topicOf = () => TOPICS.find(t => t.id === data.topic);
function drawTalk() {
    const box = $('#ur-talk');
    if (!data.who) {
        box.innerHTML = `<section class="ur-card"><h4>How do you speak about yourself?</h4><p class="ur-p">Urdu verbs change with the speaker, so the trainer has to know this to correct you.</p>
            <div class="ur-two"><button type="button" data-who="m">As a man<span lang="ur" dir="rtl">میں جاتا ہوں</span></button><button type="button" data-who="f">As a woman<span lang="ur" dir="rtl">میں جاتی ہوں</span></button></div></section>`;
        return;
    }
    if (!data.chat.length || st.setup) return drawSetup(box);
    const draft = $('#ur-text')?.value || '';
    box.innerHTML = `
        <div class="ur-chatbar"><div><b>${esc(SCENES[data.scene]?.name || SCENES.free.name)}</b><small>${esc(LEVELS[data.level]?.name || '')}${topicOf() ? ', using ' + mix(topicOf().title) : ''}</small></div><button type="button" class="ur-second" data-new="1">New conversation</button></div>
        <div class="ur-show" role="group" aria-label="Show">${[['roman', 'Roman letters'], ['en', 'English'], ['aloud', 'Read aloud']].filter(([k]) => k !== 'aloud' || voices.some(v => /^(ur|hi)/i.test(v.lang))).map(([k, n]) => `<button type="button" class="filter-pill${data[k] ? ' active' : ''}" data-show="${k}" aria-pressed="${!!data[k]}">${n}</button>`).join('')}</div>
        <div id="ur-log" role="log">${data.chat.map(bubble).join('')}</div>
        <form class="ur-send" data-form="send">
            <div id="ur-note" class="ur-note" role="status"></div>
            <label class="sr-only" for="ur-text">Your answer in Urdu</label>
            <div class="ur-box"><textarea id="ur-text" rows="1" dir="auto" maxlength="400" autocomplete="off" autocapitalize="off" placeholder="Answer in Urdu"></textarea>
            ${Rec ? `<button type="button" id="ur-mic" data-mic="1" aria-pressed="false" aria-label="Speak your answer">${icon.mic}</button>` : ''}<button type="submit" class="ur-main">Send</button></div>
        </form>`;
    $('#ur-text').value = draft;
}
function drawSetup(box) {
    box.innerHTML = `<section class="ur-card"><h4>Talk with the trainer</h4><p class="ur-p">Write${Rec ? ' or speak' : ''} in Urdu script or roman letters. The trainer answers you and corrects every mistake.</p>
        <div class="ur-label" id="ur-l1">Your level</div><div class="ur-seg" role="group" aria-labelledby="ur-l1">${Object.entries(LEVELS).map(([k, l]) => `<button type="button" data-level="${k}" aria-pressed="${data.level === k}">${l.name}</button>`).join('')}</div>
        <div class="ur-label" id="ur-l2">Where are you?</div><div class="ur-scenes" role="group" aria-labelledby="ur-l2">${Object.entries(SCENES).map(([k, s]) => `<button type="button" data-scene="${k}" aria-pressed="${data.scene === k}">${esc(s.name)}</button>`).join('')}</div>
        <label class="ur-label" for="ur-pick">Practise a topic</label><select id="ur-pick"><option value="">No particular topic</option>${TOPICS.map(t => `<option value="${t.id}"${t.id === data.topic ? ' selected' : ''}>${t.n}. ${esc(t.title)}</option>`).join('')}</select>
        <div class="ur-actions"><button type="button" class="ur-main" data-begin="1">Start talking</button>${data.chat.length ? '<button type="button" class="ur-second" data-back="1">Go back</button>' : ''}<button type="button" class="ur-second" data-who="">I speak as ${data.who === 'f' ? 'a woman' : 'a man'}. Change</button></div>
        <p class="ur-fine">The trainer is a free Google AI (Gemini). It can be wrong, and Google may use what you write to improve its products, so leave out private things.</p></section>`;
}
function bubble(m, i) {
    if (!m.me) {
        const lastOne = i === data.chat.length - 1;
        return `<div class="ur-msg them"><div class="ur-line">${ur(m.ur, 'ur-big')}${sayBtn(m)}</div>${data.roman && m.roman ? `<div class="ur-roman">${esc(m.roman)}</div>` : ''}${m.en ? (data.en || m.open ? `<div class="ur-en">${esc(m.en)}</div>` : `<button type="button" class="ur-link" data-mean="${i}">What does it mean?</button>`) : ''}
            ${lastOne && m.hint ? (m.hinted ? `<div class="ur-hint"><small>You could say</small><div class="ur-line">${ur(m.hint.ur, 'ur-big')}${sayBtn(m.hint)}</div><div class="ur-roman">${esc(m.hint.roman)}</div><div class="ur-en">${esc(m.hint.en)}</div></div>` : `<button type="button" class="ur-link" data-hint="${i}">Help me answer</button>`) : ''}</div>`;
    }
    const f = m.fix;
    const fix = m.state === 'wait' ? '<div class="ur-fix wait">Checking…</div>' : m.state === 'err' ? `<div class="ur-fix no">${esc(m.err)} <button type="button" class="ur-link" data-retry="${i}">Send again</button></div>`
        : !f ? '' : `<div class="ur-fix ${f.fine ? 'ok' : 'no'}">${f.fine ? '<b>Correct</b>' : `<b>Say it like this</b><p class="ur-big ${isUrdu(f.corrected) ? '' : 'ur-latin'}" ${isUrdu(f.corrected) ? 'lang="ur" dir="rtl"' : ''}>${markChanges(m.text, f.corrected).map(w => w.changed ? `<mark>${esc(w.w)}</mark>` : esc(w.w)).join(' ')}</p>${f.en ? `<div class="ur-en">${esc(f.en)}</div>` : ''}
            ${f.mistakes.length ? `<ul>${f.mistakes.map(x => `<li><span class="ur-swap">${x.wrong ? `<s>${ur(x.wrong)}</s>` : '<i>missing</i>'}<span aria-label="should be">→</span>${x.right ? `<b>${ur(x.right)}</b>` : '<i>leave it out</i>'}</span>${x.why ? `<span class="ur-why">${mix(x.why)}</span>` : ''}</li>`).join('')}</ul>` : ''}`}
            ${f.strong ? '<small class="ur-again">Checked again</small>' : `<button type="button" class="ur-link" data-again="${i}"${m.checking ? ' disabled' : ''}>${m.checking ? 'Checking again…' : 'Check again'}</button>`}${m.err ? `<small class="ur-again">${esc(m.err)}</small>` : ''}</div>`;
    return `<div class="ur-msg me">${ur(m.text, 'ur-big')}</div>${fix}`;
}
function begin() {
    const t = topicOf();
    data.chat = [{ me: false, ...openerFor(data.scene, data.who), topic: t ? t.id : '' }];
    st.setup = false; save(); drawTalk(); if (data.aloud) say(data.chat[0]);
    $('#ur-text').focus({ preventScroll: true });
}
async function call(i, strong) {
    const m = data.chat[i];
    const body = JSON.stringify({ text: m.text, spoken: m.spoken, strong, level: data.level, scene: data.scene, who: data.who, topic: data.topic, history: data.chat.slice(0, i).map(h => ({ me: h.me, text: h.me ? (h.fix ? h.fix.corrected : h.text) : h.ur })) });
    const post = async again => fetch('/api/urdu', { method: 'POST', headers: { 'Content-Type': 'application/json', ...await window.hisabAuthHeaders(again) }, body });
    if (!window.hisabSignedIn || !window.hisabSignedIn()) throw new Error('Sign in to Hisab first, then send it again.');
    let r;
    try { r = await post(false); if (r.status === 401) r = await post(true); } catch (e) { throw new Error('No internet.'); }
    const j = await r.json().catch(() => null);
    if (!j || !j.ok) throw new Error((j && j.error) || 'The trainer couldn’t answer.');
    return j;
}
const fixOf = j => ({ fine: j.fine, corrected: j.corrected, en: j.en, mistakes: j.mistakes, strong: !!j.strong });
const mistakeOf = (m, f) => ({ said: m.text, right: f.corrected, why: f.mistakes.map(x => x.why).filter(Boolean).join(' '), en: f.en });
async function send(i) {
    const m = data.chat[i], chat = data.chat;
    m.state = 'wait'; m.err = ''; st.busy = true; drawTalk(); toEnd();
    try {
        const j = await call(i, false);
        delete m.state; m.fix = fixOf(j);
        if (!m.fix.fine) remember(mistakeOf(m, m.fix));
        if (chat === data.chat) { chat.push({ me: false, ...j.reply, hint: j.hint }); if (data.aloud && st.view === 'talk') say(j.reply); }
    } catch (e) { m.state = 'err'; m.err = e.message; }
    st.busy = false; save();
    if (st.view === 'talk' && !st.setup && chat === data.chat) { drawTalk(); toEnd(); }
}
async function again(i) {
    const m = data.chat[i], chat = data.chat;
    m.checking = true; m.err = ''; st.busy = true; drawTalk();
    try {
        const j = await call(i, true);
        if (!m.fix.fine) forget(m.fix.corrected);
        m.fix = { ...fixOf(j), strong: true };
        if (!m.fix.fine) remember(mistakeOf(m, m.fix));
    } catch (e) { m.err = e.message; }
    delete m.checking; st.busy = false; save(); if (st.view === 'talk' && !st.setup && chat === data.chat) drawTalk();
}
const toEnd = () => $('#ur-log')?.lastElementChild?.scrollIntoView({ block: 'center' });

// ---------- my mistakes ----------
function drawMistakes(focus) {
    const box = $('#ur-mistakes'), due = dueMistakes(data.mistakes, today());
    if (!st.prac || !data.mistakes.includes(st.prac.m)) st.prac = due.length ? { m: due[0], state: '', given: '' } : null;
    const p = st.prac;
    let top;
    if (p) {
        const m = p.m, ok = p.state === 'ok';
        top = `<section class="ur-card"><div class="ur-count">${due.length} to practise today</div><form data-form="fix"><label class="ur-ask" for="ur-fixin">Say this correctly</label>${m.en ? `<p class="ur-en ur-say-this">${esc(m.en)}</p>` : ''}
            <p class="ur-was"><small>You wrote</small>${ur(m.said, 'ur-big')}</p>
            <input id="ur-fixin" type="text" dir="auto" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="The correct sentence" value="${esc(p.given)}"${p.state ? ' disabled' : ''}>
            ${p.state ? '' : '<div class="ur-actions"><button type="submit" class="ur-main">Check</button></div>'}</form>
            <div aria-live="polite">${p.state ? `<div class="ur-verdict ${ok ? 'ok' : 'no'}"><b>${ok ? 'Correct' : 'The answer is'}</b><div class="ur-line">${ur(m.right, 'ur-big')}${sayBtn({ ur: m.right, hi: m.hi })}</div>${m.roman ? `<div class="ur-roman">${esc(m.roman)}</div>` : ''}${m.why ? `<p class="ur-p">${mix(m.why)}</p>` : ''}</div>
            <div class="ur-actions"><button type="button" class="ur-main" data-graded="${ok ? 1 : 0}">Next</button>${ok ? '' : '<button type="button" class="ur-second" data-graded="1">Mine means the same</button>'}</div>` : ''}</div></section>`;
    } else top = `<section class="ur-card"><h4>${data.mistakes.length ? 'Nothing to practise today' : 'No mistakes yet'}</h4><p class="ur-p">${data.mistakes.length ? 'Your mistakes come back a few days apart until you have them right three times more.' : 'What you get wrong in the exercises and the conversation is kept here, so you can practise it.'}</p></section>`;
    box.innerHTML = top + (data.mistakes.length ? `<h4 class="ur-h">All mistakes</h4><ul class="ur-all">${data.mistakes.map((m, i) => p && m === p.m && !p.state ? '' : `<li><div><s>${ur(m.said)}</s><b>${ur(m.right)}</b>${m.why ? `<span class="ur-why">${mix(m.why)}</span>` : ''}</div><button type="button" class="ur-link" data-del="${i}">Remove</button></li>`).join('')}</ul>` : '');
    if (focus) box.querySelector(p && p.state ? '[data-graded]' : '#ur-fixin')?.focus({ preventScroll: true });
}

// ---------- events ----------
function onClick(e) {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const d = b.dataset, r = st.run;
    if (d.view) { go(d.view); $(`[data-view="${d.view}"]`).focus({ preventScroll: true }); }
    else if ('say' in d) say({ ur: d.say, hi: d.hi });
    else if (d.start) { startRun(); drawExercise(true); }
    else if (d.opt) answer(d.opt === st.topic.exercises[r.queue[r.pos]].right, d.opt);
    else if (d.place || d.unplace) {
        const ex = st.topic.exercises[r.queue[r.pos]], words = wordsOf(ex.ur);
        if (d.place) r.placed.push(Number(d.place)); else r.placed.splice(Number(d.unplace), 1);
        if (r.placed.length === words.length) { const s = r.placed.map(i => words[i]).join(' '); answer(matches(s, ex), s); } else drawExercise(true);
    }
    else if (d.next) nextExercise();
    else if (d.mine) { const i = r.queue[r.pos], ex = st.topic.exercises[i]; r.queue.pop(); r.state = 'ok'; r.first++; forget(ex.ur); drawExercise(true); }
    else if (d.all) { st.all = !st.all; const y = scrollY; drawTopic(); scrollTo(0, y); $('[data-all]').focus({ preventScroll: true }); }
    else if (d.topic) { st.topic = TOPICS.find(t => t.id === d.topic); st.run = null; drawTopic(); st.el.scrollIntoView({ block: 'start' }); }
    else if (d.ahead) { st.topic = todayTopic(data.done, today()).next; st.run = null; drawTopic(); st.el.scrollIntoView({ block: 'start' }); }
    else if (d.talktopic) { data.topic = st.topic.id; st.setup = true; save(); go('talk'); st.el.scrollIntoView({ block: 'start' }); }
    else if ('who' in d) { data.who = d.who; save(); drawTalk(); }
    else if (d.level) { data.level = d.level; save(); drawTalk(); $(`[data-level="${d.level}"]`).focus({ preventScroll: true }); }
    else if (d.scene) { data.scene = d.scene; save(); drawTalk(); $(`[data-scene="${d.scene}"]`).focus({ preventScroll: true }); }
    else if (d.begin) begin();
    else if (d.back) { st.setup = false; drawTalk(); }
    else if (d.new) { if (st.busy) return; stopMic(); st.setup = true; drawTalk(); }
    else if (d.show) { data[d.show] = !data[d.show]; save(); drawTalk(); $(`[data-show="${d.show}"]`).focus({ preventScroll: true }); }
    else if (d.mean) { data.chat[d.mean].open = true; drawTalk(); }
    else if (d.hint) { data.chat[d.hint].hinted = true; drawTalk(); }
    else if (d.mic) listen();
    else if (d.retry) { if (!st.busy) send(Number(d.retry)); }
    else if (d.again) { if (!st.busy) again(Number(d.again)); }
    else if (d.graded) { markMistake(data.mistakes, st.prac.m, d.graded === '1', today()); st.prac = null; save(); drawPills(); drawMistakes(true); }
    else if (d.del) { data.mistakes.splice(Number(d.del), 1); save(); drawPills(); drawMistakes(); }
}
function onChange(e) { if (e.target.id === 'ur-pick') { data.topic = e.target.value; save(); } }
function onSubmit(e) {
    e.preventDefault();
    const f = e.target.dataset.form;
    if (f === 'write') { const v = $('#ur-write').value.trim(); if (v) answer(matches(v, st.topic.exercises[st.run.queue[st.run.pos]]), v); }
    else if (f === 'fix') { const v = $('#ur-fixin').value.trim(), m = st.prac.m; if (v) { st.prac.given = v; st.prac.state = matches(v, { ur: m.right, roman: m.roman, alt: m.alt }) ? 'ok' : 'no'; drawMistakes(true); } }
    else if (f === 'send') {
        const box = $('#ur-text'), v = box.value.replace(/\s+/g, ' ').trim(), lastOne = data.chat[data.chat.length - 1];
        if (!v || st.busy) return;
        stopMic(); box.value = '';
        // An unsent message is replaced by the new one, so the talk never has two answers in a row.
        if (lastOne.me && lastOne.state) data.chat.pop();
        data.chat.push({ me: true, text: v, spoken: st.spoken }); st.spoken = false;
        send(data.chat.length - 1);
    }
}

function watch() {
    const tab = document.getElementById('tab-urdu');
    if (!tab) return;
    // A message that was waiting when the app closed can be sent again.
    for (const m of data.chat) { if (m.state === 'wait') { m.state = 'err'; m.err = 'This was not sent.'; } delete m.checking; }
    let was = false;
    const maybe = () => { const on = tab.classList.contains('active'); if (on && !was) render(); if (!on && was) { stopMic(); try { speechSynthesis.cancel(); } catch (e) { } } was = on; };
    new MutationObserver(maybe).observe(tab, { attributes: true, attributeFilter: ['class'] });
    maybe();
}
window.HisabUrdu = { render, data };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch();
