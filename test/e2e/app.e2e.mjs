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
            const body = readFileSync(f, 'utf8') + '\n;Object.assign(window,{__t:{getTasks:()=>tasks,history:()=>activityHistory,deen:()=>deenData,toDateKey}});\n';
            return r.fulfill({ body, headers: { 'content-type': 'text/javascript' } });
        }
        return r.fulfill({ path: f, headers: { 'content-type': TYPES[p.split('.').pop()] || 'application/octet-stream' } });
    }
    for (const [name, body] of Object.entries(STUB)) if (u.includes(name)) return r.fulfill({ body, headers: { 'content-type': 'text/javascript' } });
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
    try { await fn(); passed++; console.log('  ✓ ' + name); }
    catch (e) { failures++; console.log('  ✗ ' + name + '\n      ' + String(e && e.message || e).split('\n').slice(0, 6).join('\n      ')); }
}
async function openApp({ at = new Date(2026, 11, 7, 10, 0), hash = '#dashboard', viewport = { width: 1280, height: 900 } } = {}) {
    const ctx = await browser.newContext({ serviceWorkers: 'block', viewport });
    await ctx.route('**/*', route);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push('page error: ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !IGNORE.test(m.text())) errors.push('console: ' + m.text()); });
    page.on('dialog', d => d.dismiss().catch(() => { }));
    await page.clock.install({ time: at });
    const s = seed(at.getTime());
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
    for (const t of ['dashboard', 'tasks', 'bad-habits', 'deen', 'read', 'budget', 'compact', 'backlog', 'journal']) {
        await page.evaluate(t => switchTab(t), t); await page.clock.runFor(500);
        assert.ok(await page.evaluate(t => document.getElementById('tab-' + t)?.classList.contains('active'), t), t + ' did not open');
    }
    for (const v of ['quran', 'library', 'tracker', 'world', 'notes']) { await page.evaluate(v => setReadView(v), v); await page.clock.runFor(300); }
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

await browser.close();
console.log(`e2e: ${passed} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
