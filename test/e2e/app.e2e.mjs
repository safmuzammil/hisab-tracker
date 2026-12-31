// node test/e2e/app.e2e.mjs — opens the real app in Chrome (signed out, Firebase stubbed) and uses it like a person:
// every tab, ticking tasks, Swalath counting, the new-day refresh, Hijri sighting, summaries and the home-screen shortcuts.
// Needs: npm i --no-save playwright && npx playwright install chromium   (CHROME_PATH=… to use an existing Chrome)
import assert from 'node:assert';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TYPES = { js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', html: 'text/html', json: 'application/json', svg: 'image/svg+xml', png: 'image/png' };
const STUB = {
    'firebase-app.js': 'export function initializeApp(){return {}}',
    'firebase-auth.js': `export function getAuth(){return {}} export async function signInWithPopup(){} export async function signInWithRedirect(){} export async function getRedirectResult(){return null}
export class GoogleAuthProvider{addScope(){} setCustomParameters(){}} export async function signOut(){} export function onAuthStateChanged(a,cb){setTimeout(()=>cb(null),50);return ()=>{}}
export async function setPersistence(){} export const browserLocalPersistence={}; export async function reauthenticateWithPopup(){}`,
    'firebase-firestore.js': `export function getFirestore(){return {}} export function doc(){return {}} export async function setDoc(){} export async function getDoc(){return {exists:()=>false,data:()=>null}} export function onSnapshot(){return ()=>{}}`,
    'firebase-messaging.js': `export function getMessaging(){return {}} export async function getToken(){return ''} export function onMessage(){return ()=>{}} export async function isSupported(){return false}`,
};
const IGNORE = /Failed to load resource|vibrate|ERR_|net::/;

async function route(r) {
    const u = r.request().url();
    if (u.startsWith('http://app.test/')) {
        const p = decodeURIComponent(u.slice('http://app.test/'.length).split(/[?#]/)[0]) || 'index.html';
        const f = path.join(ROOT, p);
        if (!f.startsWith(ROOT) || !existsSync(f)) return r.fulfill({ status: 404, body: '' });
        if (p === 'app.js' && process.env.HISAB_TEST_HOOKS !== '0') {
            // Give the test a handle on a few internals; the shipped file is unchanged.
            const body = readFileSync(f, 'utf8') + '\n;Object.assign(window,{__t:{getTasks:()=>tasks,budget:()=>budgetData,balances:()=>accountBalances(),zakat:()=>zakatEngine(),history:()=>activityHistory,deen:()=>deenData,toDateKey,render,getTaskStatus,dailyDeenMap,extra:()=>extraData,rd:()=>rd(),loadSurahList,setUser:u=>{currentUser=u}}});\n';
            return r.fulfill({ body, headers: { 'content-type': 'text/javascript' } });
        }
        return r.fulfill({ path: f, headers: { 'content-type': TYPES[p.split('.').pop()] || 'application/octet-stream' } });
    }
    for (const [name, body] of Object.entries(STUB)) if (u.includes(name)) return r.fulfill({ body, headers: { 'content-type': 'text/javascript' } });
    if (process.env.SHOTS && /fonts\.(googleapis|gstatic)\.com/.test(u)) return r.continue(); // real fonts in screenshots
    if (process.env.OFFLINE_CDN === '1' || !/cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com/.test(u)) return r.fulfill({ status: 503, body: '' });
    return r.continue();
}

const DAY = 86400000;
function seed(now) {
    const T = (i, title, type, base = 1, cur = 300) => ({ id: 't' + i, title, type, baseTarget: base, totalYearlyTarget: cur, currentTarget: cur, createdAt: now - 30 * DAY });
    return {
        hisab_tasks: [T(1, 'Kahf', 'weekly'), T(2, 'Mulk', 'daily'), T(3, 'Waqia', 'daily'), T(4, 'Exercise', 'daily'), T(5, 'Read book', 'daily', 30, 9000), T(9, 'Swalath', 'daily', 100, 3000)],
        hisab_extra: { goals: { hizb: 1, swalath: 100, dhikr: 600 }, prayerLog: {} },
        hisab_deen: { dhikr: [{ id: 'dkA', name: 'Swalath', intention: 'Immu mens', target: 4444, current: 1384, updatedAt: now - 5000 }, { id: 'dkB', name: 'Swalath', intention: 'Other', target: 4444, current: 0, updatedAt: now - 9e8 }], quran: [] },
        // A dhikr log that lost its link on a round trip through the Google Sheet (the Dec 7 bug).
        hisab_history: [{ id: String(now - 5002), title: 'Dhikr: Swalath', amount: 100, category: 'deen', actionType: 'complete', taskType: '', timestamp: now - 5000 }],
        hisab_onboarded: '1',
    };
}

let browser, failures = 0, passed = 0;
async function check(name, fn) {
    if (process.env.ONLY && !new RegExp(process.env.ONLY).test(name)) return; // ONLY='Money' runs just those
    try { await fn(); passed++; console.log('  ✓ ' + name); }
    catch (e) { failures++; console.log('  ✗ ' + name + '\n      ' + String(e && e.message || e).split('\n').slice(0, 6).join('\n      ')); }
}
async function openApp({ at = new Date(2026, 11, 7, 10, 0), hash = '#dashboard', viewport = { width: 1280, height: 900 }, more = {} } = {}) {
    const ctx = await browser.newContext({ serviceWorkers: 'block', viewport });
    await ctx.route('**/*', route);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push('page error: ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !IGNORE.test(m.text())) errors.push('console: ' + m.text()); });
    page.on('dialog', d => d.dismiss().catch(() => { }));
    await page.clock.install({ time: at });
    const s = { ...seed(at.getTime()), ...more };
    await page.addInitScript(s => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); for (const k in s) localStorage.setItem(k, typeof s[k] === 'string' ? s[k] : JSON.stringify(s[k])); } }, s);
    await page.goto('http://app.test/index.html' + hash);
    await page.clock.runFor(3000);
    return { ctx, page, errors };
}
const noErrors = errors => assert.deepEqual(errors, [], errors.join('\n'));

browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
console.log('e2e:');

await check('every tab opens without errors', async () => {
    const { ctx, page, errors } = await openApp();
    for (const t of ['dashboard', 'tasks', 'bad-habits', 'deen', 'read', 'play', 'budget', 'compact', 'backlog', 'journal', 'kitab', 'mirath', 'ibarah', 'urdu']) {
        await page.evaluate(t => { if (t === 'tasks') setTaskFilter('all'); switchTab(t); }, t); await page.clock.runFor(500);
        const want = t === 'bad-habits' ? 'tasks' : t; // Habits now live inside Tasks
        assert.ok(await page.evaluate(t => document.getElementById('tab-' + t)?.classList.contains('active'), want), t + ' did not open');
        if (t === 'bad-habits') assert.ok(await page.evaluate(() => document.getElementById('tab-tasks').classList.contains('show-habits') && getComputedStyle(document.getElementById('good-habit-list-container')).display !== 'none' && getComputedStyle(document.getElementById('task-list-container')).display === 'none'), 'habits shown inside Tasks');
    }
    for (const v of ['quran', 'editorials', 'library', 'tracker', 'world', 'notes']) { await page.evaluate(v => setReadView(v), v); await page.clock.runFor(300); }
    for (const v of ['sudoku', 'review', 'crossword']) { await page.evaluate(v => setPlayView(v), v); await page.clock.runFor(300); }
    await page.evaluate(() => openNotifSettings()); await page.clock.runFor(300);
    noErrors(errors); await ctx.close();
});

await check('ticking a task in Compact updates the list and Today', async () => {
    const { ctx, page, errors } = await openApp({ hash: '#compact' });
    const before = await page.innerText('#compact-sub');
    await page.evaluate(() => logProgress('t2', 1)); await page.clock.runFor(400);
    const after = await page.innerText('#compact-sub');
    const n = s => Number((s.match(/(\d+) left/) || [])[1]);
    assert.equal(n(after), n(before) - 1, `${before} → ${after}`);
    assert.ok(!(await page.innerText('#compact-body')).includes('Mulk'), 'Mulk still listed after ticking');
    noErrors(errors); await ctx.close();
});

await check('Swalath logged to a commitment counts toward today (even an unlinked log)', async () => {
    const { ctx, page, errors } = await openApp({ hash: '#compact' });
    const chips = (await page.innerText('#compact-body')).split('\n').slice(0, 3).join(' ');
    assert.match(chips, /Swalath 100\/100/, chips);
    const h = await page.evaluate(() => __t.history().find(x => /^Dhikr:/.test(x.title)));
    assert.equal(h.dhikrId, 'dkA', 'old log relinked to Immu mens');
    noErrors(errors); await ctx.close();
});

await check('a new day refreshes the open app', async () => {
    const { ctx, page, errors } = await openApp({ at: new Date(2026, 11, 7, 23, 59), hash: '#compact' });
    await page.evaluate(() => logProgress('t2', 1)); await page.clock.runFor(300);
    assert.ok(!(await page.innerText('#compact-body')).includes('Mulk'));
    await page.clock.runFor(120000);
    assert.match(await page.innerText('#compact-sub'), /Tuesday/);
    assert.ok((await page.innerText('#compact-body')).includes('Mulk'), 'daily task did not come back on the new day');
    noErrors(errors); await ctx.close();
});

await check('Hijri: moon sighted / not sighted set the next month', async () => {
    const { ctx, page, errors } = await openApp({ at: new Date(2027, 0, 7, 10, 0) });
    assert.match(await page.innerText('#dash-greeting-date'), /29 Rajab 1448/i);
    await page.evaluate(() => openNotifSettings()); await page.clock.runFor(300);
    await page.click('text=Moon sighted'); await page.clock.runFor(300);
    await page.clock.runFor(DAY);
    assert.match(await page.innerText('#dash-greeting-date'), /1 Sha.ban 1448/i);
    noErrors(errors); await ctx.close();
});

await check('Hijri: tap the date on Today and correct it by ±1 day for a local sighting', async () => {
    const { ctx, page, errors } = await openApp({ at: new Date(2026, 11, 19, 10, 0) });
    const hero = () => page.innerText('#dash-greeting-date');
    assert.match(await hero(), /10 Rajab 1448/i);
    await page.click('#dash-greeting-date button.hijri'); await page.clock.runFor(400);
    assert.ok(await page.isVisible('#hijri-settings .hj-fix'), 'Hijri box did not open');
    await page.click('#hijri-settings .hj-fix button:nth-child(2)'); await page.clock.runFor(300);
    assert.match(await hero(), /11 Rajab 1448/i);
    await page.click('#hijri-settings .hj-fix button:nth-child(1)'); await page.clock.runFor(300);
    await page.click('#hijri-settings .hj-fix button:nth-child(1)'); await page.clock.runFor(300);
    assert.match(await hero(), /9 Rajab 1448/i);
    assert.match(await page.innerText('#hijri-settings'), /Rajab began .*\(sighted\)/);
    await page.clock.runFor(DAY);
    assert.match(await hero(), /10 Rajab 1448/i, 'the next day did not follow the correction');
    noErrors(errors); await ctx.close();
});

await check('morning summary arrives once at its time', async () => {
    const { ctx, page, errors } = await openApp({ at: new Date(2026, 11, 12, 6, 58) });
    await page.evaluate(() => { window.__notifs = []; window.Notification = class { static permission = 'granted'; static requestPermission() { return Promise.resolve('granted'); } constructor(t, o) { window.__notifs.push([t, o && o.body]); } }; });
    await page.clock.runFor(10 * 60000);
    const n = await page.evaluate(() => window.__notifs.filter(x => /Good morning/.test(x[0])).length);
    assert.equal(n, 1);
    noErrors(errors); await ctx.close();
});

await check('home-screen shortcuts open the right place', async () => {
    const want = { '?do=expense': ['tab-budget', 'expense-modal'], '?do=swalath': ['tab-deen', 'swalath-sheet'], '?do=task': ['tab-tasks', null], '#compact': ['tab-compact', null] };
    for (const [q, [tab, modal]] of Object.entries(want)) {
        const { ctx, page, errors } = await openApp({ hash: q, viewport: { width: 400, height: 860 } });
        await page.clock.runFor(1500);
        const st = await page.evaluate(() => ({ tab: document.querySelector('.tab-content.active')?.id, modals: [...document.querySelectorAll('.modal-overlay')].filter(m => m.style.display === 'flex').map(m => m.id) }));
        assert.equal(st.tab, tab, q);
        if (modal) assert.ok(st.modals.includes(modal), `${q}: ${modal} not open`);
        if (q === '?do=swalath') {
            await page.click('#swalath-sheet .sw-row >> nth=1 >> text=+100'); await page.clock.runFor(400);
            assert.equal(await page.evaluate(() => __t.deen().dhikr[0].current), 1484, '+100 for Immu mens');
        }
        noErrors(errors); await ctx.close();
    }
});

await check('manifest shortcuts point to working pages and icons', async () => {
    const m = JSON.parse(readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
    assert.ok(m.shortcuts.length >= 3);
    for (const s of m.shortcuts) for (const i of s.icons || []) assert.ok(existsSync(path.join(ROOT, i.src)), 'missing icon ' + i.src);
});

await check('Editorials: the Sunday profile shows on Sundays only, Madhyamam headlines open their link', async () => {
    const it = (title, link, pubDate) => ({ title, link, pubDate, intro: '' });
    const days = {
        '2026-12-20': { 'hindu-editorial': [it('Ed A', 'https://www.thehindu.com/opinion/editorial/a/article1.ece', '2026-12-19T18:00:00Z')],
            'hindu-profile': [it('Mark Carney | The search', 'https://www.thehindu.com/news/international/mark-carney/article2.ece', '2026-12-19T17:15:00Z')],
            'madhyamam-editorial': [it('ഇന്ത്യ-ഇ.യു വ്യാപാരകരാർ', 'https://news.google.com/rss/articles/X', '2026-12-20T00:30:00Z')] },
        '2026-12-21': { 'hindu-editorial': [it('Ed B', 'https://www.thehindu.com/opinion/editorial/b/article3.ece', '2026-12-20T18:00:00Z')] },
    };
    for (const [day, at] of [['2026-12-20', new Date(2026, 11, 20, 10, 0)], ['2026-12-21', new Date(2026, 11, 21, 10, 0)]]) {
        const { ctx, page, errors } = await openApp({ at, hash: '#editorials' });
        await ctx.route('**/api/editorials**', r => r.fulfill({ json: { ok: true, date: day, isAdmin: false, items: days[day], updatedAt: at.toISOString(), latestDate: null, lastRun: at.toISOString(), status: {} } }));
        await page.evaluate(() => switchTab('editorials'));
        await page.clock.runFor(2000);
        assert.ok(await page.evaluate(() => document.getElementById('tab-read').classList.contains('active') && document.querySelector('.read-view[data-rview="editorials"]').classList.contains('active')), 'Editorials open inside Read');
        const heads = await page.$$eval('#ed-sections .ed-card h3', hs => hs.map(h => h.textContent));
        const hasProfile = heads.some(h => h.includes('Sunday Profile'));
        assert.equal(hasProfile, day === '2026-12-20', `${day}: ${heads.join(' / ')}`);
        if (day === '2026-12-20') {
            const href = await page.$eval('#ed-sections li[lang="ml"] a.ed-title', a => a.href);
            assert.ok(href.startsWith('https://news.google.com/'), href);
            assert.equal(await page.$$eval('#ed-sections li[lang="ml"] button', b => b.length), 0, 'no in-app reader for Madhyamam');
        }
        noErrors(errors); await ctx.close();
    }
});

await check('Swalath task: ticking it asks how many and for whom, logs in Deen, and undo takes both back', async () => {
    const { ctx, page, errors } = await openApp({ hash: '#tasks' });
    await page.evaluate(() => { __t.history().length = 0; __t.getTasks().push({ id: 't20', title: 'Daily swalath', type: 'daily', baseTarget: 1, totalYearlyTarget: 300, currentTarget: 300, createdAt: Date.now() - 30 * 86400000 }); __t.render(); });
    await page.evaluate(() => quickCompleteTask('t20')); await page.clock.runFor(300);
    assert.ok(await page.isVisible('#deen-task-sheet'), 'sheet did not open');
    assert.equal(await page.$$eval('#deen-task-sheet input[name="dts-for"]', r => r.length), 3, 'General + 2 intentions');
    await page.fill('#dts-n', '313');
    await page.check('#deen-task-sheet input[value="dkB"]');
    await page.click('#deen-task-sheet .dts-actions button:first-child'); await page.clock.runFor(400);
    const st = await page.evaluate(() => ({ dk: __t.deen().dhikr.find(d => d.id === 'dkB').current, done: __t.getTaskStatus(__t.getTasks().find(t => t.id === 't20')).isDone, today: __t.dailyDeenMap()[__t.toDateKey(Date.now())].swalath, tick: __t.history().find(h => h.taskId === 't20') }));
    assert.equal(st.dk, 313); assert.ok(st.done, 'task not ticked'); assert.equal(st.today, 313, 'counted once in Deen');
    assert.ok(st.tick && st.tick.linkedLogId, 'tick is linked to the Deen log');
    await page.evaluate(id => undoAction(id), st.tick.id); await page.clock.runFor(200);
    await page.click('#confirm-sheet-ok'); await page.clock.runFor(400);
    const after = await page.evaluate(() => ({ dk: __t.deen().dhikr.find(d => d.id === 'dkB').current, done: __t.getTaskStatus(__t.getTasks().find(t => t.id === 't20')).isDone, n: __t.history().length }));
    assert.deepEqual(after, { dk: 0, done: false, n: 0 });
    noErrors(errors); await ctx.close();
});

await check('Hizb task: Deen and Tasks tick each other, and a finished juz asks for the dua', async () => {
    const { ctx, page, errors } = await openApp({ hash: '#tasks' });
    await page.evaluate(() => {
        __t.getTasks().push({ id: 't21', title: 'Daily Hizb', type: 'daily', baseTarget: 1, totalYearlyTarget: 300, currentTarget: 300, createdAt: Date.now() - 30 * 86400000 });
        const d = __t.deen(); d.quranStats = { totalHizb: 3, totalJuz: 1, totalKhatm: 0 }; d.quran = [{ id: 'jzX', juz: 5, intention: 'Uppa', completed: false }, { id: 'jzY', juz: 2, intention: 'Ummi', completed: false }]; __t.render();
    });
    await page.evaluate(() => quickCompleteTask('t21')); await page.clock.runFor(300);
    assert.equal(await page.inputValue('#dts-n'), '1');
    await page.click('#deen-task-sheet .dts-actions button:first-child'); await page.clock.runFor(1200);
    assert.equal(await page.evaluate(() => __t.deen().quranStats.totalHizb), 4);
    assert.ok(await page.evaluate(() => __t.getTaskStatus(__t.getTasks().find(t => t.id === 't21')).isDone), 'task not ticked');
    assert.ok(await page.isVisible('#juz-dua-sheet'), 'juz dua sheet did not open');
    const first = await page.innerText('#juz-dua-body .sw-row >> nth=0');
    assert.match(first, /Juz 2[\s\S]*just finished[\s\S]*Ummi/, first);
    await page.click('#jd-jzY button'); await page.clock.runFor(300);
    assert.deepEqual(await page.evaluate(() => __t.deen().quran.map(q => !!q.completed)), [false, true]);
    // Logging in Deen on another day ticks the task too (no sheet).
    await page.clock.runFor(86400000); await page.clock.runFor(3000);
    await page.evaluate(() => quickDeen('hizb', 2)); await page.clock.runFor(400);
    assert.ok(await page.evaluate(() => __t.getTaskStatus(__t.getTasks().find(t => t.id === 't21')).isDone), 'Deen log did not tick the task');
    assert.ok(!(await page.isVisible('#deen-task-sheet')));
    noErrors(errors); await ctx.close();
});

const AYAHS = [7, 286, 200, 176, 120, 165, 206, 75, 129, 109, 123, 111, 43, 52, 99, 128, 111, 110, 98, 135, 112, 78, 118, 64, 77, 227, 93, 88, 69, 60, 34, 30, 73, 54, 45, 83, 182, 88, 75, 85, 54, 53, 89, 59, 37, 35, 38, 29, 18, 45, 60, 49, 62, 55, 78, 96, 29, 22, 24, 13, 14, 11, 11, 18, 12, 12, 30, 52, 52, 44, 28, 28, 20, 56, 40, 31, 50, 40, 46, 42, 29, 19, 36, 25, 22, 17, 19, 26, 30, 20, 15, 21, 11, 8, 8, 19, 5, 8, 8, 11, 11, 8, 3, 9, 5, 4, 7, 3, 6, 3, 5, 4, 5, 6];
const addTask = (page, id, title, base = 1) => page.evaluate(([id, title, base]) => { __t.getTasks().push({ id, title, type: 'daily', baseTarget: base, totalYearlyTarget: 300 * base, currentTarget: 300 * base, createdAt: Date.now() - 30 * 86400000 }); __t.render(); }, [id, title, base]);
const isDone = (page, id) => page.evaluate(id => __t.getTaskStatus(__t.getTasks().find(t => t.id === id)).isDone, id);

await check('Daily Hizb from Deen shows as a daily task (Swalath already has one)', async () => {
    const { ctx, page, errors } = await openApp({ hash: '#tasks' });
    const ts = await page.evaluate(() => __t.getTasks().filter(t => /hizb|swalath/i.test(t.title)).map(t => t.id + ':' + t.type + ':' + t.baseTarget));
    assert.deepEqual(ts.sort(), ['deen-hizb:daily:1', 't9:daily:100']);
    assert.match(await page.innerText('#tab-tasks'), /\bHizb\b/);
    noErrors(errors); await ctx.close();
});

await check('Prayer tasks and the prayer tracker tick each other', async () => {
    const { ctx, page, errors } = await openApp({ hash: '#tasks' });
    await addTask(page, 't30', 'Fajr in jamaah'); await addTask(page, 't31', 'Isha');
    const day = await page.evaluate(() => __t.toDateKey(Date.now()));
    await page.evaluate(d => setPrayerState(d, 'Fajr', 'on'), day); await page.clock.runFor(300);
    assert.ok(await isDone(page, 't30'), 'tracker did not tick the Fajr task');
    await page.evaluate(d => setPrayerState(d, 'Fajr', 'on'), day); await page.clock.runFor(300); // tap again = clear
    assert.ok(!(await isDone(page, 't30')), 'clearing Fajr did not untick the task');
    await page.evaluate(() => quickCompleteTask('t31')); await page.clock.runFor(300);
    assert.equal(await page.evaluate(d => __t.extra().prayerLog[d].Isha, day), 'on', 'ticking Isha did not mark the tracker');
    const tick = await page.evaluate(() => __t.history().find(h => h.taskId === 't31').id);
    await page.evaluate(id => undoAction(id), tick); await page.clock.runFor(200); await page.click('#confirm-sheet-ok'); await page.clock.runFor(300);
    assert.equal(await page.evaluate(d => __t.extra().prayerLog[d].Isha, day), '', 'undo did not clear the tracker');
    noErrors(errors); await ctx.close();
});

await check('Surah tasks tick from the daily surahs / reader, and back', async () => {
    const { ctx, page, errors } = await openApp({ hash: '#tasks' });
    await addTask(page, 't32', 'Mulk 2'); await addTask(page, 't33', 'Surah Waqia');
    await page.evaluate(() => { __t.rd().daily.push({ id: 'dsW', s: 56, when: 'daily', order: 1, lastRead: '' }); });
    await page.evaluate(() => toggleDailyDone('dsW')); await page.clock.runFor(300);
    assert.ok(await isDone(page, 't33'), 'daily surah tick did not tick Waqia');
    await page.evaluate(() => toggleDailyDone('dsW')); await page.clock.runFor(300);
    assert.ok(!(await isDone(page, 't33')), 'unticking the daily surah did not untick the task');
    await page.evaluate(() => quickCompleteTask('t33')); await page.clock.runFor(300);
    assert.equal(await page.evaluate(d => __t.rd().daily[0].lastRead, null), await page.evaluate(() => __t.toDateKey(Date.now())));
    noErrors(errors); await ctx.close();
});

await check('Qada task: asks which prayer, takes it off the counter; the counter ticks the task too', async () => {
    const { ctx, page, errors } = await openApp({ hash: '#tasks' });
    await addTask(page, 't34', 'Qada', 2);
    await page.evaluate(() => { const q = __t.deen().qada; q.Fajr = 5; q.Asr = 2; });
    await page.evaluate(() => quickCompleteTask('t34')); await page.clock.runFor(300);
    assert.equal(await page.$eval('#deen-task-sheet input[name="dts-for"]:checked', r => r.value), 'Fajr');
    await page.fill('#dts-n', '1'); await page.click('#deen-task-sheet .dts-actions button:first-child'); await page.clock.runFor(300);
    assert.equal(await page.evaluate(() => __t.deen().qada.Fajr), 4);
    assert.ok(!(await isDone(page, 't34')), '1 of 2');
    await page.evaluate(() => updateQada('Asr', -1)); await page.clock.runFor(300);
    assert.equal(await page.evaluate(() => __t.deen().qada.Asr), 1);
    assert.ok(await isDone(page, 't34'), 'Prayed 1 on the counter did not tick the Qada task');
    noErrors(errors); await ctx.close();
});

await check('Dhikr task (Istighfar) feeds its commitment, and the commitment ticks the task', async () => {
    const { ctx, page, errors } = await openApp({ hash: '#tasks' });
    await page.evaluate(() => { __t.deen().dhikr.push({ id: 'dkI', name: 'Istighfar', intention: '', target: 10000, current: 0 }); });
    await addTask(page, 't35', 'Istighfar 100', 100);
    await page.evaluate(() => quickCompleteTask('t35')); await page.clock.runFor(300);
    assert.equal(await page.inputValue('#dts-n'), '100');
    await page.click('#deen-task-sheet .dts-actions button:first-child'); await page.clock.runFor(300);
    assert.equal(await page.evaluate(() => __t.deen().dhikr.find(d => d.id === 'dkI').current), 100);
    assert.ok(await isDone(page, 't35'));
    noErrors(errors); await ctx.close();
});

await check('Moving a reading pin forward logs the hizb read and names the juz finished', async () => {
    const { ctx, page, errors } = await openApp({ hash: '#tasks' });
    await addTask(page, 't36', 'Daily Hizb');
    await page.evaluate(A => {
        localStorage.setItem('hisab_surah_list', JSON.stringify(A.map((n, i) => ({ number: i + 1, name: 's' + (i + 1), englishName: 'S' + (i + 1), ayahs: n }))));
        localStorage.setItem('hisab_quran_meta', JSON.stringify({ q: Array.from({ length: 240 }, (_, i) => 1 + Math.floor(i * 6236 / 240)) }));
        const d = __t.deen(); d.quranStats = { totalHizb: 10, totalJuz: 5, totalKhatm: 0 }; d.quran = [{ id: 'jz1', juz: 1, intention: 'Ummi', completed: false }, { id: 'jz9', juz: 9, intention: 'X', completed: false }];
    }, AYAHS);
    await page.evaluate(() => __t.loadSurahList());
    await page.evaluate(() => { const R = __t.rd(); R.pins = [{ id: 'pin1', name: 'Daily reading', color: 'green', s: 2, a: 100, at: 1, order: 1 }, { id: 'pin3', name: 'Study', color: 'orange', s: 1, a: 1, at: 1, order: 3 }]; });
    // 2:100 is global ayah 107; juz 1 ends at ayah 207 (synthetic meta); 2:250 is global 257.
    await page.evaluate(() => setPin('pin1', 2, 250)); await page.clock.runFor(1200);
    const total = await page.evaluate(() => __t.deen().quranStats.totalHizb);
    assert.ok(total > 10 && total < 12, 'hizb logged: ' + total);
    assert.ok(await isDone(page, 't36'), 'pin log did not tick the Hizb task');
    assert.ok(await page.isVisible('#juz-dua-sheet'), 'no dua sheet');
    assert.match(await page.innerText('#juz-dua-body'), /reading pin says you finished Juz 1/);
    await page.evaluate(() => setPin('pin3', 2, 250)); await page.clock.runFor(300); // a Study pin doesn't count
    assert.equal(await page.evaluate(() => __t.deen().quranStats.totalHizb), total);
    noErrors(errors); await ctx.close();
});

await check('Play: the day’s Sudoku can be solved and counts toward the streak and Today', async () => {
    const at = new Date(2026, 11, 21, 10, 0); // Monday → Medium
    const { ctx, page, errors } = await openApp({ at, hash: '#play' });
    await page.evaluate(() => { switchTab('play'); setPlayView('sudoku'); }); await page.clock.runFor(300);
    assert.match(await page.innerText('#sd-body .play-head'), /Medium/);
    const { puzzle, solution } = await page.evaluate(async () => { const S = await import('./lib/sudoku.js'); return S.dailySudoku('2026-12-21'); });
    const empty = puzzle.map((v, i) => v ? -1 : i).filter(i => i >= 0);
    // a wrong number shows as a clash
    const first = empty[0], clash = puzzle.find((v, j) => v && v !== solution[first] && (Math.floor(j / 9) === Math.floor(first / 9)));
    if (clash) { await page.click(`#sd-grid [data-i="${first}"]`); await page.click(`.sd-pad [data-d="${clash}"]`); assert.ok(await page.$eval(`#sd-grid [data-i="${first}"]`, b => b.classList.contains('bad')), 'clash not shown'); await page.click('.sd-tools [data-act="undo"]'); }
    // notes
    await page.click(`#sd-grid [data-i="${first}"]`); await page.keyboard.press('n'); await page.keyboard.press('3'); await page.keyboard.press('n');
    assert.ok(await page.$(`#sd-grid [data-i="${first}"] .sd-notes`), 'note not shown');
    for (const i of empty) { await page.click(`#sd-grid [data-i="${i}"]`); await page.keyboard.press(String(solution[i])); }
    await page.clock.runFor(500);
    assert.match(await page.innerText('#sd-body'), /Solved in/);
    const rec = await page.evaluate(() => __t.rd().play['s:2026-12-21']);
    assert.ok(rec && rec.done && rec.lvl === 'Medium', JSON.stringify(rec));
    assert.match(await page.innerText('#play-streaks'), /1\s*Sudoku/);
    await page.evaluate(() => switchTab('dashboard')); await page.clock.runFor(300);
    assert.match(await page.innerText('#tile-play-sub'), /Sudoku ✓/);
    noErrors(errors); await ctx.close();
});

await check('Play: the news crossword loads, takes typing, files revealed answers in Review', async () => {
    const at = new Date(2026, 11, 20, 10, 0); // Sunday: with a week recap
    const C = await import('../../lib/crossword.js');
    const mk = (a, s, clue) => ({ answer: C.normAnswer(a), enumr: C.enumOf(a), clue, explain: 'Because ' + a, topic: 'Economy', scope: s, link: 'https://www.thehindu.com/x/' + C.normAnswer(a) + '.ece', source: 'The Hindu' });
    const ents = [mk('Repo rate', 'india', 'Rate the RBI held'), mk('Ukraine', 'world', 'Country in a prisoner swap'), mk('Gaganyaan', 'india', 'Human spaceflight mission'), mk('Netanyahu', 'world', 'Israeli PM facing a revolt'), mk('Tariffs', 'world', 'US trade measures'), mk('Assam', 'india', 'State hit by floods')];
    const puzzle = C.buildPuzzle(ents, '2026-12-20'), recap = C.buildPuzzle(ents.slice(0, 5).map(e => ({ ...e, day: '2026-12-17' })), 'recap');
    const { ctx, page, errors } = await openApp({ at, hash: '#dashboard' });
    let calls = 0;
    await ctx.route('**/api/crossword**', r => { calls++; return r.fulfill({ json: { ok: true, date: '2026-12-20', today: '2026-12-20', made: 'gemini', aiOn: true, puzzle, recap } }); });
    await page.evaluate(() => { switchTab('play'); setPlayView('crossword'); }); await page.clock.runFor(500);
    assert.match(await page.innerText('#cw-body'), /Sign in/);
    await page.evaluate(() => { __t.setUser({ uid: 'u', getIdToken: async () => 'tok' }); renderPlay(); }); await page.clock.runFor(1500);
    assert.equal(calls, 1);
    assert.equal(await page.$$eval('#cw-grid .cw-cell', c => c.length) > 20, true);
    // type every answer but the last; reveal the last word
    const list = await page.$$eval('.cw-clue', ls => ls.map(l => +l.dataset.e));
    const tap = sel => page.$eval(sel, el => el.click()); // (smooth scrolling never settles under the fake clock)
    for (const i of list.slice(0, -1)) {
        await tap(`.cw-clue[data-e="${i}"]`);
        await page.keyboard.type(puzzle.entries[i].answer.toLowerCase(), { delay: 0 });
        await page.clock.runFor(50);
    }
    assert.ok(!(await page.evaluate(() => __t.rd().play['c:2026-12-20'])), 'not done yet');
    await tap(`.cw-clue[data-e="${list.at(-1)}"]`);
    // With no points, help can't be bought.
    await tap('.cw-tools [data-act="word"]'); await page.clock.runFor(400);
    assert.ok(!(await page.evaluate(() => __t.rd().play['c:2026-12-20'])), 'no points, no reveal');
    // An extra clue (5) and the word (30) bought from 145 points.
    await page.evaluate(() => { __t.rd().play['c:2026-12-13'] = { done: 1, n: 10, rev: 0, t: 300, pts: 145 }; renderPlay(); }); await page.clock.runFor(300);
    await tap('.cw-tools [data-act="clue"]'); await page.clock.runFor(200);
    assert.match(await page.innerText('.cw-bar-clue'), /Extra clue:/);
    await tap('.cw-tools [data-act="word"]'); await page.clock.runFor(400);
    const rec = await page.evaluate(() => __t.rd().play['c:2026-12-20']);
    assert.ok(rec && rec.done && rec.rev === 1 && rec.cl === 1, JSON.stringify(rec));
    const spent = await page.evaluate(() => Object.entries(__t.rd().play).filter(([k]) => k.startsWith('h:')).map(([, v]) => v.pts).sort());
    assert.deepEqual(spent, [30, 5]);
    assert.match(await page.innerText('#cw-body'), /Read the story/);
    assert.ok(await page.$('.cw-modes [data-mode="recap"]'), 'Sunday recap offered');
    await tap('.cw-modes [data-mode="recap"]'); await page.clock.runFor(200);
    assert.match(await page.innerText('#cw-body'), /This week in the news/);
    await page.evaluate(() => setPlayView('review')); await page.clock.runFor(200);
    assert.equal(await page.$$eval('.review-item', x => x.length), 1, await page.evaluate(() => JSON.stringify(Object.keys(__t.rd().play)) + document.getElementById('review-body').innerText.slice(0, 200)));
    await tap('.review-item .review-done'); await page.clock.runFor(200);
    assert.equal(await page.$$eval('.review-item', x => x.length), 0);
    noErrors(errors); await ctx.close();
});

await check('Play: True or False runs 60 seconds; points, levels, shield, stats and badges add up', async () => {
    const at = new Date(2026, 11, 22, 10, 0); // Tuesday
    const C = await import('../../lib/crossword.js');
    const ents = [['Repo rate', 'india'], ['Ukraine', 'world'], ['Gaganyaan', 'india'], ['Netanyahu', 'world'], ['Tariffs', 'world'], ['Assam', 'india']].map(([a, s]) => ({ answer: C.normAnswer(a), enumr: C.enumOf(a), clue: 'Clue ' + a, scope: s, topic: s === 'india' ? 'Economy' : 'International Relations', link: 'https://www.thehindu.com/x.ece' }));
    const puzzle = C.buildPuzzle(ents, '2026-12-22');
    const tf = Array.from({ length: 12 }, (_, k) => ({ s: 'Statement number ' + k, a: k % 2 === 0, why: 'Fact ' + k, topic: k < 6 ? 'Economy' : 'Polity', scope: k < 6 ? 'india' : 'world', link: 'https://www.bbc.com/news/' + k }));
    const { ctx, page, errors } = await openApp({ at, hash: '#dashboard' });
    await ctx.route('**/api/crossword**', r => r.fulfill({ json: { ok: true, date: '2026-12-22', today: '2026-12-22', made: 'gemini', keySet: true, puzzle, tf, tfMade: 'gemini' } }));
    // History: crossword on Sun 20 and Mon 21? Only Sun 20 and Sat 19 → Monday missed, shield keeps the streak.
    await page.evaluate(() => { const p = __t.rd().play = {}; p['c:2026-12-19'] = { done: 1, n: 10, rev: 0, t: 300 }; p['c:2026-12-20'] = { done: 1, n: 10, rev: 2, t: 600 }; p['s:2026-12-21'] = { done: 1, lvl: 'Medium', t: 500, h: 0 }; });
    await page.evaluate(() => { __t.setUser({ uid: 'u', getIdToken: async () => 'tok' }); switchTab('play'); setPlayView('tf'); }); await page.clock.runFor(1500);
    const mind = await page.innerText('#play-streaks');
    assert.match(mind, /Seeker/); assert.match(mind, /285 points/, mind); // 145 + 80 (crosswords) + 60 (Sudoku under par)
    await page.$eval('.tf-start', b => b.click()); await page.clock.runFor(300);
    for (let k = 0; k < 5; k++) { await page.keyboard.press(k === 3 ? "ArrowRight" : (k % 2 === 0 ? "t" : "f")); await page.clock.runFor(100); } // all 5 right
    await page.clock.runFor(61000);
    const rec = await page.evaluate(() => __t.rd().play['t:2026-12-22']);
    assert.ok(rec && rec.done && rec.c === 5 && rec.n === 12 && rec.pts === 50, JSON.stringify(rec));
    assert.match(await page.innerText('#tf-body'), /5 of 12 right/);
    await page.evaluate(() => setPlayView('stats')); await page.clock.runFor(300);
    const stats = await page.innerText('#stats-body');
    assert.match(stats, /This week vs last week/); assert.match(stats, /Fastest Medium Sudoku/); assert.match(stats, /Economy/);
    assert.ok(await page.$('.badge.got'), 'some badges earned'); assert.ok(await page.$('.badge.locked'), 'locked badges shown');
    const streak = await page.evaluate(() => [...document.querySelectorAll('.mind-chip b')].map(b => b.textContent));
    assert.equal(streak[0], '2', 'crossword streak kept by the shield over Monday: ' + streak);
    noErrors(errors); await ctx.close();
});

await check('Play: wrong Sudoku digits, the Sunday weekly quiz, the daily combo, mystery box, weekly race, double points', async () => {
    const at = new Date(2026, 11, 27, 10, 0); // Sunday
    const C = await import('../../lib/crossword.js');
    const S = await import('../../lib/sudoku.js');
    const ents = [['Repo rate', 'india'], ['Ukraine', 'world'], ['Gaganyaan', 'india'], ['Netanyahu', 'world'], ['Tariffs', 'world'], ['Assam', 'india']].map(([a, sc]) => ({ answer: C.normAnswer(a), enumr: C.enumOf(a), clue: 'Clue ' + a, scope: sc, topic: 'Economy', link: 'https://www.thehindu.com/x.ece' }));
    const puzzle = C.buildPuzzle(ents, '2026-12-27');
    const weekly = C.buildBigQuiz([{ date: '2026-12-22', puzzle }], 8, 'w');
    const { ctx, page, errors } = await openApp({ at, hash: '#dashboard' });
    await ctx.route('**/api/crossword**', r => r.fulfill({ json: { ok: true, date: '2026-12-27', today: '2026-12-27', made: 'gemini', keySet: true, puzzle, tf: [], weekly } }));
    await page.evaluate(() => { __t.setUser({ uid: 'u', getIdToken: async () => 'tok' }); switchTab('play'); setPlayView('sudoku'); }); await page.clock.runFor(1500);
    // a wrong number turns red at once and is counted
    const sd = S.dailySudoku('2026-12-27');
    const i = sd.puzzle.findIndex(v => !v), wrong = sd.solution[i] % 9 + 1;
    await page.evaluate(([i, d]) => { document.querySelector(`#sd-grid [data-i="${i}"]`).click(); document.querySelector(`.sd-pad [data-d="${d}"]`).click(); }, [i, wrong]); await page.clock.runFor(200);
    assert.ok(await page.$eval(`#sd-grid [data-i="${i}"]`, el => el.classList.contains('bad')), 'wrong digit red');
    assert.match(await page.innerText('#sd-body'), /1 mistake \(−5\)/);
    // Sunday: the quiz pill and banner show; play it through
    assert.ok(await page.$eval('#pview-quiz-pill', b => !b.hidden), 'quiz pill shown');
    await page.evaluate(() => setPlayView('quiz')); await page.clock.runFor(300);
    for (let k = 0; k < weekly.length; k++) {
        await page.evaluate(a => document.querySelector(`.bq-opt[data-o="${a}"]`).click(), weekly[k].a); await page.clock.runFor(50);
        await page.evaluate(() => document.querySelector('.bq-next').click()); await page.clock.runFor(50);
    }
    const w = await page.evaluate(() => __t.rd().play['w:2026-12-27']);
    assert.ok(w && w.done && w.c === weekly.length && w.pts === weekly.length * 10 + 30 + 20, JSON.stringify(w));
    // combo: all three daily games done → +25 in the total
    const before = await page.evaluate(() => playTotalPts());
    await page.evaluate(() => { const p = __t.rd().play; p['c:2026-12-27'] = { done: 1, pts: 100 }; p['s:2026-12-27'] = { done: 1, pts: 60 }; p['t:2026-12-27'] = { done: 1, pts: 50 }; });
    assert.equal(await page.evaluate(() => playTotalPts()), before + 100 + 60 + 50 + 25);
    // the combo unlocks the mystery box (10–60, fixed for the day)
    await page.evaluate(() => renderPlay()); await page.clock.runFor(200);
    await page.$eval('.box-banner', b => b.click()); await page.clock.runFor(200);
    const box = await page.evaluate(() => __t.rd().play['k:2026-12-27']);
    assert.ok(box && box.done && box.pts >= 10 && box.pts <= 60, JSON.stringify(box));
    assert.ok(!(await page.$('.box-banner')), 'box opened once');
    // weekly race: a past best week of 300; this week is already past it → +50 once
    await page.evaluate(() => { __t.rd().play['c:2026-12-08'] = { done: 1, pts: 300 }; playAfterResult(); }); await page.clock.runFor(300);
    assert.equal(await page.evaluate(() => __t.rd().play['y:2026-12-21']?.pts), 50);
    assert.match(await page.innerText('#play-streaks'), /Best week beaten/);
    // the day's double-points answer is marked
    await page.evaluate(() => setPlayView('crossword')); await page.clock.runFor(300);
    assert.equal(await page.$$eval('.cw-clue .cw-x2', x => x.length), 1);
    noErrors(errors); await ctx.close();
});

await check('Kitab: wakes the library, asks, shows the checked answer, citations and the page viewer', async () => {
    const { ctx, page, errors } = await openApp({ viewport: { width: 420, height: 900 } });
    const text = 'فصل في الحيض. قال: (أقل سنه تسع سنين) قمرية تقريبا، وأقله يوم وليلة، وأكثره خمسة عشر يوما بلياليها، وغالبه ست أو سبع.';
    const p = { id: 'kanz-1', book_id: 'kanz-raghibin', book: 'كنز', ref: 'Kanz al-Raghibin 1:112', vol: 1, page: 112, vol_end: 1, page_end: 112, page_starts: [[0, 1, 112]], kitab: 'كتاب الطهارة', bab: 'باب الحيض', fasl: '', matn_ranges: [[15, 35]], text };
    const qa = text.indexOf('أقل سنه'), qb = qa + 'أقل سنه تسع سنين'.length;
    let posts = 0, warmed = 0;
    await ctx.route('**/api/kitab**', r => {
        const u = r.request().url();
        if (u.includes('warm=1')) { warmed++; return r.fulfill({ json: { ok: true, state: warmed > 1 ? 'ready' : 'loading' } }); }
        if (u.includes('book=')) return r.fulfill({ json: { ok: true, book_id: 'kanz-raghibin', book: 'كنز', vol: 1, page: 112, text, matn_ranges: [[15, 35]], prev: [1, 111], next: [1, 113] } });
        posts++;
        if (posts === 1) return r.fulfill({ json: { ok: false, status: 'waking' } });
        return r.fulfill({ json: { ok: true, status: 'ok', mode: 'ai', q: 'What is the youngest age for haid?', lang: 'en', disclaimer: 'Check with a scholar.', passages: [p],
            answer: { found: true, answer: 'Nine lunar years, approximately.', points: [{ text: 'The minimum age is about nine lunar years.', sources: [1] }], quotes: [{ source: 1, arabic: text.slice(qa, qb), start: qa, end: qb, vol: 1, page: 112 }], views: [{ view: 'Nine years approximately', held_by: 'the book', preferred: true, sources: [1] }], used: [1] } } });
    });
    await page.evaluate(() => { __t.setUser({ uid: 'u', getIdToken: async () => 'tok' }); switchTab('kitab'); }); await page.clock.runFor(500);
    assert.ok(warmed >= 1, 'opening the tab wakes the library');
    await page.fill('#kb-q', 'What is the youngest age for haid?');
    await page.click('#kb-go');
    for (let i = 0; i < 10 && !/Opening the library/.test(await page.innerText('#kb-out')); i++) await page.clock.runFor(200);
    assert.match(await page.innerText('#kb-out'), /Opening the library/);
    for (let i = 0; i < 12 && !(await page.$('.kb-answer-text')); i++) await page.clock.runFor(1000);
    assert.equal(posts, 2, 'retried after waking');
    assert.match(await page.innerText('.kb-answer-text'), /Nine lunar years/);
    assert.equal(await page.$$eval('.kb-quote blockquote', b => b.length), 1);
    assert.equal(await page.innerText('.kb-cite >> nth=0'), 'Kanz al-Raghibin 1:112');
    assert.equal(await page.$$eval('.kb-ptext .kb-hl', x => x.length) > 0, true, 'quote marked in the passage');
    const wide = await page.evaluate(() => [...document.querySelectorAll('#tab-kitab *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1 && !e.closest('.kb-books')).map(e => e.className || e.tagName).slice(0, 5));
    assert.deepEqual(wide, [], 'nothing wider than the phone screen');
    await page.screenshot({ path: '/tmp/kitab-answer.png', fullPage: true });
    await page.click('.kb-quote .kb-open');
    for (let i = 0; i < 10 && !(await page.$('.kb-page-text')); i++) await page.clock.runFor(200);
    assert.ok(await page.isVisible('#kb-sheet'));
    assert.ok(await page.$('.kb-page-text .kb-hl'), 'quote marked on the page');
    await page.screenshot({ path: '/tmp/kitab-page.png' });
    await page.click('.kb-x'); await page.clock.runFor(200);
    assert.ok(!(await page.isVisible('#kb-sheet')));
    const hist = await page.evaluate(() => JSON.parse(localStorage.getItem('hisab_kitab_history')));
    assert.equal(hist[0], 'What is the youngest age for haid?');
    noErrors(errors); await ctx.close();
});

await check('Daily masala: tile, ruling, next-day question, saved answer, page viewer', async () => {
    const { ctx, page, errors } = await openApp({ at: new Date(2027, 0, 1, 9, 0), viewport: { width: 390, height: 844 } });
    let pageCalls = 0, askedFor = '';
    const today = await page.evaluate(async () => { const L = await import('./lib/masala.js'); return [L.masalaFor('2027-01-01'), L.masalaFor('2027-01-02')]; });
    await ctx.route('**/api/kitab**', r => {
        const u = r.request().url();
        if (!u.includes('book=')) return r.fulfill({ json: { ok: true, state: 'ready' } });
        askedFor = u; if (++pageCalls === 1) return r.fulfill({ json: { ok: false, status: 'waking' } });
        return r.fulfill({ json: { ok: true, book: 'x', text: 'قال: ' + today[0].ar + '. ثم قال غيره.', matn_ranges: [], prev: null, next: null } });
    });
    assert.equal(await page.innerText('#tile-masala b'), today[0].title);
    await page.locator('#tile-masala').scrollIntoViewIfNeeded(); await page.screenshot({ path: '/tmp/masala-tile.png' });
    await page.click('#tile-masala'); await page.clock.runFor(800);
    assert.equal(await page.innerText('#ms-t'), today[0].title);
    assert.equal(await page.$('.ms-quiz'), null, 'no question on the first day');
    await page.locator('#kb-masala').screenshot({ path: '/tmp/masala-day1.png' });
    // the printed page opens with the quote marked, waiting for a sleeping library
    await page.evaluate(() => __t.setUser({ uid: 'u', getIdToken: async () => 'tok' }));
    await page.click('.ms-today .kb-open');
    for (let i = 0; i < 10 && !(await page.$('.kb-opening')); i++) await page.clock.runFor(200);
    assert.match(await page.innerText('#kb-sheet'), /Opening the library/);
    for (let i = 0; i < 12 && !(await page.$('.kb-page-text .kb-hl')); i++) await page.clock.runFor(1000);
    assert.equal(await page.innerText('.kb-page-text .kb-hl'), today[0].ar);
    const [v, p] = today[0].at.split(':'); assert.ok(askedFor.includes(`book=${today[0].book}&vol=${v}&page=${p}`), askedFor);
    await page.click('.kb-x'); await page.evaluate(() => __t.setUser(null));
    // next day
    await page.clock.setSystemTime(new Date(2027, 0, 2, 9, 0)); await page.reload(); await page.clock.runFor(3000);
    await page.evaluate(() => switchTab('dashboard')); await page.clock.runFor(300);
    assert.match(await page.innerText('#tile-masala small'), /Question from yesterday is waiting/);
    await page.click('#tile-masala'); await page.clock.runFor(800);
    assert.equal(await page.innerText('#ms-t'), today[1].title);
    assert.equal(await page.innerText('#ms-q'), today[0].q);
    await page.locator('#kb-masala').screenshot({ path: '/tmp/masala-day2.png' });
    await page.click('.ms-opt[data-ms-pick="1"]'); await page.clock.runFor(300);
    assert.match(await page.innerText('.ms-verdict'), /Not quite/);
    assert.equal(await page.innerText('.ms-opt.right span'), today[0].o[0]);
    assert.ok((await page.innerText('.ms-quiz')).includes(today[0].say));
    await page.locator('#kb-masala').screenshot({ path: '/tmp/masala-answered.png' });
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('hisab_reader')).masala);
    assert.equal(saved['a:2027-01-01'].c, 1); assert.equal(saved['s:2027-01-02'], today[1].id);
    const wide = await page.evaluate(() => [...document.querySelectorAll('#kb-masala *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1).map(e => e.className));
    assert.deepEqual(wide, []);
    await page.setViewportSize({ width: 1280, height: 900 }); await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; document.querySelector('.ms-past').open = true; document.querySelector('.ms-old').open = true; });
    await page.clock.runFor(300); await page.locator('#kb-masala').screenshot({ path: '/tmp/masala-dark.png' });
    await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; switchTab('dashboard'); }); await page.clock.runFor(500); await page.screenshot({ path: '/tmp/masala-desktop.png' });
    noErrors(errors); await ctx.close();
});

await check('Kitab: signed out it asks you to sign in; home shows examples and the shelf', async () => {
    const { ctx, page, errors } = await openApp({ viewport: { width: 420, height: 900 } });
    await page.evaluate(() => switchTab('kitab')); await page.clock.runFor(300);
    assert.equal(await page.$$eval('.kb-ex', x => x.length), 5);
    assert.equal(await page.$$eval('.kb-spine', x => x.length), 2);
    await page.screenshot({ path: '/tmp/kitab-home.png', fullPage: true });
    await page.click('.kb-ex >> nth=1'); await page.clock.runFor(300);
    assert.match(await page.innerText('#kb-out'), /Sign in/);
    noErrors(errors); await ctx.close();
});

await check('Inheritance: tiles, exact shares and amounts, sources and the book page', async () => {
    const { ctx, page, errors } = await openApp({ viewport: { width: 390, height: 844 } });
    let calls = 0;
    await ctx.route('**/api/kitab**', r => ++calls === 1 ? r.fulfill({ json: { ok: false, status: 'waking' } }) : r.fulfill({ json: { ok: true, text: 'قبل. وإنما عالوا ليدخل النقص على الجميع كأرباب الديون. (ليدخل النقص على كل منهم بقدر فرضه) بعد.', prev: [3, 153], next: [3, 155] } }));
    await page.evaluate(() => switchTab('mirath')); await page.clock.runFor(300);
    assert.match(await page.innerText('#mr-out'), /The shares appear here/);
    for (const id of ['wife', 'father', 'mother', 'daughter', 'daughter']) await page.click(`[data-tile="${id}"] [data-add] >> nth=0`);
    assert.match(await page.innerText('.mr-result h3'), /Raised from 24 to 27/);
    await page.fill('[data-money="estate"]', '3,00,000'); await page.fill('[data-money="funeral"]', '10000'); await page.fill('[data-money="debts"]', '20000');
    const t = await page.innerText('#mr-out');
    assert.match(t, /For the heirs\s+₹2,70,000/); assert.match(t, /Wife[\s\S]*1\/9[\s\S]*₹30,000/); assert.match(t, /2 daughters[\s\S]*16\/27[\s\S]*₹80,000 each/);
    const wide = await page.evaluate(() => [...document.querySelectorAll('#tab-mirath *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1).map(e => e.className || e.tagName).slice(0, 5));
    assert.deepEqual(wide, [], 'nothing wider than the phone screen');
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/mirath-calc.png' });
    await page.click('.k-awl .mr-ref >> nth=0'); assert.match(await page.innerText('#mr-sheet'), /volume 3, page 154/); assert.ok(await page.$('#mr-sheet blockquote'));
    await page.click('#mr-page [data-open]'); await page.clock.runFor(300); assert.match(await page.innerText('#mr-sheet'), /Sign in on the Today tab/);
    await page.keyboard.press('Escape'); assert.equal(await page.isVisible('#mr-sheet'), false);
    await page.evaluate(() => __t.setUser({ uid: 'u', getIdToken: async () => 'tok' }));
    await page.click('.k-awl .mr-ref >> nth=0'); await page.click('#mr-page [data-open]');
    for (let i = 0; i < 12 && !(await page.$('.mr-pagetext mark')); i++) await page.clock.runFor(1000);
    assert.match(await page.innerText('.mr-pagetext mark'), /ليدخل النقص على كل منهم/); await page.click('.mr-sheet-head button');
    await page.click('[data-less="daughter"]'); assert.doesNotMatch(await page.innerText('.mr-result h3'), /Raised/);
    await page.click('[data-sex="f"]'); assert.equal(await page.$('[data-tile="wife"]'), null); assert.doesNotMatch(await page.innerText('.mr-table'), /Wife/);
    await page.reload(); await page.clock.runFor(2000); await page.evaluate(() => switchTab('mirath')); await page.clock.runFor(300);
    assert.match(await page.innerText('.mr-table'), /Daughter/, 'the case is kept');
    await page.click('[data-clear]'); assert.match(await page.innerText('#mr-out'), /The shares appear here/);
    noErrors(errors); await ctx.close();
});

await check('Inheritance practice: marks each share, gives hints, then explains', async () => {
    const { ctx, page, errors } = await openApp({ viewport: { width: 390, height: 844 } });
    await page.evaluate(() => switchTab('mirath')); await page.clock.runFor(300);
    await page.click('[data-view="practice"]'); await page.click('[data-level="book"]');
    assert.match(await page.innerText('.mr-case'), /A man died and left: one wife, 2 daughters, father, mother\./);
    const put = async a => { for (const k in a) await page.fill(`[data-ans="${k}"]`, a[k]); };
    await put({ wife: '1/8', daughter: '8/27', father: '4/27', mother: '' }); await page.click('[data-turn="fits"]'); await page.click('.mr-q [type="submit"]');
    const t = await page.innerText('.mr-q'); assert.match(t, /before the case is raised/); assert.match(t, /one person’s share/); assert.match(t, /1 of 4 shares right/); assert.ok(!(await page.$('.mr-steps')), 'no answer given away');
    await put({ wife: '3/27', daughter: '16/27', mother: '4/27' }); await page.click('[data-turn="awl"]'); await page.press('[data-ans="mother"]', 'Enter');
    assert.match(await page.innerText('.mr-verdict'), /All correct/); assert.ok(await page.$('.mr-steps')); assert.match(await page.innerText('.mr-score'), /1 solved\s*0 first try/);
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/mirath-practice.png', fullPage: true });
    await page.click('[data-next]'); await page.click('[data-show]'); assert.match(await page.innerText('.mr-steps'), /Akdariyya/);
    for (const l of ['1', '2', '3']) { await page.click(`[data-level="${l}"]`); assert.ok((await page.$$('.mr-ans')).length >= 2); }
    noErrors(errors); await ctx.close();
});

await check('Ibarah: read bare, peek at a word, reveal, tap a word, grade, reread later, open the book page', async () => {
    const { ctx, page, errors } = await openApp({ viewport: { width: 390, height: 844 } });
    let calls = 0;
    await ctx.route('**/api/kitab**', r => { calls++; return r.fulfill({ json: calls === 1 ? { ok: false, status: 'waking' } : { ok: true, text: 'باب الصلاة هي شرعا: أقوال وأفعال مخصوصة مفتتحة بالتكبير مختتمة بالتسليم وسميت بذلك لاشتمالها على الصلاة لغة وهي الدعاء. والمفروضات' } }); });
    await page.evaluate(() => switchTab('ibarah')); await page.clock.runFor(300);
    const MARKS = /[\u064B-\u0652]/, text = () => page.innerText('.ib-text');
    assert.ok(!MARKS.test(await text()), 'no harakat before the reveal');
    assert.ok(!(await page.$('.ib-meaning')), 'the meaning is hidden');
    await page.click('.ib-w >> nth=2');
    assert.equal(((await text()).match(/[\u064B-\u0652]+/g) || []).length > 0, true, 'a tapped word shows its harakat');
    assert.equal(await page.$$eval('.ib-w.peek', x => x.length), 1);
    if (process.env.SHOTS) await page.screenshot({ path: '/tmp/ib-1.png' });
    await page.click('[data-reveal]');
    assert.ok(MARKS.test(await text())); assert.ok(await page.isVisible('.ib-meaning'));
    await page.click('.ib-w >> nth=6');
    assert.match(await page.innerText('.ib-word'), /with takbir/);
    assert.equal(await page.$$eval('.ib-missed .ib-chip', x => x.length), 1, 'the peeked word is on the misread list');
    await page.click('[data-miss]');
    assert.equal(await page.$$eval('.ib-missed .ib-chip', x => x.length), 2);
    const wide = await page.evaluate(() => [...document.querySelectorAll('#tab-ibarah *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1); }).map(e => e.className || e.tagName).slice(0, 5));
    assert.deepEqual(wide, [], 'nothing wider than the phone screen');
    if (process.env.SHOTS) await page.screenshot({ path: '/tmp/ib-2.png', fullPage: true });
    await page.click('[data-grade="good"]');
    assert.match(await page.innerText('.ib-grade'), /2026-12-08/);
    assert.match(await page.innerText('.ib-counts'), /1 of 24 read/);
    await page.click('[data-page]');
    assert.match(await page.innerText('#ib-sheet'), /Sign in/); await page.click('[data-close]');
    await page.evaluate(() => __t.setUser({ uid: 'u', getIdToken: async () => 'tok' }));
    await page.click('[data-page]');
    for (let i = 0; i < 12 && !(await page.$('.ib-page mark')); i++) await page.clock.runFor(1000);
    assert.match(await page.innerText('.ib-page mark'), /^هي شرعا[^]*الدعاء$/, 'the passage is marked on the page');
    await page.keyboard.press('Escape'); assert.ok(!(await page.isVisible('#ib-sheet')));
    const first = await page.innerText('.ib-ref');
    await page.click('[data-next]'); assert.notEqual(await page.innerText('.ib-ref'), first);
    await page.click('[data-level="3"]'); assert.match(await page.innerText('.ib-tag'), /Hard/);
    await page.click('[data-open="k-jamaah"]'); await page.click('[data-reveal]');
    assert.match(await page.innerText('.ib-ref'), /Kanz al-Raghibin 1:253/);
    assert.ok(await page.$$eval('.ib-w.matn', x => x.length) > 3, 'matn words are marked');
    if (process.env.SHOTS) { await page.setViewportSize({ width: 1280, height: 900 }); await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark')); await page.click('.ib-w >> nth=5'); await page.waitForTimeout(700); await page.screenshot({ path: '/tmp/ib-3.png' }); }
    noErrors(errors); await ctx.close();
});

await check('Today tiles: a tap finishes a task once, a part-done one opens, and the prayer button works', async () => {
    const at = new Date(2026, 11, 7, 16, 0);
    const { ctx, page, errors } = await openApp({ at, viewport: { width: 390, height: 844 }, more: { hisab_prayer_times: { date: '2026-12-07', timings: { Fajr: '05:20', Sunrise: '06:35', Dhuhr: '12:14', Asr: '15:36', Maghrib: '18:01', Isha: '19:14' } } } });
    const tile = n => page.locator('#dash-today-list .tl', { hasText: n }), left = async () => parseInt(await page.innerText('#dash-greeting'));
    const logs = () => page.evaluate(() => __t.history().filter(h => h.taskId === 't4').length);
    const before = await left();
    await tile('Exercise').locator('.tl-body').click(); await page.clock.runFor(500);
    assert.ok(await tile('Exercise').evaluate(e => e.classList.contains('done')), 'the tile is not glazed');
    assert.equal(await left(), before - 1); assert.equal(await logs(), 1);
    await tile('Exercise').locator('.tl-body').click(); await page.clock.runFor(500);
    assert.equal(await logs(), 1, 'tapping a finished tile logged it again');
    assert.ok(await page.isVisible('#tab-tasks'), 'a finished tile should open its details');
    await page.evaluate(() => switchTab('dashboard')); await page.clock.runFor(300);
    await tile('Read book').locator('.tl-body').click(); await page.clock.runFor(500);
    assert.ok(await page.isVisible('#tab-tasks'), 'a task with an amount should open to log how much');
    await page.evaluate(() => switchTab('dashboard')); await page.clock.runFor(300);
    const log = () => page.evaluate(() => JSON.parse(localStorage.getItem('hisab_extra')).prayerLog['2026-12-07']?.Asr);
    await page.click('.wp-btn:has-text("I prayed Asr")'); await page.clock.runFor(500);
    assert.equal(await log(), 'on'); assert.equal(await page.locator('.wp-stars i.on').count(), 1);
    await page.click('.wp-btn:has-text("Asr prayed")'); await page.clock.runFor(500);
    assert.ok(!(await log()), 'a second tap should take it back');
    noErrors(errors); await ctx.close();
});

// ---------- Money ----------
const NOW = new Date(2026, 11, 22, 14, 0);
const at = (m, d) => new Date(2026, m - 1, d, 12).getTime();
function moneySeed() {
    const prices = {}; for (let t = Date.UTC(2025, 11, 20); t < NOW.getTime(); t += DAY) prices[new Date(t).toISOString().slice(0, 10)] = { s: 124.45, g: 10700, u: 84 };
    return { hisab_prayer_times: { date: '2026-12-22', timings: { Fajr: '05:28', Dhuhr: '12:21', Asr: '15:42', Maghrib: '18:06', Isha: '19:20' } }, hisab_price_fetch: String(NOW.getTime()), hisab_budget: { limit: 35000, bills: [], people: [], incomeRecurring: [],
        income: [{ id: 'i1', desc: 'December salary', source: 'salary', amount: 52000, date: at(12, 1), accountId: 'bank' }, { id: 'i2', desc: 'Freelance work', source: 'freelance', amount: 8000, date: at(12, 19), accountId: 'bank' }],
        expenses: [{ id: 'e1', desc: 'Rent', category: 'bills', amount: 9000, date: at(12, 1), accountId: 'bank' }, { id: 'e2', desc: 'Groceries', category: 'food', amount: 14400, date: at(12, 22), accountId: 'bank' }],
        debts: [{ id: 'd1', type: 'lent', desc: 'Faris', amount: 18000, date: at(11, 3), payments: [], repaid: 0, accountId: 'bank', dueDate: '2026-12-25' }],
        zakat: { version: 2, startKey: '2026-02-01', mode: 'single', accounts: [{ id: 'bank', name: 'Bank', type: 'bank' }], defaultAccount: 'bank', openings: [{ id: 'o', accountId: 'bank', amount: 130000, heldSince: '2026-01-29' }], adjust: [], payments: [], assets: [{ id: 'g', cat: 'gold', name: 'Gold coins', mode: 'grams', grams: 4, karat: 24, heldSince: '2026-01-29' }], prices, overrides: {}, premiumPct: 10, nisabGrams: 595 } } };
}
const shot = async (page, name) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }); };
const fits = async page => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'page is wider than the screen');
async function openMoney(o) { const a = await openApp(o); await a.page.evaluate(() => switchTab('budget')); await a.page.clock.runFor(300); return a; }
const PHONE = { width: 390, height: 844 };

await check('Money: buying from a salary lowers the bank, is not spending, keeps the salary\'s year; then selling', async () => {
    const { ctx, page, errors } = await openMoney({ at: NOW, viewport: PHONE, more: moneySeed() });
    await shot(page, 'overview-before');
    const before = await page.evaluate(() => __t.balances().bank);
    await page.evaluate(() => openAdd('out')); await page.click('#expense-modal .my-types button:has-text("Invested")');
    await page.fill('#ivf-name', 'Sample Tech'); await page.fill('#ivf-symbol', 'SAMPLE'); await page.fill('#ivf-qty', '6'); await page.fill('#ivf-price', '1560');
    await page.selectOption('#ivf-src', 'i:i1'); await page.clock.runFor(500);
    assert.match(await page.innerText('#ivf-total'), /9,360/); assert.match(await page.innerText('#ivf-zakat'), /about ₹234 a year/); assert.match(await page.innerText('#ivf-foot'), /goes down ₹9,360/);
    await shot(page, 'add'); await page.click('text=Save investment'); await page.clock.runFor(400);
    assert.equal(await page.evaluate(() => __t.balances().bank), before - 9360);
    const lot = await page.evaluate(() => __t.zakat().tranches.find(t => t.hid)); assert.equal(lot.amount, 9360);
    for (const v of ['overview', 'expenses', 'invest', 'people', 'zakat']) { await page.evaluate(v => setBudgetView(v), v); await page.clock.runFor(300); await fits(page); await shot(page, v); }
    assert.match(await page.innerText('#mo-hero'), /₹11,600/); // 35,000 limit − 23,400 spent: the shares aren't in it
    await page.evaluate(() => openInvForm({ hid: __t.budget().holdings[0].id, type: 'sell' }));
    await page.fill('#ivf-qty', '7'); await page.fill('#ivf-price', '2000'); await page.click('text=Save sale'); assert.equal(await page.evaluate(() => __t.budget().invTx.length), 1, 'sold more than held');
    await page.fill('#ivf-qty', '2'); await page.click('text=Save sale'); await page.clock.runFor(300);
    assert.equal(await page.evaluate(() => __t.balances().bank), before - 9360 + 4000);
    noErrors(errors); await ctx.close();
});

await check('Money: a SIP fills in dated instalments you can change', async () => {
    const { ctx, page, errors } = await openMoney({ at: NOW, viewport: PHONE, more: moneySeed() });
    await page.evaluate(() => openInvForm()); await page.click('#ivf-markets [data-v="MF"]'); await page.fill('#ivf-name', 'Sample Fund'); await page.click('text=SIP, bought regularly');
    await page.fill('#ivs-start', '2025-12-05'); await page.fill('#ivs-amount', '1000'); await page.fill('#ivs-total', '96.5'); await page.press('#ivs-total', 'Tab'); await page.clock.runFor(500);
    assert.equal(await page.locator('.my-sip').count(), 13);
    await page.locator('.my-sip button').nth(3).click(); await page.locator('.my-sip input[type=date]').nth(0).fill('2025-12-08'); await page.clock.runFor(400);
    await shot(page, 'sip');
    await page.selectOption('#ivf-src', 'out'); await page.click('text=Save investment'); await page.clock.runFor(400);
    const b = await page.evaluate(() => ({ tx: __t.budget().invTx.map(t => [t.hijri, t.qty, t.amount, t.accountId]), sip: __t.budget().sips[0], bank: __t.balances().bank }));
    assert.equal(b.tx.length, 12); assert.ok(Math.abs(b.tx.reduce((s, t) => s + t[1], 0) - 96.5) < 1e-6); assert.ok(b.tx.every(t => t[2] === 1000 && t[3] === ''));
    assert.equal(b.sip.lastKey, '2026-12-05'); assert.equal(b.bank, 130000 + 60000 - 23400 - 18000);
    noErrors(errors); await ctx.close();
});

await check('Money: uploading a file adds dated trades, asks for missing dates, and skips repeats', async () => {
    const { ctx, page, errors } = await openMoney({ at: NOW, viewport: PHONE, more: moneySeed() });
    const up = async (name, text) => { await page.evaluate(() => openInvUpload()); await page.setInputFiles('#ivu-file', { name, mimeType: 'text/csv', buffer: Buffer.from(text) }); await page.waitForSelector('.my-big, #inv-body .modal-actions'); };
    const csv = 'Date,Company,Scrip Code,Side,Quantity,Price\n03-03-2026,Sample Tech,SAMPLE,Buy,14,1500\n17-06-2026,Sample Tech,SAMPLE,Sell,4,1600\n';
    await page.evaluate(() => openInvUpload()); await shot(page, 'upload');
    await up('trades.csv', csv); assert.match(await page.innerText('#inv-body'), /2 entries found/); await page.click('text=Add all 2'); await page.clock.runFor(300);
    await up('trades.csv', csv); assert.match(await page.innerText('#inv-body'), /already in Hisab/);
    await up('holdings.csv', 'Stock name,ISIN,Quantity,Average buy price,Closing price\nSample Motors,INE000000001,10,800,900\nSample Foods,INE000000002,12,100,110\n');
    assert.match(await page.innerText('#inv-body'), /0 have a date. 2 need one/);
    await page.locator('.my-item').nth(0).locator('input[type=date]').fill('2026-08-05'); await page.clock.runFor(200);
    await page.locator('.my-item').nth(1).locator('text=It was a SIP').click(); await page.locator('#ivu1-start').fill('2026-07-10'); await page.press('#ivu1-start', 'Tab'); await page.clock.runFor(200);
    assert.equal(await page.locator('#ivu1-rows .my-sip').count(), 6); await shot(page, 'review');
    await page.click('text=Add all 2'); await page.clock.runFor(300);
    const b = await page.evaluate(() => __t.budget()); assert.equal(b.holdings.length, 3); assert.equal(b.invTx.length, 2 + 1 + 6);
    await page.evaluate(id => openHalal(id), b.holdings[0].id); await page.click('text=Type the figures');
    for (const [k, v] of Object.entries({ revenue: 1000, haramIncome: 14, debt: 120, deposits: 90, marketValue: 1000 })) await page.fill('#hc-' + k, String(v));
    await page.click('#hc-fig button'); assert.match(await page.innerText('.my-verdict'), /Needs checking/, 'business not confirmed'); await page.click('text=Type the figures');
    for (const [k, v] of Object.entries({ revenue: 1000, haramIncome: 14, debt: 120, deposits: 90, marketValue: 1000 })) await page.fill('#hc-' + k, String(v));
    await page.selectOption('#hc-business', 'pass'); await page.click('#hc-fig button'); assert.match(await page.innerText('.my-verdict'), /Passes/); await shot(page, 'halal');
    await page.evaluate(() => { closeModal('inv-modal'); setBudgetView('invest'); }); await page.click('.my-hold-top'); await page.clock.runFor(200); await fits(page); await shot(page, 'invest-many');
    noErrors(errors); await ctx.close();
});

await check('Money and Today at computer size, and dark', async () => {
    const m = moneySeed(); m.hisab_budget.holdings = [{ id: 'h', market: 'IN', symbol: 'SAMPLE', name: 'Sample Tech', cur: 'INR', intent: 'long', count: 'full' }]; m.hisab_budget.invTx = [{ id: 't', hid: 'h', type: 'buy', qty: 20, price: 1500, amount: 30000, date: at(12, 5), accountId: 'bank', fromIncomeId: 'i1' }]; m.hisab_budget.zakat.hpx = { 'h|2026-12-21': 1582 };
    for (const [viewport, dark] of [[{ width: 1280, height: 900 }, false], [PHONE, true], [PHONE, false]]) {
        const { ctx, page, errors } = await openMoney({ at: NOW, viewport, more: { ...m, hisab_theme_mode: dark ? 'dark' : 'light' } }); const n = `${viewport.width}${dark ? 'd' : ''}`;
        for (const v of ['overview', 'zakat', 'invest']) { await page.evaluate(v => setBudgetView(v), v); await page.clock.runFor(300); await fits(page); await shot(page, `${v}-${n}`); }
        await page.evaluate(() => switchTab('dashboard')); await page.clock.runFor(600); await fits(page); await shot(page, `today-${n}`);
        noErrors(errors); await ctx.close();
    }
});

await check('Money: income is the same number on every screen, and the month adds up to the balance', async () => {
    const m = moneySeed(), b = m.hisab_budget;
    b.income = [['i0', 'October salary', 13000, at(10, 1)], ['i9', 'November salary', 13400, at(11, 1)], ['i1', 'December salary', 6000, at(12, 1)]].map(([id, desc, amount, date]) => ({ id, desc, amount, date, source: 'salary', accountId: 'bank' }));
    b.debts.push({ id: 'd2', type: 'borrowed', desc: 'Nabil', amount: 4000, repaid: 1000, date: at(12, 6), accountId: 'bank', payments: [{ date: at(12, 10), amount: 1000 }] });
    const { ctx, page, errors } = await openMoney({ at: NOW, viewport: PHONE, more: m });
    await page.clock.runFor(1500); await shot(page, 'e-overview');
    const flow = await page.innerText('#mo-flow');
    assert.match(flow, /Income\s+\+₹6,000/); assert.match(flow, /started December with\s+₹1,38,400/); assert.match(flow, /You have now[\s\S]*₹1,24,000/); // 1,38,400 + 6,000 + 4,000 − 1,000 − 23,400
    assert.equal(await page.evaluate(() => __t.balances().bank), 124000);
    await page.click('#mo-flow button:has-text("Income")'); await page.clock.runFor(1500); await shot(page, 'e-activity');
    assert.match(await page.innerText('#tx-filter-pills .active'), /Income\s*₹6,000/); assert.equal(await page.locator('#expense-list-container .my-row').count(), 1);
    await page.evaluate(() => openMonthlyReport(0)); assert.match(await page.innerText('#mr-body'), /₹6,000/); await page.evaluate(() => closeModal('monthly-report-modal'));
    await page.evaluate(() => { setBudgetView('zakat'); document.querySelectorAll('#zakat-main details').forEach(d => { d.open = true; }); });
    const chk = await page.innerText('.card:has(.zk-chk-sum)'); assert.match(chk, /Every month since/); assert.match(chk, /₹32,400/); assert.match(chk, /Loan repayments 1/);
    await fits(page); noErrors(errors); await ctx.close();
});

await check('Money: adding an expense goes category, amount, description', async () => {
    const { ctx, page, errors } = await openMoney({ at: NOW, viewport: PHONE, more: moneySeed() });
    await page.click('.my-quick button:has-text("Spent")'); await page.clock.runFor(1500); await shot(page, 'e-expense');
    const order = await page.evaluate(() => ['expense-cats', 'expense-amount', 'expense-desc', 'expense-date', 'expense-account'].map(id => document.getElementById(id).getBoundingClientRect().top));
    assert.deepEqual(order, [...order].sort((a, b) => a - b));
    await page.click('text=Save expense'); assert.equal(await page.evaluate(() => __t.budget().expenses.length), 2, 'needs a category');
    await page.click('#expense-cats button:has-text("Food")'); assert.equal(await page.evaluate(() => document.activeElement.id), 'expense-amount');
    await page.keyboard.type('250'); await page.keyboard.press('Enter'); assert.equal(await page.evaluate(() => document.activeElement.id), 'expense-desc');
    await page.click('#expense-recent button:has-text("Groceries")'); await page.click('#expense-days button:has-text("Yesterday")'); await page.clock.runFor(1500); await shot(page, 'e-expense2');
    await page.click('text=Save, add another'); await page.clock.runFor(400);
    await page.click('#expense-cats button:has-text("Transport")'); await page.keyboard.type('40'); await page.click('text=Save expense'); await page.clock.runFor(300);
    assert.deepEqual(await page.evaluate(() => __t.budget().expenses.slice(2).map(e => [e.category, e.amount, e.desc, __t.toDateKey(e.date)])), [['food', 250, 'Groceries', '2026-12-21'], ['transport', 40, 'Transport', '2026-12-22']]);
    await page.click('.my-quick button:has-text("Income")'); await page.click('#income-srcs button:has-text("Freelance")'); await page.keyboard.type('900'); await page.clock.runFor(1500); await shot(page, 'e-income');
    await page.click('text=Save income'); await page.clock.runFor(300);
    assert.deepEqual(await page.evaluate(() => { const i = __t.budget().income.at(-1); return [i.source, i.amount, i.desc]; }), ['freelance', 900, 'Freelance / side work']);
    await page.click('.my-quick button:has-text("Lent")'); await page.fill('#debt-desc', 'Nabil'); await page.fill('#debt-amount', '500'); await page.clock.runFor(1500); await shot(page, 'e-debt');
    await page.click('#debt-more summary'); await page.fill('#debt-due', '2026-12-26'); await page.click('#debt-modal .modal-actions button:has-text("Save")'); await page.clock.runFor(300);
    const id = await page.evaluate(() => __t.budget().debts.at(-1).id); await page.evaluate(id => openDebtModal(null, null, id), id); assert.equal(await page.isVisible('#debt-due'), true);
    noErrors(errors); await ctx.close();
});

await check('Money: repeating income explains its share of the total and is never added twice', async () => {
    const m = moneySeed(), b = m.hisab_budget, inc = (id, desc, source, amount, d) => ({ id, desc, source, amount, date: at(12, d), accountId: 'bank' });
    b.income = [inc('a', 'Rent share', 'rent', 3000, 1), inc('b', 'Side job', 'freelance', 1077.4, 21), inc('c', 'Salary', 'salary', 4500, 21), inc('d', 'Bonus', 'salary', 13000, 21)];
    b.incomeRecurring = [{ id: 'r1', name: 'Rent share', source: 'rent', amount: 3000, day: 1, received: { '2026-12': 'a' } }, { id: 'r2', name: 'Salary', source: 'salary', amount: 4600, day: 21, received: {} }];
    const { ctx, page, errors } = await openMoney({ at: NOW, viewport: PHONE, more: m });
    await page.evaluate(() => setBudgetView('expenses')); await page.clock.runFor(1500);
    assert.match(await page.innerText('#tx-filter-pills'), /₹21,577/); assert.match(await page.innerText('#recurring-income-sum'), /₹3,000 of the ₹21,577 income in December/); assert.match(await page.innerText('#expense-list-container'), /₹1,077\.40/);
    await page.click('#recurring-income-list button:has-text("Mark received")'); await page.clock.runFor(1500); await shot(page, 'e-same');
    assert.match(await page.innerText('#income-same'), /Salary, ₹4,500[\s\S]*Bonus, ₹13,000/);
    await page.click('#income-same button >> nth=0'); await page.clock.runFor(1500); await shot(page, 'e-repeat');
    assert.equal(await page.evaluate(() => __t.budget().income.length), 4); assert.match(await page.innerText('#recurring-income-sum'), /₹7,500 of the ₹21,577/);
    await page.evaluate(() => openIncomeModal({ editId: 'c' })); await page.fill('#inc-g', '2026-11-30'); await page.press('#inc-g', 'Tab'); await page.click('text=Save income'); await page.clock.runFor(300);
    assert.deepEqual(await page.evaluate(() => __t.budget().incomeRecurring[1].received), { '2026-11': 'c' });
    noErrors(errors); await ctx.close();
});

await check('Money: every Activity filter shows only its own things, with its own Add button', async () => {
    const m = moneySeed(); m.hisab_budget.incomeRecurring = [{ id: 'r', name: 'Salary', source: 'salary', amount: 52000, day: 1, received: { '2026-12': 'i1' } }];
    const { ctx, page, errors } = await openMoney({ at: NOW, viewport: PHONE, more: m });
    await page.evaluate(() => setBudgetView('expenses'));
    const want = { all: [null, 1, 1, null], in: ['Add income', 1, 0, 'income-modal'], out: ['Add expense', 0, 1, 'expense-modal'], inv: ['Add investment', 0, 0, 'inv-modal'], people: ['Add loan', 0, 0, 'debt-modal'], zakat: ['Add zakat paid', 0, 0, 'zakat-pay-modal'] };
    for (const [k, [add, repeats, bills, modal]] of Object.entries(want)) {
        await page.click(`#tx-filter-pills [data-tf="${k}"]`); await page.clock.runFor(300);
        assert.equal(await page.isVisible('#tx-add'), !!add, k); if (add) assert.equal((await page.innerText('#tx-add')).trim(), add);
        assert.equal(await page.isVisible('#recurring-income-list'), !!repeats, k + ' repeating income'); assert.equal(await page.isVisible('#bills-card'), !!bills, k + ' bills');
        if (k === 'inv') { assert.match(await page.innerText('#expense-list-container'), /No investments bought or sold in December/); await page.clock.runFor(1500); await shot(page, 'e-inv'); }
        if (modal) { await page.click('#tx-add'); assert.equal(await page.isVisible('#' + modal), true, modal); await page.evaluate(id => closeModal(id), modal); }
    }
    noErrors(errors); await ctx.close();
});

await check('Urdu: the topic of the day, its exercises, and the next one tomorrow', async () => {
    const PHONE = { width: 390, height: 844 }, { ctx, page, errors } = await openApp({ viewport: PHONE });
    const shot = n => process.env.SHOTS ? page.screenshot({ path: `${process.env.SHOTS}/urdu-${n}.png`, fullPage: true }) : null;
    const wide = () => page.evaluate(() => [...document.querySelectorAll('#tab-urdu *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1) && !e.closest('.sr-only, .filter-pills'); }).map(e => e.className || e.tagName).slice(0, 5));
    await page.evaluate(() => switchTab('urdu')); await page.clock.runFor(1500);
    assert.match(await page.innerText('#ur-topic'), /Today’s topic[\s\S]*1 of 30[\s\S]*Letters Arabic does not have/); await shot('topic');
    await page.click('[data-start]'); assert.match(await page.innerText('#ur-ex'), /Exercise 1 of 6/);
    const { TOPICS, wordsOf } = await import('../../lib/urdu.js'), ex = TOPICS[0].exercises;
    const choose = async e => page.click(`#ur-ex [data-opt="${e.right}"]`), next = async () => page.click('#ur-ex [data-next]');
    await page.click(`#ur-ex [data-opt="${ex[0].wrong[0]}"]`); assert.match(await page.innerText('#ur-ex'), /Not this one/); await shot('wrong'); await next();
    await choose(ex[1]); await next(); await choose(ex[2]); await next();
    for (const e of [ex[3], ex[4]]) { if (e === ex[4]) await shot('order'); const used = {}; for (const w of wordsOf(e.ur)) await page.click(`#ur-ex [data-place="${wordsOf(e.ur).indexOf(w)}"]`); assert.match(await page.innerText('#ur-ex'), /Correct/); await next(); }
    await page.fill('#ur-write', 'ye garam chai hai'); await page.press('#ur-write', 'Enter'); assert.match(await page.innerText('#ur-ex'), /Correct/); await next();
    assert.match(await page.innerText('#ur-ex'), /Exercise 7 of 7/); await choose(ex[0]); await next();
    assert.match(await page.innerText('#ur-topic'), /Done today[\s\S]*5 of 6 right the first time\. The next topic opens tomorrow/); assert.deepEqual(await wide(), []);
    await page.click('[data-view="mistakes"]'); await page.fill('#ur-fixin', ex[0].gap.replace('___', ex[0].right)); await page.press('#ur-fixin', 'Enter'); assert.match(await page.innerText('#ur-mistakes'), /Correct/); await shot('mistakes');
    await page.click('[data-graded="1"]'); assert.match(await page.innerText('#ur-mistakes'), /Nothing to practise today/);
    await page.clock.setSystemTime(new Date(2026, 11, 8, 10, 0)); await page.evaluate(() => { switchTab('deen'); }); await page.clock.runFor(300); await page.evaluate(() => switchTab('urdu')); await page.clock.runFor(300); await page.click('[data-view="topic"]');
    assert.match(await page.innerText('#ur-topic'), /Today’s topic[\s\S]*2 of 30/);
    noErrors(errors); await ctx.close();
});

await check('Urdu: the conversation corrects a mistake and keeps it for practice', async () => {
    const { ctx, page, errors } = await openApp({ viewport: { width: 390, height: 844 } });
    const shot = n => process.env.SHOTS ? page.screenshot({ path: `${process.env.SHOTS}/urdu-${n}.png` }) : null, sent = [];
    const reply = { ur: 'بہت خوب! کون سی کتاب پڑھی؟', roman: 'bahut khoob! kaun si kitaab parhi', hi: 'बहुत ख़ूब! कौन सी किताब पढ़ी?', en: 'Very good! Which book did you read?' }, hint = { ur: 'میں نے فقہ کی کتاب پڑھی۔', roman: 'main ne fiqh ki kitaab parhi', hi: 'मैं ने फ़िक़्ह की किताब पढ़ी।', en: 'I read a book of fiqh.' };
    await ctx.route('**/api/urdu', async r => {
        const b = r.request().postDataJSON(); sent.push(b);
        if (sent.length === 2) return r.fulfill({ status: 502, json: { ok: false, error: 'The free AI didn’t answer. Try again in a minute.' } });
        return r.fulfill({ json: sent.length === 1 ? { ok: true, fine: false, corrected: 'آج میں نے کتاب پڑھی', en: 'Today I read a book', mistakes: [{ wrong: '', right: 'نے', why: 'A past verb with an object needs نے after the doer.' }, { wrong: 'پڑھا', right: 'پڑھی', why: 'The verb matches کتاب, which is feminine.' }], reply, hint } : { ok: true, fine: true, corrected: b.text, en: '', mistakes: [], reply, hint, strong: b.strong } });
    });
    await page.evaluate(() => switchTab('urdu')); await page.clock.runFor(1000); await page.click('[data-view="talk"]'); await page.click('[data-who="m"]');
    await page.click('[data-scene="dars"]'); await page.clock.runFor(300); await shot('setup'); await page.click('[data-begin]');
    await page.fill('#ur-text', 'آج میں کتاب پڑھا'); await page.click('.ur-send .ur-main'); await page.clock.runFor(300);
    assert.match(await page.innerText('#ur-log'), /Sign in to Hisab first/); assert.equal(sent.length, 0);
    await page.evaluate(() => __t.setUser({ uid: 'u', getIdToken: async () => 'tok' })); await page.click('[data-retry]'); await page.waitForSelector('.ur-fix.no mark'); await page.clock.runFor(500);
    assert.deepEqual([sent[0].scene, sent[0].who, sent[0].level, sent[0].history.length], ['dars', 'm', 'beginner', 1]);
    assert.deepEqual(await page.$$eval('.ur-fix mark', a => a.map(x => x.textContent)), ['نے', 'پڑھی']); assert.match(await page.innerText('#ur-log'), /missing[\s\S]*needs/);
    await page.click('[data-hint]'); assert.match(await page.innerText('.ur-hint'), /fiqh/); await page.evaluate(() => document.querySelector('.ur-fix').scrollIntoView({ block: 'center' })); await page.clock.runFor(1000); await shot('talk');
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#tab-urdu *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1) && !e.closest('.sr-only, .filter-pills'); }).map(e => e.className || e.tagName).slice(0, 5)), []);
    await page.fill('#ur-text', 'jee haan'); await page.press('#ur-text', 'Enter'); await page.waitForSelector('[data-retry]'); await page.click('[data-retry]'); await page.waitForSelector('.ur-fix.ok');
    assert.match(await page.innerText('[data-view="mistakes"]'), /1/);
    // Voice: a phone with only a Hindi voice reads the same words from Devanagari; speech typing fills the box.
    await page.evaluate(() => { speechSynthesis.getVoices = () => [{ lang: 'hi-IN' }]; speechSynthesis.speak = u => { window.__said = u.text; }; window.SpeechSynthesisUtterance = function (t) { this.text = t; }; speechSynthesis.dispatchEvent(new Event('voiceschanged')); });
    await page.click('.ur-msg.them:last-child .ur-say'); assert.equal(await page.evaluate(() => __said), reply.hi);
    if (await page.$('#ur-mic')) { await page.evaluate(() => { (window.SpeechRecognition || webkitSpeechRecognition).prototype.start = function () { window.__lang = this.lang; setTimeout(() => { this.onresult({ results: [[{ transcript: 'جی ہاں' }]] }); this.onend(); }, 50); }; }); await page.click('#ur-mic'); await page.clock.runFor(200); assert.equal(await page.inputValue('#ur-text'), 'جی ہاں'); assert.equal(await page.evaluate(() => __lang), 'ur-IN'); assert.match(await page.innerText('#ur-note'), /Check the words/); await page.fill('#ur-text', ''); }
    await page.click('[data-again="1"]'); await page.waitForFunction(() => !document.querySelector('.ur-fix.no')); assert.equal(sent[sent.length - 1].strong, true); // the second look says it was right
    assert.equal((await page.innerText('[data-view="mistakes"]')).trim(), 'My mistakes');
    if (process.env.SHOTS) { await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await page.setViewportSize({ width: 1280, height: 900 }); await page.clock.runFor(1000); await shot('wide-dark'); await page.click('[data-view="topic"]'); await page.clock.runFor(500); await shot('wide-dark-topic'); }
    noErrors(errors); await ctx.close();
});

await browser.close();
console.log(`e2e: ${passed} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
