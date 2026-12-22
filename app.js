
let currentTaskFilter = 'all';
function setTaskFilter(filterType, element) {
    currentTaskFilter = filterType;
    document.querySelectorAll('#task-filter-slider .filter-pill').forEach(btn => btn.classList.remove('active'));
    if (!element && filterType === 'habits') element = document.getElementById('task-pill-habits');
    if (element) { element.classList.add('active'); try { element.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) { } }
    // Habits live inside Tasks: the Habits pill swaps the task list for the habit trackers.
    document.getElementById('tab-tasks')?.classList.toggle('show-habits', filterType === 'habits');
    if (filterType === 'habits') renderHabits(); else renderTasks();
}
window.setTaskFilter = setTaskFilter;

function toggleTaskSlider(taskId, event) {
    if (event) event.stopPropagation();
    const card = document.getElementById('task-card-' + taskId);
    if (!card) return;
    const wasOpen = card.classList.contains('slider-open');
    card.classList.toggle('slider-open');
    const chevron = document.getElementById('chevron-' + taskId);
    if (chevron) chevron.innerText = wasOpen ? '▼' : '▲';
    if (typeof triggerHaptic === 'function') triggerHaptic(8);
}
window.toggleTaskSlider = toggleTaskSlider;


// ==========================================
// ==========================================
// QUICK ACTION SHEET & NAVIGATION DOCK
// ==========================================
function openQuickActionSheet() {
    closeNavDrawer();
    const sheet = document.getElementById('quick-action-sheet');
    const overlay = document.getElementById('quick-action-overlay');
    if (sheet) sheet.classList.add('active');
    if (overlay) overlay.classList.add('active');
    document.body.classList.add('modal-open');
    if (typeof triggerHaptic === 'function') triggerHaptic(12);
    if (window.history && window.history.pushState) {
        history.pushState({ quickAction: true }, '', '#quick-action');
    }
}
function closeQuickActionSheet() {
    const sheet = document.getElementById('quick-action-sheet');
    const overlay = document.getElementById('quick-action-overlay');
    if (sheet) sheet.classList.remove('active');
    if (overlay) overlay.classList.remove('active');
    document.body.classList.remove('modal-open');
    if (window.location.hash === '#quick-action') {
        const currentTab = localStorage.getItem('hisab_active_tab') || 'dashboard';
        if (window.history && window.history.replaceState) {
            history.replaceState({ tab: currentTab }, '', '#' + currentTab);
        }
    }
}
window.openQuickActionSheet = openQuickActionSheet;
window.closeQuickActionSheet = closeQuickActionSheet;

window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        closeQuickActionSheet();
        closeNavDrawer();
    }
});

// NAVIGATION DRAWER & MINIMAL UI HELPERS
// ==========================================
function openNavDrawer() {
    closeQuickActionSheet();
    const drawer = document.getElementById('nav-drawer');
    const overlay = document.getElementById('drawer-overlay');
    if (drawer) drawer.classList.add('open');
    if (overlay) overlay.classList.add('open');
    if (typeof triggerHaptic === 'function') triggerHaptic(12);
    // Push drawer state to history so Android back button closes the drawer!
    if (window.history && window.history.pushState) {
        history.pushState({ drawer: true }, '', '#menu');
    }
}


function scrollToCharity() {
    const card = document.getElementById('charity-dashboard-card');
    if (card) {
        card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        card.style.transition = 'box-shadow 0.4s ease, border-color 0.4s ease';
        card.style.borderColor = 'var(--amber)';
        card.style.boxShadow = '0 0 0 4px var(--amber-soft)';
        setTimeout(() => { card.style.borderColor = ''; card.style.boxShadow = ''; }, 1600);
    }
}
window.scrollToCharity = scrollToCharity;

// Automatic Background & Tab-Return Cloud Sync
window.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && currentUser && navigator.onLine) {
        manualCloudSync(true);
    }
});
window.addEventListener('focus', () => {
    if (currentUser && navigator.onLine) {
        manualCloudSync(true);
    }
});
window.addEventListener('online', () => {
    if (currentUser) {
        manualCloudSync(true);
    }
});
setInterval(() => {
    if (currentUser && navigator.onLine && !document.hidden) {
        manualCloudSync(true);
    }
}, 60000);

// A new day while the app stays open (PC tab left overnight, phone resumed in the morning):
// redraw every list so "today" (tasks due, Compact view, prayers, Deen goals) moves to the new date.
let shownDayKey = '';
function refreshIfNewDay() {
    if (typeof toDateKey !== 'function' || typeof render !== 'function') return;
    const k = toDateKey(Date.now());
    if (!shownDayKey) { shownDayKey = k; return; }
    if (k === shownDayKey) return;
    shownDayKey = k;
    if (currentUser && !hasInitialCloudSync) return; // the cloud copy decides the day's state first
    try { if (processAutomaticPenalties()) saveData(); } catch (e) { }
    try { render(); } catch (e) { console.error('New-day refresh failed', e); }
}
setInterval(refreshIfNewDay, 30000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(refreshIfNewDay, 0); });
window.addEventListener('focus', () => setTimeout(refreshIfNewDay, 0));

// ---------- Stay on the latest version ----------
// A window left open (the installed app on the PC, a phone tab) keeps running the code it was opened
// with. Every few minutes, and when you come back to it, ask the server for app.js's fingerprint;
// once a new version is out, reload into it at a quiet moment (nothing being typed, no dialog,
// reader closed, no focus timer running, nothing still saving).
let loadedVersionTag = '', newVersionReady = false, lastVersionCheck = 0;
async function fetchVersionTag() {
    try {
        const r = await fetch('./app.js', { method: 'HEAD', cache: 'no-store' });
        if (!r.ok) return '';
        return r.headers.get('etag') || r.headers.get('last-modified') || '';
    } catch (e) { return ''; }
}
function quietMomentForUpdate() {
    const a = document.activeElement;
    if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return false;
    if (a && a.isContentEditable) return false;
    if ([...document.querySelectorAll('.modal-overlay')].some(m => m.style.display === 'flex')) return false;
    if (document.getElementById('app-lock')?.style.display === 'flex') return false;
    try { if (typeof isReaderOpen === 'function' && isReaderOpen()) return false; } catch (e) { }
    try { if (typeof pomodoroInterval !== 'undefined' && pomodoroInterval) return false; } catch (e) { }
    try { if (typeof syncRunning !== 'undefined' && syncRunning) return false; } catch (e) { }
    return true;
}
function applyNewVersionIfQuiet() {
    if (!newVersionReady || !quietMomentForUpdate()) return;
    newVersionReady = false;
    try { sessionStorage.setItem('hisab_just_updated', '1'); } catch (e) { }
    location.reload();
}
async function checkForNewVersion(force) {
    if (!navigator.onLine || location.protocol === 'file:') return;
    if (!force && Date.now() - lastVersionCheck < 60000) return;
    lastVersionCheck = Date.now();
    const tag = await fetchVersionTag();
    if (!tag) return;
    if (!loadedVersionTag) { loadedVersionTag = tag; return; }
    if (tag !== loadedVersionTag) {
        newVersionReady = true;
        try { navigator.serviceWorker && navigator.serviceWorker.getRegistration().then(r => r && r.update()).catch(() => { }); } catch (e) { }
        applyNewVersionIfQuiet();
    }
}
setTimeout(() => checkForNewVersion(true), 4000);
setInterval(() => { checkForNewVersion(true); applyNewVersionIfQuiet(); }, 5 * 60000);
setInterval(applyNewVersionIfQuiet, 20000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkForNewVersion(false); });
window.addEventListener('focus', () => checkForNewVersion(false));
try {
    if (sessionStorage.getItem('hisab_just_updated')) {
        sessionStorage.removeItem('hisab_just_updated');
        setTimeout(() => { try { showToast('Hisab updated to the latest version', '✨'); } catch (e) { } }, 1500);
    }
} catch (e) { }

window.openNavDrawer = openNavDrawer;
window.closeNavDrawer = closeNavDrawer;

function closeNavDrawer() {
    const drawer = document.getElementById('nav-drawer');
    const overlay = document.getElementById('drawer-overlay');
    if (drawer) drawer.classList.remove('open');
    if (overlay) overlay.classList.remove('open');
    // If current hash is #menu, safely restore the hash to the active tab
    if (window.location.hash === '#menu') {
        const currentTab = localStorage.getItem('hisab_active_tab') || 'dashboard';
        if (window.history && window.history.replaceState) {
            history.replaceState({ tab: currentTab }, '', '#' + currentTab);
        }
    }
}

function toggleAnalyticsView() {
    const content = document.getElementById('analytics-content');
    const arrow = document.getElementById('analytics-toggle-arrow');
    if (!content) return;
    const isHidden = content.style.display === 'none' || !content.style.display;
    content.style.display = isHidden ? 'block' : 'none';
    document.getElementById('analytics-card')?.classList.toggle('open', isHidden);
    if (isHidden) updateDashboard();
}

// Android Back Gesture & Popstate Interceptor (Never closes app on subpages!)
let lastBackPressTime = 0;

let swallowNextPop = 0; // set when the app itself steps back (closing the reader), so that step isn't treated as the Back button
window.addEventListener('popstate', (event) => {
    if (swallowNextPop && Date.now() - swallowNextPop < 1500) { swallowNextPop = 0; return; }
    swallowNextPop = 0;
    // 0. If quick action sheet is open, close it!
    const quickSheet = document.getElementById('quick-action-sheet');
    if (quickSheet && quickSheet.classList.contains('active')) {
        closeQuickActionSheet();
        return;
    }
    // 1. If drawer is open, close it!
    const drawer = document.getElementById('nav-drawer');
    if (drawer && drawer.classList.contains('open')) {
        closeNavDrawer();
        return;
    }

    // 2. If history modal or any other modal is open, close it!
    const histModal = document.getElementById('history-modal');
    if (histModal && histModal.style.display === 'block') {
        closeHistory();
        return;
    }
    const openModals = document.querySelectorAll('.modal-overlay');
    let modalClosed = false;
    for (const m of openModals) {
        if (m.style.display === 'flex' || m.style.display === 'block') {
            m.style.display = 'none';
            modalClosed = true;
        }
    }
    if (modalClosed) return;
    // 2b. The full-screen reader closes on back
    if (typeof isReaderOpen === 'function' && isReaderOpen()) { closeReader(true); return; }

    // 3. Tab navigation on back
    const currentTab = localStorage.getItem('hisab_active_tab') || 'dashboard';
    const stateTab = event.state && event.state.tab;

    if (stateTab && stateTab !== currentTab) {
        switchTab(stateTab, null, true);
        return;
    }

    // If on a sub-tab (Tasks, Habits, Deen, etc.), always return to Dashboard!
    if (currentTab !== 'dashboard') {
        switchTab('dashboard', null, true);
        return;
    }

    // 4. Double-back exit prevention on Dashboard
    const now = Date.now();
    if (now - lastBackPressTime < 2000) {
        // User confirmed exit
        history.back();
    } else {
        lastBackPressTime = now;
        if (typeof showToast === 'function') {
            showToast("Press back again to exit Hisab", "👋");
        }
        if (window.history && window.history.pushState) {
            history.pushState({ tab: 'dashboard', root: true }, '', '#dashboard');
        }
    }
});

// Edge Swipe Gesture: Swiping right from screen left edge returns to Home or opens menu!
let edgeTouchStartX = 0;
let edgeTouchStartY = 0;

window.addEventListener('touchstart', (e) => {
    if (e.touches && e.touches.length === 1) {
        edgeTouchStartX = e.touches[0].clientX;
        edgeTouchStartY = e.touches[0].clientY;
    }
}, { passive: true });

window.addEventListener('touchend', (e) => {
    if (typeof isReaderOpen === 'function' && isReaderOpen()) { edgeTouchStartX = 0; return; } // the reader uses swipes to turn pages
    if (edgeTouchStartX > 0 && e.changedTouches && e.changedTouches.length === 1) {
        const endX = e.changedTouches[0].clientX;
        const endY = e.changedTouches[0].clientY;
        const diffX = endX - edgeTouchStartX;
        const diffY = Math.abs(endY - edgeTouchStartY);

        // Edge swipe started within 45px of screen left, swiped right > 65px
        if (edgeTouchStartX < 45 && diffX > 65 && diffY < 55) {
            const currentTab = localStorage.getItem('hisab_active_tab') || 'dashboard';
            if (currentTab !== 'dashboard') {
                if (typeof triggerHaptic === 'function') triggerHaptic(15);
                switchTab('dashboard');
            } else {
                openNavDrawer();
            }
        }
        edgeTouchStartX = 0;
    }
}, { passive: true });


// ==========================================
// FIREBASE CLOUD SERVER INITIALIZATION
// ==========================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getAuth, signInWithPopup, signInWithRedirect, getRedirectResult, GoogleAuthProvider, signOut, onAuthStateChanged, setPersistence, browserLocalPersistence, reauthenticateWithPopup } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { getFirestore, doc, setDoc, getDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

import * as Core from "./lib/core.js";
import { EDITORIAL_SOURCES, SUMMARY_LINKS, summaryUrl } from "./lib/editorials-config.js";
import { dateKeyInTz as edDateKey } from "./lib/editorials.js";
import * as Sudoku from "./lib/sudoku.js";
import * as CW from "./lib/crossword.js";
// Play tab state (declared early: switchTab can run before the Play section below is evaluated).
const PLAY_KEYS_ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
let playView = localStorage.getItem('hisab_play_view') || 'crossword';
let cwData = null, cwMode = 'daily', cwSel = null, cwLoading = false, cwError = '', cwFetchError = '', cwFetchedAt = 0;
let sdSel = -1, sdNotes = false;
let playTimer = null;
let sdCache = null;
let cwGlow = new Set();

const firebaseConfig = {
    apiKey: "AIzaSyBPw0XqzplPvH6KxbcJxwYNdyjfdPDntNo",
    authDomain: "hisab-1127d.firebaseapp.com",
    projectId: "hisab-1127d",
    // ↓ Needed for background push reminders. Copy from Firebase Console → Project settings → General → Your apps (Web app).
    messagingSenderId: "155630179687",
    appId: "1:155630179687:web:16e1542dbded16f337cbc2"
};
// ↓ Firebase Console → Project settings → Cloud Messaging → Web Push certificates → "Key pair". Leave empty to disable background push.
const FCM_VAPID_KEY = "BBHd24F7mknr9qK4TB64pp2cTcQi9l-HQSG7_Zlo9Fv9LjG68IW6O52SmcOrR__eXWL7ifu0sodOyLsS4k4mbAw";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: 'select_account' });

let currentUser = null;
let unsubscribeSnapshot = null;

let lastCloudError = null;

function setSyncIndicator(state, text, err = null) {
    const el = document.getElementById('cloud-sync-indicator');
    if (!el) return;
    el.className = 'sync-status-dot ' + (state === 'synced' ? 'synced' : (state === 'error' ? 'error' : (state === 'pending' ? 'pending' : '')));
    el.innerText = text;
    el.title = state === 'pending' ? 'Saved on this device only — it will upload when you are back online' : 'Tap to sync';
    if (err) lastCloudError = err;
    if (state === 'synced') lastCloudError = null;
}

// Handle Redirect Sign-In Result if popup fell back to redirect
getRedirectResult(auth).then((result) => {
    if (result && result.user) {
        currentUser = result.user;
        showProfile({ name: currentUser.displayName, email: currentUser.email, picture: currentUser.photoURL });
        listenToFirebase();
    }
}).catch((err) => {
    console.warn("Redirect auth check:", err.message);
});

// onAuthStateChanged relocated to end of script after state initialization

async function loginWithGoogle() {
    const errEl = document.getElementById('auth-error-msg');
    if (errEl) errEl.style.display = 'none';
    try {
        await setPersistence(auth, browserLocalPersistence);
        const result = await signInWithPopup(auth, provider);
        currentUser = result.user;
        showProfile({ name: currentUser.displayName, email: currentUser.email, picture: currentUser.photoURL });
        listenToFirebase();
    } catch (error) {
        console.error("Popup sign-in error:", error);
        if (error.code === 'auth/popup-blocked' || error.code === 'auth/operation-not-supported-in-this-environment') {
            await signInWithRedirect(auth, provider);
            return;
        }
        if (errEl) {
            errEl.style.display = 'block';
            if (error.code === 'auth/unauthorized-domain') {
                errEl.innerText = `⚠️ Domain "${window.location.hostname}" is not yet authorized in Firebase Console > Authentication > Settings > Authorized domains.`;
            } else {
                errEl.innerText = `⚠️ Sign-In Error (${error.code || 'Auth'}): ${error.message}`;
            }
        } else {
            alert("Login Failed: " + error.message);
        }
    }
}

function logout() { signOut(auth).then(() => { location.reload(); }); }

function showProfile(user) {
    const loginPrompt = document.getElementById('login-prompt');
    if (loginPrompt) loginPrompt.style.display = 'none';
    const authContainer = document.getElementById('auth-container');
    if (!authContainer) return;
    // Only show the profile bar on the dashboard to keep other pages clean
    authContainer.style.cssText = 'display:none;';
    authContainer.dataset.ready = '1';
    authContainer.innerHTML = `
        <div style="display:flex; align-items:center; gap:12px; min-width:0;">
            <img src="${escapeHTML(user.picture || 'icons/icon-96.png')}" onerror="this.src='icons/icon-96.png'" referrerpolicy="no-referrer" style="width:38px; height:38px; border-radius:50%; object-fit:cover;">
            <div style="line-height:1.3; min-width:0;">
                <div style="font-weight:700; font-size:14px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHTML(user.name)}</div>
                <div style="font-size:12px; color:var(--muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHTML(user.email)}</div>
            </div>
        </div>
        <div style="display:flex; gap:6px;">
            <button class="btn-sm btn-secondary" onclick="manualCloudSync()">${svgIcon('refresh', 'icon icon-sm')}Sync</button>
            <button class="btn-sm btn-ghost" onclick="logout()">Sign out</button>
        </div>`;
    const tab = localStorage.getItem('hisab_active_tab') || 'dashboard';
    if (tab === 'dashboard') authContainer.style.cssText = 'display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;';
    const so = document.getElementById('drawer-signout'); if (so) so.style.display = '';
}

// ==========================================
// APP STATE & STORAGE
// ==========================================
let lastModifiedLocal = parseInt(localStorage.getItem('hisab_last_modified')) || 0; 
let tasks = JSON.parse(localStorage.getItem('hisab_tasks')) || [];
let activityHistory = JSON.parse(localStorage.getItem('hisab_history')) || [];
let badHabits = JSON.parse(localStorage.getItem('hisab_bad_habits')) || []; 
let goodHabits = JSON.parse(localStorage.getItem('hisab_good_habits')) || []; 
let bonusPoints = parseInt(localStorage.getItem('hisab_bonus_points')) || 0;
let charityData = JSON.parse(localStorage.getItem('hisab_charity')) || { pending: 0, paid: 0, surplus: 0 }; 
if (isNaN(charityData.pending) || charityData.pending == null) charityData.pending = 0;
if (isNaN(charityData.paid) || charityData.paid == null) charityData.paid = 0;
if (isNaN(charityData.surplus) || charityData.surplus == null) charityData.surplus = 0;

let deenData = JSON.parse(localStorage.getItem('hisab_deen')) || {};
if (!deenData.quranStats) deenData.quranStats = { totalHizb: 0, totalJuz: 0, totalKhatm: 0 };
if (!deenData.swalathStats) deenData.swalathStats = { total: 0 };
if (!deenData.qada) deenData.qada = { Fajr: 0, Dhuhr: 0, Asr: 0, Maghrib: 0, Isha: 0, Witr: 0 };
if (!deenData.zakatInputs) deenData.zakatInputs = { cash: 0, gold: 0, invest: 0 };
if (!deenData.quran) deenData.quran = [];
if (!deenData.dhikr) deenData.dhikr = [];

let extraData = JSON.parse(localStorage.getItem('hisab_extra') || 'null') || {};
if (!extraData.prayerLog) extraData.prayerLog = {};
if (!extraData.focusLog) extraData.focusLog = {};
if (!extraData.goals) extraData.goals = {};

let budgetData = JSON.parse(localStorage.getItem('hisab_budget')) || { limit: 0, expenses: [], debts: [] };
if (!budgetData.debts) budgetData.debts = [];
let backlogData = JSON.parse(localStorage.getItem('hisab_backlog')) || [];
let archivedTasks = JSON.parse(localStorage.getItem('hisab_archived_tasks')) || [];
let journalData = JSON.parse(localStorage.getItem('hisab_journal')) || {};
let readerData = (() => { try { return JSON.parse(localStorage.getItem('hisab_reader')) || {}; } catch (e) { return {}; } })();
let weeklyGoalData = JSON.parse(localStorage.getItem('hisab_weekly_goal')) || {};
let expenseCategoryChart = null;

let tasksProgressChart = null;
let badHabitsChart = null;
let showAllQada = false;
let currentHistoryFilter = 'all';
let active30DayTaskId = null;
let selected30DayDateKey = null;
let active30DayHabitId = null;
let active30DayHabitKind = 'good';
let selectedHabit30DayDateKey = null;

// ==========================================
// DATE HELPERS FOR ACCURATE DAY BOUNDARIES
// ==========================================
function toDateKey(dateInput) {
    const d = new Date(dateInput);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function getDayBounds(dateKey) {
    const [y, m, d] = dateKey.split('-').map(Number);
    const start = new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
    const end = new Date(y, m - 1, d, 23, 59, 59, 999).getTime();
    const noon = new Date(y, m - 1, d, 12, 0, 0, 0).getTime();
    return { start, end, noon };
}

function isLogOnDateKey(log, dateKey) {
    if (log.missedDateKey === dateKey || log.fulfilledDateKey === dateKey || log.habitDateKey === dateKey) return true;
    const { start, end } = getDayBounds(dateKey);
    return log.timestamp >= start && log.timestamp <= end;
}

// ==========================================
// SHARED HELPERS (v2)
// ==========================================
function escapeHTML(str) {
    return String(str ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function cssVar(name, fallback = '#888') {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fallback;
}
function svgIcon(name, cls = 'icon') {
    return `<svg class="${cls}"><use href="#i-${name}"/></svg>`;
}
function fmtNum(n) { return (Math.round((Number(n) || 0) * 100) / 100).toLocaleString(); }

// Deletion tombstones: stop deleted/undone items coming back from another device during cloud merge.
let deletedIds = JSON.parse(localStorage.getItem('hisab_deleted_ids') || '{}');
function markDeleted(id) {
    if (id === undefined || id === null) return;
    deletedIds[String(id)] = Date.now();
    // keep it bounded: drop tombstones older than 180 days
    const cutoff = Date.now() - 180 * 86400000;
    for (const k of Object.keys(deletedIds)) if (deletedIds[k] < cutoff) delete deletedIds[k];
    localStorage.setItem('hisab_deleted_ids', JSON.stringify(deletedIds));
}
function isDeleted(id) { return id !== undefined && id !== null && !!deletedIds[String(id)]; }
queueMicrotask(() => { try { resetSyncShadow(); } catch (e) { } });

// Is a task scheduled for the given day? (custom-days tasks rest on other days)
function isTaskActiveOn(task, dateObj = new Date()) {
    const d = new Date(dateObj);
    return Core.isActiveOnDate(task, toDateKey(d), d.getDay());
}

// Single source of truth for "how far along is this task in its current period?"
function getTaskStatus(task, now = new Date()) {
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay()).getTime();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const todayKey = toDateKey(now);
    const target = task.baseTarget || 1;
    const yearDone = (task.currentTarget ?? 1) <= 0;

    let since = startOfDay;
    if (task.type === 'weekly') since = startOfWeek;
    if (task.type === 'monthly') since = startOfMonth;

    const logs = activityHistory.filter(h => h.taskId === task.id && h.actionType === 'complete');
    let doneAmt;
    if (task.type === 'once') {
        doneAmt = logs.reduce((s, h) => s + (h.amount || 1), 0);
    } else if (task.type === 'daily') {
        doneAmt = logs.filter(h => h.fulfilledDateKey ? h.fulfilledDateKey === todayKey : h.timestamp >= startOfDay)
            .reduce((s, h) => s + (h.amount || 1), 0);
    } else {
        doneAmt = logs.filter(h => h.timestamp >= since).reduce((s, h) => s + (h.amount || 1), 0);
    }

    const isActiveToday = task.type !== 'daily' || isTaskActiveOn(task, now);
    const isDone = task.type === 'once' ? yearDone : (yearDone || doneAmt >= target);
    let isOverdue = false, dueLabel = '';
    if (task.type === 'once' && task.dueDate && !isDone) {
        const diff = Math.round((getDayBounds(task.dueDate).start - startOfDay) / 86400000);
        isOverdue = diff < 0;
        dueLabel = diff < 0 ? `Overdue ${-diff}d` : diff === 0 ? 'Due today' : diff === 1 ? 'Due tomorrow' : `Due ${new Date(getDayBounds(task.dueDate).noon).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
    }
    const isDueToday = !isDone && (
        (task.type === 'daily' && isActiveToday) ||
        task.type === 'weekly' || task.type === 'monthly' ||
        (task.type === 'once' && (!task.dueDate || task.dueDate <= todayKey))
    );
    const periodLabel = { daily: 'today', weekly: 'this week', monthly: 'this month', once: 'total' }[task.type] || 'today';
    return { doneAmt, target, isDone, isActiveToday, isOverdue, dueLabel, isDueToday, periodLabel, pct: Math.min(100, Math.round((doneAmt / target) * 100)) };
}
window.getTaskStatus = getTaskStatus;

// ==========================================
// GOOGLE SHEETS LIVE SYNC ('RawLogs')
// ==========================================
const GOOGLE_SHEETS_URL = "https://script.google.com/macros/s/AKfycbxnUQz9WnM2X3tAIL3o2JdZO3u28SBBN5MlD8CF_mQKZ634qzto5AWiawyX7cjmqn00/exec";

function syncToGoogleSheets(logEntry) {
    if (!GOOGLE_SHEETS_URL) return;
    fetch(GOOGLE_SHEETS_URL, {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(logEntry)
    }).catch(err => console.error("Google Sheets sync failed:", err));
}

// Undo damage from older versions, where the Google-Sheet pull copied lend/borrow, zakat,
// repayment and income entries into expenses (and a device overwrote the other's lend/borrow list).
function runBudgetRepair() {
    const r = Core.repairBudgetFromLogs(budgetData, activityHistory, isDeleted);
    if (!r.removed.length && !r.debts && !r.income && !r.zakat) return false;
    ensurePeople();
    const bits = [];
    if (r.debts) bits.push(`${r.debts} lend/borrow entr${r.debts === 1 ? 'y' : 'ies'}`);
    if (r.zakat) bits.push(`${r.zakat} zakat payment${r.zakat === 1 ? '' : 's'}`);
    if (r.income) bits.push(`${r.income} income entr${r.income === 1 ? 'y' : 'ies'}`);
    setTimeout(() => showToast(`Fixed your budget: ${r.removed.length ? `${r.removed.length} wrong expense${r.removed.length === 1 ? '' : 's'} removed` : ''}${r.removed.length && bits.length ? ', ' : ''}${bits.length ? bits.join(', ') + ' restored' : ''}.`, '🛠️'), 900);
    return true;
}
// ---------- The evening email logging itself ----------
// Older versions of the Sheet's Apps Script read its own 9:15 pm email as if it were your reply,
// so its example template ("SIN: Lie | 1", "QADA: Asr | 1", "SWALATH: 100", every pending TASK,
// "CLEAN: YES") was logged every night at ~9:23 pm. A sin and a clean day logged together within
// seconds can't both be true, so such bursts are ignored. Real replies still come through.
function scanBursts(entries) {
    const list = entries.filter(e => e && SHEET_PULL_TYPES.has(e.actionType)).slice().sort((a, b) => Number(a.timestamp) - Number(b.timestamp));
    const groups = []; let g = [];
    for (const e of list) {
        if (g.length && Number(e.timestamp) - Number(g[g.length - 1].timestamp) > 5000) { groups.push(g); g = []; }
        g.push(e);
    }
    if (g.length) groups.push(g);
    return groups.filter(grp => {
        if (grp.length < 4) return false;
        const types = new Set(grp.map(e => e.actionType));
        return types.has('bad') && grp.some(e => /^Clean Day/i.test(String(e.title || '')));
    });
}
// Take back what an earlier version imported from such scans.
function undoEmailScans() {
    const bursts = scanBursts(activityHistory.filter(h => !isDeleted(h.id)));
    if (!bursts.length) return 0;
    const today = toDateKey(Date.now());
    let n = 0, sw = 0, hz = 0;
    for (const grp of bursts) for (const e of grp) {
        const amt = Number(e.amount) || 0;
        if (e.actionType === 'complete') {
            const t = tasks.find(x => x.id === e.taskId) || tasks.find(x => (x.title || '').trim().toLowerCase() === String(e.title || '').replace(/^Completed:\s*/i, '').trim().toLowerCase());
            if (t && toDateKey(Number(e.timestamp)) === today) { t.currentTarget = (Number(t.currentTarget) || 0) + (amt || 1); t.isCompleted = t.currentTarget <= 0; if (t.isMaxOnceDaily) t.lastCompletedDay = ''; }
        } else if (e.actionType === 'deen_swalath') { deenData.swalathStats = deenData.swalathStats || { total: 0 }; deenData.swalathStats.total = Math.max(0, (deenData.swalathStats.total || 0) - amt); sw++; }
        else if (e.actionType === 'deen_hizb') { const q = deenData.quranStats = deenData.quranStats || { totalHizb: 0 }; q.totalHizb = Math.max(0, (q.totalHizb || 0) - amt); q.totalJuz = Math.floor(q.totalHizb / 2); q.totalKhatm = Math.floor(q.totalHizb / 60); hz++; }
        else if (e.actionType === 'deen_qada') { const pr = String(e.title || '').replace(/^Qada:\s*/i, '').trim(); if (deenData.qada && deenData.qada[pr] !== undefined) deenData.qada[pr] = Math.max(0, deenData.qada[pr] - (amt || 1)); }
        else if (e.actionType === 'bad') { const nm = String(e.title || '').replace(/^Logged Bad:\s*/i, '').trim().toLowerCase(); const h = badHabits.find(x => x.id === e.taskId) || badHabits.find(x => (x.title || '').trim().toLowerCase() === nm); if (h) h.annualCount = Math.max(0, (h.annualCount || 0) - (amt || 1)); }
        markDeleted(e.id); n++;
    }
    const ids = new Set(bursts.flat().map(e => String(e.id)));
    activityHistory = activityHistory.filter(h => !ids.has(String(h.id)));
    // these counters sync by "largest wins"; mark them as corrected so the lower number is kept everywhere
    if (sw || hz) deenData.counterResets = { ...(deenData.counterResets || {}), ...(sw ? { swalath: Date.now() } : {}), ...(hz ? { hizb: Date.now() } : {}) };
    setTimeout(() => showToast(`Removed ${n} entr${n === 1 ? 'y' : 'ies'} that the evening email logged by itself (tasks, a sin, swalath, hizb, qada).`, '🛠️'), 1200);
    return n;
}

// Log types the app itself creates; only Email replies / 1-click links should come from the Sheet.
const SHEET_PULL_TYPES = new Set(['complete', 'expense', 'good', 'bad', 'deen_swalath', 'deen_hizb', 'deen_qada']);

// Automatically pulls any entries logged via Email Replies or 1-Click Email Links
// The Google Sheet is used only to send the morning/evening messages. Nothing is read back
// from it into the app any more, so it can never add or double a record.
const SHEET_ADDS_RECORDS = false;
async function syncFromGoogleSheets() {
    if (!GOOGLE_SHEETS_URL || !SHEET_ADDS_RECORDS) return;
    if (currentUser && !hasInitialCloudSync) return; // wait until this device has the cloud history
    try {
        const lastSync = parseInt(localStorage.getItem('hisab_last_sheet_sync')) || (Date.now() - 3 * 86400000);
        const res = await fetch(`${GOOGLE_SHEETS_URL}?action=pull_email_logs&since=${lastSync}`);
        if (!res.ok) return;
        let newLogs = await res.json();
        if (!Array.isArray(newLogs) || newLogs.length === 0) return;
        // Entries made on the other device reach the Sheet too. Fetch the latest cloud copy first
        // so they are recognised by id and not counted a second time.
        if (currentUser) {
            try {
                const snap = await getDoc(doc(db, 'users', currentUser.uid));
                if (snap && snap.exists && snap.exists()) { const cd = snap.data(); if (cd && isNewCloudCopy(cd)) { mergeCloudCollections(cd); resetSyncShadow(); saveDataLocallyOnly(); } }
            } catch (e) { return; } // can't check: don't risk double counting
        }
        const knownIds = new Set();
        for (const h of activityHistory) knownIds.add(String(h.id));
        for (const e of budgetData.expenses || []) { knownIds.add(String(e.id)); knownIds.add(String(Number(e.id) + 1)); }
        newLogs = newLogs.filter(l => l && l.id && SHEET_PULL_TYPES.has(l.actionType) && !knownIds.has(String(l.id)) && !isDeleted(l.id));
        // Entries made in the app on another device also land in the Sheet, a few seconds before that
        // device's full copy reaches the cloud. Importing them that early made a stripped copy (no link to
        // its dhikr/task) that then replaced the real one. Leave fresh entries for a later pull.
        const settleMs = 10 * 60000, pullNow = Date.now();
        newLogs = newLogs.filter(l => (Number(l.timestamp) || 0) <= pullNow - settleMs);
        // a link scanner opening every link in the email is not you
        const scanned = new Set(scanBursts(newLogs.map(l => ({ ...l, timestamp: Number(l.timestamp) || 0 }))).flat().map(l => String(l.id)));
        if (scanned.size) { scanned.forEach(id => markDeleted(id)); newLogs = newLogs.filter(l => !scanned.has(String(l.id))); console.info(`Ignored ${scanned.size} email entries opened by a link scanner`); }
        if (!newLogs.length) { localStorage.setItem('hisab_last_sheet_sync', String(pullNow - settleMs)); if (scanned.size) saveData(); return; }

        let hasNew = false;
        newLogs.forEach(log => {
            hasNew = true;

            const logEntry = {
                id: String(log.id),
                timestamp: Number(log.timestamp) || Date.now(),
                category: log.category || 'general',
                actionType: log.actionType || '',
                title: log.title || '',
                amount: Number(log.amount) || 1,
                taskType: log.taskType || ''
            };
            if (log.taskId) logEntry.taskId = String(log.taskId);
            if (log.dhikrId) logEntry.dhikrId = String(log.dhikrId);
            if (log.fulfilledDateKey) logEntry.fulfilledDateKey = String(log.fulfilledDateKey);
            relinkDhikrLog(logEntry);
            activityHistory.push(logEntry);

            // 1. Process Expenses
            if (log.actionType === 'expense') {
                const cleanDesc = (log.title || 'Expense').replace(/^Expense:\s*/i, '').trim();
                budgetData.expenses.push({
                    id: String(log.id),
                    desc: cleanDesc,
                    amount: Number(log.amount) || 0,
                    date: logEntry.timestamp
                });
            }

            // 2. Process Swalath
            if (log.actionType === 'deen_swalath') {
                if (!deenData.swalathStats) deenData.swalathStats = { total: 0 };
                deenData.swalathStats.total = (deenData.swalathStats.total || 0) + (Number(log.amount) || 0);
            }

            // 3. Process Quran Hizb
            if (log.actionType === 'deen_hizb') {
                if (!deenData.quranStats) deenData.quranStats = { totalHizb: 0, totalJuz: 0, totalKhatm: 0 };
                deenData.quranStats.totalHizb = (deenData.quranStats.totalHizb || 0) + (Number(log.amount) || 0);
                deenData.quranStats.totalJuz = Math.floor(deenData.quranStats.totalHizb / 2);
                deenData.quranStats.totalKhatm = Math.floor(deenData.quranStats.totalHizb / 60);
            }

            // 4. Process Qada
            if (log.actionType === 'deen_qada') {
                const prayer = (log.title || '').replace(/^Qada:\s*/i, '').trim();
                if (!deenData.qada) deenData.qada = { Fajr: 0, Dhuhr: 0, Asr: 0, Maghrib: 0, Isha: 0, Witr: 0 };
                if (deenData.qada[prayer] !== undefined) {
                    deenData.qada[prayer] = Math.max(0, deenData.qada[prayer] + (Number(log.amount) || 1));
                }
            }

            // 5. Process Bad Habits / Sins
            if (log.actionType === 'bad' || log.category === 'habits') {
                const sinName = (log.title || '').replace(/^Logged Bad:\s*/i, '').trim().toLowerCase();
                const matchedHabit = badHabits.find(h => (h.title || '').trim().toLowerCase() === sinName);
                if (matchedHabit) {
                    logEntry.taskId = matchedHabit.id;
                    matchedHabit.annualCount = (matchedHabit.annualCount || 0) + (Number(log.amount) || 1);
                }
            }

            // 6. Process Tasks
            if (log.actionType === 'complete') {
                const taskTitle = (log.title || '').replace(/^Completed:\s*/i, '').trim().toLowerCase();
                const matchedTask = tasks.find(t => (t.title || '').trim().toLowerCase() === taskTitle);
                if (matchedTask) {
                    logEntry.taskId = matchedTask.id; logEntry.taskType = matchedTask.type; logEntry.fulfilledDateKey = toDateKey(logEntry.timestamp);
                    // an old email action counts for the day it was done, not for today
                    if (toDateKey(logEntry.timestamp) === toDateKey(Date.now())) {
                        matchedTask.lastCompletedDay = new Date(logEntry.timestamp).toDateString();
                        matchedTask.currentTarget = Math.max(0, (matchedTask.currentTarget || 0) - (Number(log.amount) || 1));
                        if (matchedTask.currentTarget <= 0) matchedTask.isCompleted = true;
                    }
                }
            }
        });

        if (hasNew) {
            undoEmailScans(); // a scan split across two pulls
            feedSwalathTasks();
            localStorage.setItem('hisab_last_sheet_sync', String(pullNow - settleMs));
            saveData();
            render();
            if (typeof showToast === 'function') {
                showToast(`📥 Synced ${newLogs.length} updates from email replies!`, '✉️');
            }
        }
    } catch(err) {
        console.warn("Could not sync email replies from Google Sheets:", err);
    }
}
window.syncFromGoogleSheets = syncFromGoogleSheets;

// ==========================================
// STALE-TAB LOCK & CLOUD SYNC LOGIC
// ==========================================
let hasInitialCloudSync = false;

function applyCloudPayload(parsed) {
    if (!parsed) return;
    const todayStr = new Date().toDateString();

    // 1. Smart Bidirectional History Merge (Never drop any finished log from either phone or desktop)
    activityHistory = Core.mergeHistory(activityHistory || [], parsed.history || []);
    localStorage.setItem('hisab_history', JSON.stringify(activityHistory));

    // 2. Tasks, archived tasks and habits: per-item merge, newest change wins

    // Merge deletion tombstones first so deleted items are never resurrected.
    if (parsed.deletedIds && typeof parsed.deletedIds === 'object') {
        deletedIds = { ...parsed.deletedIds, ...deletedIds };
        localStorage.setItem('hisab_deleted_ids', JSON.stringify(deletedIds));
    }
    activityHistory = activityHistory.filter(h => !isDeleted(h.id));
    localStorage.setItem('hisab_history', JSON.stringify(activityHistory));

    mergeCloudCollections(parsed, true);
    localStorage.setItem('hisab_tasks', JSON.stringify(tasks));

    // 3. Habits, Charity & Storage Merge
    bonusPoints = Math.max(bonusPoints || 0, parsed.bonusPoints || 0);

    if (parsed.charity) {
        charityData = {
            pending: typeof parsed.charity.pending === 'number' ? parsed.charity.pending : (charityData.pending || 0),
            paid: Math.max(charityData.paid || 0, parsed.charity.paid || 0),
            surplus: typeof parsed.charity.surplus === 'number' ? parsed.charity.surplus : (charityData.surplus || 0)
        };
    }
    if (!budgetData.debts) budgetData.debts = [];

    // Backlog safe merge
    if (parsed.backlog && Array.isArray(parsed.backlog)) {
        const localUnsynced = (backlogData || []).filter(local => 
            !parsed.backlog.some(cloud => cloud.id === local.id || (local.link && cloud.link && local.link === cloud.link))
        );
        backlogData = [...localUnsynced, ...parsed.backlog].filter(b => b && !isDeleted(b.id));
        localStorage.setItem('hisab_backlog', JSON.stringify(backlogData));
    }

    // Journal safe union
    if (parsed.journal) {
        journalData = { ...(journalData || {}), ...parsed.journal };
        localStorage.setItem('hisab_journal', JSON.stringify(journalData));
    }
    weeklyGoalData = parsed.weeklyGoal || weeklyGoalData;
    mergeExtra(parsed.extra);
    applyCloudSettings(parsed.settings);

    // Deen safe merge
    localStorage.setItem('hisab_deen', JSON.stringify(deenData));
    resetSyncShadow();
}

// Merge the parts of a cloud copy that can be combined item by item, without
// overwriting anything changed on this device. Used when a cloud update arrives and
// right before this device writes, so one device can't wipe out the other's changes.
// Dhikr commitments and Juz dedications merge item by item, so one device can't wipe the other's.
function mergeDeenLists(parsed) {
    const cd = parsed && parsed.deen; if (!cd) return;
    // Counters: take the larger number so a count never goes backwards, unless one side
    // deliberately reset it ("start afresh") more recently.
    const lr = deenData.counterResets || {}, cr = cd.counterResets || {};
    const pick = (key, lv, cv) => {
        const l = Number(lr[key]) || 0, c = Number(cr[key]) || 0;
        if (c > l) return cv || 0;
        if (l > c) return lv || 0;
        return Math.max(lv || 0, cv || 0);
    };
    const lq = deenData.quranStats || {}, cq = cd.quranStats || {};
    const stats = {
        counterResets: { hizb: Math.max(Number(lr.hizb) || 0, Number(cr.hizb) || 0), swalath: Math.max(Number(lr.swalath) || 0, Number(cr.swalath) || 0) },
        quranStats: { totalHizb: pick('hizb', lq.totalHizb, cq.totalHizb), totalJuz: pick('hizb', lq.totalJuz, cq.totalJuz), totalKhatm: pick('hizb', lq.totalKhatm, cq.totalKhatm) },
        swalathStats: { total: pick('swalath', deenData.swalathStats?.total, cd.swalathStats?.total) }
    };
    // Every other Deen field (qada counts, settings…): the side that changed it most recently wins.
    if (Core.maxStampInTree(cd, '', Core.DEEN_CFG) > maxSeenStamp) maxSeenStamp = Core.maxStampInTree(cd, '', Core.DEEN_CFG);
    const localLists = { dhikr: deenData.dhikr, quran: deenData.quran };
    deenData = { ...Core.mergeTree(deenData, cd, () => false, '', Core.DEEN_CFG), ...localLists, ...stats };
    const withIds = (arr, prefix, keyOf) => (arr || []).filter(x => x && typeof x === 'object').map(x => x.id ? x : { ...x, id: deenItemId(prefix, keyOf(x)) });
    const dk = d => `${String(d.name || '').trim().toLowerCase()}|${String(d.intention || '').trim().toLowerCase()}|${d.target || ''}`;
    const jk = q => `${q.juz}|${String(q.intention || '').trim().toLowerCase()}`;
    ensureDeenIds();
    if (Array.isArray(cd.dhikr)) deenData.dhikr = Core.mergeById(deenData.dhikr || [], withIds(cd.dhikr, 'dk', dk), id => isDeleted('deen.dhikr:' + id));
    if (Array.isArray(cd.quran)) deenData.quran = Core.mergeById(deenData.quran || [], withIds(cd.quran, 'jz', jk), id => isDeleted('deen.quran:' + id));
    deenListsSig = deenSig(deenData);
    cloudDeenSig = deenSig({ _stamps: cd._stamps, qada: cd.qada, dhikr: withIds(cd.dhikr, 'dk', dk).filter(x => !isDeleted('deen.dhikr:' + x.id)), quran: withIds(cd.quran, 'jz', jk).filter(x => !isDeleted('deen.quran:' + x.id)) });
}
let deenListsSig = '', cloudDeenSig = '';
let readerSigCloud = '';
function readerSignature(r) {
    if (!r || typeof r !== 'object') return '';
    const f = a => (Array.isArray(a) ? a : []).filter(Boolean).map(x => x.id + '@' + (Number(x.updatedAt) || 0)).sort().join(',');
    return f(r.bookmarks) + '|' + f(r.notes) + '|' + f(r.books) + '|' + f(r.daily) + '|' + f(r.pins) + '|' + f(r.shelf) + '|' + f(r.cards) + '|' + Object.entries(r._stamps || {}).sort().map(([k, v]) => k + '=' + v).join(',') + '|' + Object.entries((r.reviewLog && r.reviewLog._stamps) || {}).sort().map(([k, v]) => k + '=' + v).join(',') + '|' + Object.entries((r.wread && r.wread._stamps) || {}).sort().map(([k, v]) => k + '=' + v).join(',') + '|' + Object.entries((r.play && r.play._stamps) || {}).sort().map(([k, v]) => k + '=' + v).join(',');
}
function deenSig(d) { const f = a => (a || []).filter(Boolean).map(x => x.id + '@' + (Number(x.updatedAt) || 0)).sort().join(','); const st = o => Object.entries((o && o._stamps) || {}).sort().map(([k, v]) => k + '=' + v).join(','); return f(d.dhikr) + '|' + f(d.quran) + '|' + st(d) + '|' + st(d && d.qada); }
function collectionsSignature(t, a, g, b) {
    const sig = arr => (arr || []).filter(Boolean).map(x => String(x.id) + ':' + (Number(x.updatedAt) || 0)).sort().join(',');
    return sig(t) + '|' + sig(a) + '|' + sig(g) + '|' + sig(b);
}
function budgetSignature(b) {
    if (!b || typeof b !== 'object') return '';
    const parts = [];
    const walk = (o, path) => {
        if (!o || typeof o !== 'object') return;
        parts.push(path + '#' + Object.entries(o._stamps || {}).sort().map(([k, v]) => k + '=' + v).join(','));
        for (const k of Object.keys(o).sort()) {
            const pth = path ? path + '.' + k : k;
            if (Core.BUDGET_ID_LISTS.has(pth) && Array.isArray(o[k])) parts.push(pth + ':' + o[k].filter(Boolean).map(x => x.id + '@' + (Number(x.updatedAt) || 0)).sort().join(','));
            else if (pth === 'zakat') walk(o[k], pth);
        }
    };
    walk(b, '');
    return parts.join('|');
}
function historySignature(h) { return (h || []).filter(Boolean).map(x => x.id + '@' + (Number(x.updatedAt) || 0)).sort().join(','); }
let cloudNeedsOurChanges = false;
function mergeCloudCollections(parsed, includeTombstones) {
    if (!parsed) return;
    noteStamps(parsed.tasks, parsed.archivedTasks, parsed.goodHabits, parsed.badHabits);
    if (includeTombstones !== false && parsed.deletedIds && typeof parsed.deletedIds === 'object') {
        deletedIds = { ...parsed.deletedIds, ...deletedIds };
    }
    const m = Core.mergeTaskSets({ tasks, archived: archivedTasks }, { tasks: parsed.tasks || [], archived: parsed.archivedTasks || [] }, isDeleted);
    tasks = m.tasks; archivedTasks = m.archived;
    if (Array.isArray(parsed.goodHabits)) goodHabits = Core.mergeById(goodHabits, parsed.goodHabits, isDeleted);
    if (Array.isArray(parsed.badHabits)) badHabits = Core.mergeById(badHabits, parsed.badHabits, isDeleted);
    cloudNeedsOurChanges = (parsed.reader ? readerSignature(readerData) !== readerSigCloud : !!(readerData && ((readerData.notes || []).length || (readerData.bookmarks || []).length || (readerData.books || []).length))) ||
        (parsed.deen ? deenListsSig !== cloudDeenSig : false) ||
        budgetSignature(budgetData) !== budgetSignature(parsed.budget || {}) ||
        historySignature(activityHistory) !== historySignature((parsed.history || []).filter(h => h && !isDeleted(h.id))) ||
        collectionsSignature(tasks, archivedTasks, goodHabits, badHabits) !==
        collectionsSignature((parsed.tasks || []).filter(t => t && !isDeleted(t.id)), (parsed.archivedTasks || []).filter(t => t && !isDeleted(t.id)),
            Array.isArray(parsed.goodHabits) ? parsed.goodHabits.filter(h => h && !isDeleted(h.id)) : goodHabits,
            Array.isArray(parsed.badHabits) ? parsed.badHabits.filter(h => h && !isDeleted(h.id)) : badHabits);
    if (Array.isArray(parsed.history)) activityHistory = Core.mergeHistory(activityHistory || [], parsed.history, isDeleted);
    mergeDeenLists(parsed);
    if (parsed.reader && typeof parsed.reader === 'object') {
        if (Core.maxStampInTree(parsed.reader, '', Core.READER_CFG) > maxSeenStamp) maxSeenStamp = Core.maxStampInTree(parsed.reader, '', Core.READER_CFG);
        readerData = Core.mergeTree(readerData || {}, parsed.reader, isDeleted, '', Core.READER_CFG);
        readerSigCloud = readerSignature(parsed.reader);
    }
    if (parsed.journal && typeof parsed.journal === 'object') journalData = { ...parsed.journal, ...(journalData || {}) };
    if (parsed.extra) mergeExtra(parsed.extra);
    if (Array.isArray(parsed.backlog)) {
        const have = new Set((backlogData || []).map(x => x && x.id));
        backlogData = [...(backlogData || []), ...parsed.backlog.filter(x => x && !have.has(x.id))].filter(x => x && !isDeleted(x.id));
    }
    if (parsed.budget && typeof parsed.budget === 'object') {
        if (Core.maxStampInTree(parsed.budget) > maxSeenStamp) maxSeenStamp = Core.maxStampInTree(parsed.budget);
        budgetData = Core.mergeTree(budgetData || {}, parsed.budget, isDeleted);
        if (!Array.isArray(budgetData.expenses)) budgetData.expenses = [];
        if (!Array.isArray(budgetData.debts)) budgetData.debts = [];
    }
}

// ---- Per-item change stamps: anything that changed since the last save gets updatedAt ----
const syncShadow = { tasks: new Map(), good: new Map(), bad: new Map(), budget: new Map(), dhikr: new Map(), juz: new Map(), deen: new Map(), reader: new Map() };
function shadowKey(o, loc) { const { updatedAt, ...rest } = o || {}; return (loc || '') + JSON.stringify(rest); }
function resetSyncShadow() {
    syncShadow.tasks = new Map(); syncShadow.good = new Map(); syncShadow.bad = new Map(); syncShadow.budget = new Map();
    Core.stampTree(budgetData, syncShadow.budget, 0, true);
    syncShadow.dhikr = new Map(); syncShadow.juz = new Map(); syncShadow.deen = new Map();
    Core.stampTree(deenData, syncShadow.deen, 0, true, '', null, null, Core.DEEN_CFG);
    syncShadow.reader = new Map(); Core.stampTree(readerData, syncShadow.reader, 0, true, '', null, null, Core.READER_CFG);
    (deenData.dhikr || []).forEach(d => d && d.id && syncShadow.dhikr.set(String(d.id), shadowKey(d)));
    (deenData.quran || []).forEach(q => q && q.id && syncShadow.juz.set(String(q.id), shadowKey(q)));
    (tasks || []).forEach(t => t && t.id != null && syncShadow.tasks.set(String(t.id), shadowKey(t, 'a')));
    (archivedTasks || []).forEach(t => t && t.id != null && syncShadow.tasks.set(String(t.id), shadowKey(t, 'z')));
    (goodHabits || []).forEach(h => h && h.id != null && syncShadow.good.set(String(h.id), shadowKey(h)));
    (badHabits || []).forEach(h => h && h.id != null && syncShadow.bad.set(String(h.id), shadowKey(h)));
}
// Stamps come from a clock that never runs behind anything already seen, so an edit made
// after seeing another device's edit always counts as newer, even if the phone's and PC's clocks differ.
let maxSeenStamp = 0;
function noteStamps(...lists) { for (const arr of lists) for (const it of arr || []) { const u = Number(it && it.updatedAt) || 0; if (u > maxSeenStamp) maxSeenStamp = u; } }
function stampChanges() {
    let now = Date.now();
    noteStamps(tasks, archivedTasks, goodHabits, badHabits);
    maxSeenStamp = Math.max(maxSeenStamp, Core.maxStampInTree(budgetData), Core.maxStampInTree(deenData, '', Core.DEEN_CFG), Core.maxStampInTree(readerData, '', Core.READER_CFG));
    if (now <= maxSeenStamp) now = maxSeenStamp + 1;
    const run = (map, arr, loc) => (arr || []).forEach(it => {
        if (!it || it.id == null) return;
        const id = String(it.id), k = shadowKey(it, loc);
        if (map.get(id) !== k) { it.updatedAt = now; map.set(id, k); if (now > maxSeenStamp) maxSeenStamp = now; }
    });
    run(syncShadow.tasks, tasks, 'a'); run(syncShadow.tasks, archivedTasks, 'z');
    run(syncShadow.good, goodHabits); run(syncShadow.bad, badHabits);
    // Dhikr commitments and Juz dedications: stamp changes, tombstone removals.
    ensureDeenIds();
    for (const [map, arr, tag] of [[syncShadow.dhikr, deenData.dhikr, 'deen.dhikr'], [syncShadow.juz, deenData.quran, 'deen.quran']]) {
        const present = new Set((arr || []).filter(x => x && x.id).map(x => String(x.id)));
        for (const id of [...map.keys()]) if (!present.has(id)) { markDeleted(tag + ':' + id); map.delete(id); }
        run(map, arr);
    }
    if (Core.stampTree(deenData, syncShadow.deen, now, false, '', null, null, Core.DEEN_CFG) && now > maxSeenStamp) maxSeenStamp = now;
    if (Core.stampTree(readerData, syncShadow.reader, now, false, '', (path, id) => markDeleted(Core.tombKey(path, id)), null, Core.READER_CFG) && now > maxSeenStamp) maxSeenStamp = now;
    // Budget: changed items/fields get stamped; removed items get a tombstone so the other device drops them too.
    if (Core.stampTree(budgetData, syncShadow.budget, now, false, '', (path, id) => markDeleted(Core.tombKey(path, id))) && now > maxSeenStamp) maxSeenStamp = now;
}
// A stamp for a hand-edited record (history logs): always later than anything seen.
function freshStamp() { const n = Math.max(Date.now(), maxSeenStamp + 1); maxSeenStamp = n; return n; }
function newSyncRev() { return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8); }
let lastCloudRev = localStorage.getItem('hisab_cloud_rev') || '';
function setLastCloudRev(r) { lastCloudRev = r || ''; try { localStorage.setItem('hisab_cloud_rev', lastCloudRev); } catch (e) { } }
// Is this cloud copy something this device hasn't seen yet?
function isNewCloudCopy(parsed) {
    if (parsed && parsed.rev) return parsed.rev !== lastCloudRev;
    return ((parsed && parsed.lastModified) || 0) > lastModifiedLocal;
}

function listenToFirebase() {
    if (!currentUser) return;
    if (unsubscribeSnapshot) unsubscribeSnapshot();
    unsubscribeSnapshot = onSnapshot(doc(db, "users", currentUser.uid), (docSnap) => {
        if (docSnap.exists()) {
            if (docSnap.metadata && docSnap.metadata.hasPendingWrites) return; // our own write echoing back
            const parsed = docSnap.data();
            const cloudModified = parsed.lastModified || 0;

            if (!hasInitialCloudSync || isNewCloudCopy(parsed)) {
                applyCloudPayload(parsed);
                setLastCloudRev(parsed.rev);
                lastModifiedLocal = Math.max(lastModifiedLocal, cloudModified);
                localStorage.setItem('hisab_last_modified', lastModifiedLocal.toString());
                hasInitialCloudSync = true;
                
                let legacyChanged = migrateLegacyTasks();
                let autoChanged = processAutomaticPenalties();
                if (runBudgetRepair()) legacyChanged = true;
                if (undoEmailScans()) legacyChanged = true;
                if (repairDhikrLogs()) legacyChanged = true;
                if (feedSwalathTasks()) legacyChanged = true;
                if (legacyChanged || autoChanged) {
                    saveData();
                } else {
                    saveDataLocallyOnly();
                    // The cloud copy is missing changes made here (both devices saved at once): send them up.
                    if (cloudNeedsOurChanges) { cloudNeedsOurChanges = false; syncDataToFirebase(); }
                }
                setSyncIndicator('synced', 'Synced');
                render();
                return; 
            }

            hasInitialCloudSync = true;
 
            let legacyChanged = migrateLegacyTasks();
            let autoChanged = processAutomaticPenalties(); 
            if (runBudgetRepair()) legacyChanged = true;
                if (undoEmailScans()) legacyChanged = true;
                if (repairDhikrLogs()) legacyChanged = true;
                if (feedSwalathTasks()) legacyChanged = true;
            
            if (legacyChanged || autoChanged) { saveData(); }
            else { saveDataLocallyOnly(); }
            setSyncIndicator('synced', 'Synced');
            render();
        } else { 
            hasInitialCloudSync = true;
            migrateLegacyTasks();
            processAutomaticPenalties();
            saveData(); 
            setSyncIndicator('synced', 'Synced');
        }
    }, (error) => {
        console.error("Firestore listener error:", error);
        setSyncIndicator('error', 'Sync Error', error);
    });
}

async function triggerCloudSyncNow(silent = false) {
    setSyncIndicator('synced', 'Syncing…');
    try {
        lastCloudError = null;
        const userRef = doc(db, "users", currentUser.uid);
        const snap = await getDoc(userRef);
        if (snap.exists()) {
            const cloudData = snap.data();
            if (isNewCloudCopy(cloudData)) {
                applyCloudPayload(cloudData);
                setLastCloudRev(cloudData.rev);
                lastModifiedLocal = Math.max(lastModifiedLocal, cloudData.lastModified || 0);
                if (runBudgetRepair() | undoEmailScans() | repairDhikrLogs() | feedSwalathTasks()) saveData(); else saveDataLocallyOnly();
                if (cloudNeedsOurChanges) { cloudNeedsOurChanges = false; syncDataToFirebase(); }
                render();
                setSyncIndicator('synced', 'Synced');
                if (typeof showToast === 'function') { if (!silent) showToast('Pulled latest cloud data!', '☁️'); }
                return;
            }
        }
        hasInitialCloudSync = true;
        await syncDataToFirebase();
        await syncFromGoogleSheets();
        setSyncIndicator('synced', 'Synced');
        if (!silent && typeof showToast === 'function') showToast('Cloud data synced successfully!', '☁️');
    } catch (e) {
        console.error("Manual sync failed:", e);
        setSyncIndicator('error', 'Sync Failed', e);
        if (!silent && typeof showToast === 'function') showToast('Sync failed: ' + (e.message || 'Check connection'), '⚠️');
    }
}

function showSyncDiagnostics(err) {
    if (!err) return;
    const errCode = err.code || '';
    const errMsg = err.message || String(err);

    let fixDetails = '';
    if (errCode.includes('permission-denied') || errMsg.includes('insufficient permissions')) {
        fixDetails = '<b>Reason:</b> Cloud Firestore rules are blocking access.<br><br>' +
                     '<b>Quick 30-Second Fix:</b><br>' +
                     '1. Open <a href="https://console.firebase.google.com" target="_blank" style="color:var(--primary); text-decoration:underline;">console.firebase.google.com</a><br>' +
                     '2. Click <b>hisab-1127d</b> ➡️ <b>Firestore Database</b> ➡️ <b>Rules</b><br>' +
                     '3. Paste this rule:<br>' +
                     '<div style="background:#14171d; padding:8px 10px; border-radius:8px; font-family:monospace; font-size:0.72rem; margin:8px 0; text-align:left; border:1px solid var(--border); color:#a8ff78; line-height:1.4;">' +
                     "rules_version = '2';<br>service cloud.firestore {<br>&nbsp;&nbsp;match /databases/{database}/documents {<br>&nbsp;&nbsp;&nbsp;&nbsp;match /users/{userId} {<br>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;allow read, write: if request.auth != null && request.auth.uid == userId;<br>&nbsp;&nbsp;&nbsp;&nbsp;}<br>&nbsp;&nbsp;}<br>}" +
                     '</div>' +
                     '4. Click <b>Publish</b> and tap Retry.';
    } else if (errCode.includes('unauthorized-domain') || errMsg.includes('unauthorized domain')) {
        fixDetails = '<b>Reason:</b> Domain <code>' + window.location.hostname + '</code> is not in Firebase authorized domains.<br><br>' +
                     '<b>Quick Fix:</b><br>' +
                     '1. Open <a href="https://console.firebase.google.com" target="_blank" style="color:var(--primary); text-decoration:underline;">Firebase Console</a><br>' +
                     '2. Go to <b>Authentication ➡️ Settings ➡️ Authorized Domains</b><br>' +
                     '3. Click <b>Add domain</b> and paste <code>' + window.location.hostname + '</code>.';
    } else {
        fixDetails = '<b>Details:</b> ' + (errCode ? '(' + errCode + ') ' : '') + errMsg + '<br><br>Check your internet connection or try syncing again.';
    }

    showConfirmSheet(
        fixDetails,
        { title: 'Cloud Sync Diagnostics', icon: '⚠️', okText: 'Retry Sync Now', cancelText: 'Close', danger: false }
    ).then(ok => {
        if (ok) triggerCloudSyncNow();
    });
}

async function manualCloudSync(silent = false) {
    if (!currentUser) {
        if (silent) return;
        showConfirmSheet(
            "<b>You are in Local (Offline) Mode.</b><br><br>All tasks and progress are safely saved on this device, but won't sync to your other devices until you sign in with Google.<br><br>Would you like to connect with Google now?",
            { title: 'Cloud Sync (Local Mode)', icon: '📴', okText: 'Sign In with Google', danger: false }
        ).then(ok => {
            if (ok) loginWithGoogle();
        });
        return;
    }

    lastCloudError = null;
    await triggerCloudSyncNow(silent);
}

function migrateLegacyTasks() {
    let needsSave = false;
    tasks.forEach(t => {
        if (!t.createdAt || isNaN(new Date(t.createdAt).getTime())) { t.createdAt = parseInt(t.id) || Date.now(); needsSave = true; }
        if (!t.legacyMigrated) {
            const periodsLeftToday = getPeriodsLeft(t.type || 'daily', Date.now());
            t.totalYearlyTarget = getPeriodsLeft(t.type || 'daily', t.createdAt) * (t.baseTarget || 1);
            t.currentTarget = periodsLeftToday * (t.baseTarget || 1);
            t.legacyMigrated = true;
            t.isCompleted = false;
            needsSave = true;
        }
    });
    return needsSave;
}

// ==========================================
// FIXED MORNING MISSED TASKS & PENALTY ENGINE
// Strictly checks up to YESTERDAY (never marks today's pending tasks as missed!)
// ==========================================
function processAutomaticPenalties() {
    if (!hasInitialCloudSync) return false;

    let needsSave = false;
    let totalPenaltyAdded = 0;
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const yesterdayDate = new Date(todayStart - 86400000);
    const yesterdayKey = toDateKey(yesterdayDate);
    let yesterdayMissedTitles = [];

    tasks.forEach(t => {
        if (t.type === 'daily' && (t.isMaxOnceDaily || (t.donationPenalty && t.donationPenalty > 0))) {
            const createdStart = new Date(t.createdAt || Date.now());
            createdStart.setHours(0, 0, 0, 0);

            if (!t.lastEvaluatedDateKey) {
                if (t.penaltyCheckDate) {
                    const parsedOld = new Date(t.penaltyCheckDate);
                    parsedOld.setHours(0, 0, 0, 0);
                    const initDate = new Date(Math.min(parsedOld.getTime(), todayStart) - 86400000);
                    t.lastEvaluatedDateKey = toDateKey(Math.max(createdStart.getTime() - 86400000, initDate.getTime()));
                } else {
                    t.lastEvaluatedDateKey = toDateKey(new Date(todayStart - 86400000));
                }
                needsSave = true;
            }

            let cursor = getDayBounds(t.lastEvaluatedDateKey).start + 86400000;
            while (cursor < todayStart) {
                const checkKey = toDateKey(cursor);
                const { start, noon } = getDayBounds(checkKey);

                const checkDayOfWeek = new Date(cursor).getDay();
                const isActiveDay = Core.isActiveOnDate(t, checkKey, checkDayOfWeek);
                if (start >= createdStart.getTime() && isActiveDay) {
                    const doneLogs = activityHistory.filter(h =>
                        h.taskId === t.id &&
                        h.actionType === 'complete' &&
                        isLogOnDateKey(h, checkKey)
                    );
                    const amountDone = doneLogs.reduce((s, h) => s + (h.amount || 1), 0);
                    const alreadyMarkedMissed = activityHistory.some(h =>
                        h.taskId === t.id &&
                        h.actionType === 'missed' &&
                        isLogOnDateKey(h, checkKey)
                    );

                    if (amountDone < (t.baseTarget || 1) && !alreadyMarkedMissed) {
                        let dayPenalty = 0;
                        let strictPenaltyTriggered = false;
                        let addedPenalty = 0;
                        let coveredSurplus = 0;

                        if (t.isMaxOnceDaily) {
                            t.missedCount = (t.missedCount || 0) + 1;
                            if (t.missedCount >= 5) {
                                dayPenalty += 50;
                                strictPenaltyTriggered = true;
                                t.missedCount = 0;
                            }
                        }
                        if (t.donationPenalty > 0) {
                            dayPenalty += t.donationPenalty;
                        }

                        if (dayPenalty > 0) {
                            const res = applyPenalty(dayPenalty);
                            addedPenalty = res.addedToPending;
                            coveredSurplus = res.coveredBySurplus;
                            totalPenaltyAdded += dayPenalty;
                        }

                        const missedLog = {
                            id: (Date.now() + Math.floor(Math.random() * 1000)).toString(),
                            taskId: t.id,
                            category: 'tasks',
                            taskType: t.type,
                            timestamp: noon,
                            missedDateKey: checkKey,
                            strict50Applied: strictPenaltyTriggered,
                            title: `Missed (${checkKey}): ${t.title}`,
                            actionType: 'missed',
                            amount: t.baseTarget || 1,
                            donationAdded: addedPenalty,
                            coveredBySurplus: coveredSurplus
                        };
                        activityHistory.push(missedLog);
                        syncToGoogleSheets(missedLog);

                        t.currentTarget = Math.max(0, (t.currentTarget || 0) - (t.baseTarget || 1));
                        if (t.currentTarget <= 0) t.isCompleted = true;

                        if (checkKey === yesterdayKey) {
                            yesterdayMissedTitles.push(`${t.title}${dayPenalty > 0 ? ` (₹${dayPenalty})` : ''}`);
                        }
                        needsSave = true;
                    } else if (amountDone >= (t.baseTarget || 1)) {
                        if (t.isMaxOnceDaily) t.missedCount = 0;
                    }
                }

                t.lastEvaluatedDateKey = checkKey;
                t.penaltyCheckDate = new Date(todayStart).toDateString();
                needsSave = true;
                cursor += 86400000;
            }
        }
    });

    renderMorningMissedBanner(yesterdayKey, yesterdayMissedTitles, totalPenaltyAdded);
    return needsSave;
}

function renderMorningMissedBanner(yesterdayKey, newMissedList = [], penaltyAdded = 0) {
    const banner = document.getElementById('yesterday-recap-banner') || document.getElementById('morning-missed-banner');
    if (!banner) return;

    const yesterdayMissedLogs = activityHistory.filter(h =>
        h.category === 'tasks' &&
        h.actionType === 'missed' &&
        isLogOnDateKey(h, yesterdayKey)
    );

    if (yesterdayMissedLogs.length === 0) {
        banner.style.display = 'none';
        return;
    }

    const itemsHtml = yesterdayMissedLogs.map(log => {
        const task = tasks.find(t => t.id === log.taskId);
        const taskName = task ? task.title : log.title.replace(/^Missed.*?:\s*/, '');
        const pen = (log.donationAdded || 0) + (log.coveredBySurplus || 0);
        return `<div style="display:flex; align-items:center; justify-content:space-between; gap:10px; padding:8px 0; border-top:1px solid var(--border);">
            <div style="min-width:0;"><b>${escapeHTML(taskName)}</b>${pen > 0 ? ` <span style="color:var(--amber); font-size:12.5px;">₹${pen} penalty</span>` : ''}</div>
            ${task ? `<button class="btn-sm" onclick="openTask30DayModal('${task.id}', '${yesterdayKey}')">Complete late</button>` : ''}
        </div>`;
    }).join('');

    if (sessionStorage.getItem('hisab_hide_recap_' + yesterdayKey)) { banner.style.display = 'none'; return; }
    banner.style.display = 'block';
    banner.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; margin-bottom:6px;">
            <div style="font-weight:750; color:var(--red); font-size:14px;">Missed yesterday</div>
            <button class="btn-icon" onclick="sessionStorage.setItem('hisab_hide_recap_${yesterdayKey}', '1'); this.closest('.yesterday-recap-banner').style.display='none'" aria-label="Dismiss">${svgIcon('x', 'icon icon-sm')}</button>
        </div>
        <div style="font-size:14px;">${itemsHtml}</div>
        <div class="muted" style="font-size:12px; margin-top:6px;">Did it but forgot to log? Tap "Complete late" — any penalty is refunded.</div>
    `;

    if (newMissedList.length > 0 && "Notification" in window && Notification.permission === "granted") {
        const notifKey = `hisab_morning_notif_${yesterdayKey}`;
        if (!localStorage.getItem(notifKey)) {
            new Notification(`Hisab: Yesterday's Missed Tasks (${yesterdayKey})`, {
                body: `Missed yesterday: ${newMissedList.join(', ')}. Tap to review or fulfill retroactively.`,
                icon: "icons/icon-192.png"
            });
            localStorage.setItem(notifKey, '1');
        }
    }
}

function saveDataLocallyOnly() { 
    localStorage.setItem('hisab_tasks', JSON.stringify(tasks)); localStorage.setItem('hisab_history', JSON.stringify(activityHistory)); localStorage.setItem('hisab_bad_habits', JSON.stringify(badHabits)); localStorage.setItem('hisab_good_habits', JSON.stringify(goodHabits)); localStorage.setItem('hisab_bonus_points', bonusPoints.toString()); localStorage.setItem('hisab_charity', JSON.stringify(charityData)); localStorage.setItem('hisab_deen', JSON.stringify(deenData)); localStorage.setItem('hisab_budget', JSON.stringify(budgetData)); localStorage.setItem('hisab_backlog', JSON.stringify(backlogData));
    localStorage.setItem('hisab_archived_tasks', JSON.stringify(archivedTasks));
    localStorage.setItem('hisab_journal', JSON.stringify(journalData));
    localStorage.setItem('hisab_weekly_goal', JSON.stringify(weeklyGoalData));
    localStorage.setItem('hisab_deleted_ids', JSON.stringify(deletedIds));
    localStorage.setItem('hisab_extra', JSON.stringify(extraData));
    localStorage.setItem('hisab_reader', JSON.stringify(readerData));
}

function sanitizeForFirestore(val) {
    if (val === undefined) return null;
    if (val === null || typeof val !== 'object') return val;
    if (Array.isArray(val)) {
        return val.filter(item => item !== undefined).map(item => sanitizeForFirestore(item));
    }
    const clean = {};
    for (const key of Object.keys(val)) {
        const item = val[key];
        if (item !== undefined) {
            clean[key] = sanitizeForFirestore(item);
        }
    }
    return clean;
}

let syncRunning = false, syncAgain = false;
async function syncDataToFirebase() {
    if (!currentUser) return;
    if (syncRunning) { syncAgain = true; return; }
    syncRunning = true;
    try { do { syncAgain = false; await syncDataToFirebaseOnce(); } while (syncAgain); }
    finally { syncRunning = false; }
}
async function syncDataToFirebaseOnce() {
    if (currentUser) {
        try {
            setSyncIndicator('synced', 'Saving…');
            const userRef = doc(db, 'users', currentUser.uid);
            // Read first: if the other device saved since we last looked, fold its tasks/habits in
            // so this write doesn't erase them.
            try {
                const snap = await getDoc(userRef);
                if (snap && snap.exists && snap.exists()) {
                    const cd = snap.data();
                    if (cd && isNewCloudCopy(cd)) { mergeCloudCollections(cd); resetSyncShadow(); saveDataLocallyOnly(); }
                }
            } catch (e) { /* offline: write what we have */ }
            const rev = newSyncRev();
            const rawPayload = {
                tasks,
                history: activityHistory,
                badHabits,
                goodHabits,
                bonusPoints,
                charity: charityData,
                deen: deenData,
                budget: budgetData,
                backlog: backlogData,
                archivedTasks,
                journal: journalData,
                weeklyGoal: weeklyGoalData,
                deletedIds,
                extra: extraData,
                reader: readerData,
                settings: collectSettings(),
                lastModified: lastModifiedLocal,
                rev
            };
            const cleanPayload = sanitizeForFirestore(rawPayload);
            setLastCloudRev(rev);
            await setDoc(userRef, cleanPayload);
            lastCloudError = null;
            localStorage.removeItem('hisab_unsynced');
            setSyncIndicator('synced', 'Synced');
        } catch(e) {
            console.error('Firebase sync failed', e);
            setSyncIndicator('error', 'Sync Error', e);
        }
    }
}

function saveData() { stampChanges(); if (currentUser) localStorage.setItem('hisab_unsynced', '1'); lastModifiedLocal = Date.now(); localStorage.setItem('hisab_last_modified', lastModifiedLocal.toString()); saveDataLocallyOnly(); syncDataToFirebase(); scheduleSealCheck(); }

// ==========================================
// VISUAL EFFECTS ENGINE
// ==========================================
// Achievements are struck in lamp gold as an eight-pointed seal (khatam);
// setbacks are an ink star that splits. No emoji, no confetti storms.
const KHATAM_D = 'M52 8 L64.89 20.89 L83.11 20.89 L83.11 39.11 L96 52 L83.11 64.89 L83.11 83.11 L64.89 83.11 L52 96 L39.11 83.11 L20.89 83.11 L20.89 64.89 L8 52 L20.89 39.11 L20.89 20.89 L39.11 20.89 Z';
window._tap = { x: window.innerWidth / 2, y: window.innerHeight / 2, t: 0 };
document.addEventListener('pointerdown', e => { window._tap = { x: e.clientX, y: e.clientY, t: Date.now() }; }, { capture: true, passive: true });
const recentTap = (ms = 5000) => Date.now() - (window._tap.t || 0) < ms;
const reduceMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const sealIcon = (cls = '') => `<svg class="seal-ic ${cls}" viewBox="0 0 104 104" aria-hidden="true"><path d="${KHATAM_D}"/></svg>`;

function sealBurst(kind = 'gain', x, y) {
    if (reduceMotion()) return;
    if (x == null || y == null) {
        if (recentTap(2500)) ({ x, y } = window._tap);
        else { x = window.innerWidth / 2; y = window.innerHeight * 0.4; }
    }
    const el = document.createElement('div');
    el.className = 'seal-burst ' + kind;
    el.style.left = x + 'px'; el.style.top = y + 'px';
    el.innerHTML = kind === 'gain'
        ? `<svg class="sb-star" viewBox="0 0 104 104"><path d="${KHATAM_D}"/></svg>` + Array.from({ length: 8 }, (_, i) => `<i style="--a:${i * 45}deg"></i>`).join('')
        : `<svg class="sb-half l" viewBox="0 0 104 104"><path d="${KHATAM_D}"/></svg><svg class="sb-half r" viewBox="0 0 104 104"><path d="${KHATAM_D}"/></svg>`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1100);
}

function triggerSadEffect(event) {
    const btn = event && event.target && event.target.closest ? event.target.closest('.agenda-item, .task-card, .habit-card, .card, button') : null;
    if (btn && !reduceMotion()) { btn.classList.add('setback-sway'); setTimeout(() => btn.classList.remove('setback-sway'), 450); }
    sealBurst('loss', event?.clientX || undefined, event?.clientY || undefined);
    if (navigator.vibrate) navigator.vibrate([30, 60, 30]);
}

function triggerHappyEffect(event) {
    sealBurst('gain', event?.clientX || undefined, event?.clientY || undefined);
}

// ---------- Streak runs ----------
function dayRun(itemId, actionType) {
    const set = new Set(activityHistory.filter(h => h.taskId === itemId && h.actionType === actionType)
        .map(h => h.fulfilledDateKey || h.habitDateKey || toDateKey(h.timestamp)));
    const now = new Date();
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (!set.has(toDateKey(d))) d.setDate(d.getDate() - 1); // today still open: count up to yesterday
    let n = 0;
    while (n < 2000 && set.has(toDateKey(d))) { n++; d.setDate(d.getDate() - 1); }
    return n;
}
function cleanRun(habit) {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    let start = parseInt(habit.createdAt || habit.id) || today;
    start = new Date(new Date(start).getFullYear(), new Date(start).getMonth(), new Date(start).getDate()).getTime();
    activityHistory.forEach(h => {
        if (h.taskId !== habit.id || h.actionType !== 'bad') return;
        const k = h.habitDateKey || toDateKey(h.timestamp);
        const b = getDayBounds(k);
        const after = (b && b.start != null ? b.start : new Date(h.timestamp).setHours(0, 0, 0, 0)) + 86400000;
        if (after > start) start = after;
    });
    return Math.max(0, Math.round((today - start) / 86400000));
}

// ---------- Seals (milestones) ----------
const STREAK_STEPS = [7, 21, 40, 100, 365];
const CLEAN_STEPS = [7, 40, 100, 365];
const SWALATH_STEPS = [1000, 10000, 100000, 1000000];

function sealCandidates() {
    const earned = [], next = [];
    const consider = (kind, item, run, steps) => {
        steps.forEach(n => { if (run >= n) earned.push({ id: `${kind}:${item.id}:${n}`, kind, n, title: item.title }); });
        const nx = steps.find(n => run < n);
        if (nx && run > 0) next.push({ kind, n: nx, run, title: item.title });
    };
    (tasks || []).filter(t => t.type === 'daily' && !t.archived).forEach(t => consider('task', t, dayRun(t.id, 'complete'), STREAK_STEPS));
    (goodHabits || []).forEach(h => consider('good', h, dayRun(h.id, 'good'), STREAK_STEPS));
    (badHabits || []).forEach(h => consider('clean', h, cleanRun(h), CLEAN_STEPS));
    const khatm = deenData?.quranStats?.totalKhatm || 0;
    for (let n = 1; n <= khatm; n++) earned.push({ id: `khatm:${n}`, kind: 'khatm', n, title: 'Quran' });
    const sw = deenData?.swalathStats?.total || 0;
    SWALATH_STEPS.forEach(n => { if (sw >= n) earned.push({ id: `swalath:${n}`, kind: 'swalath', n, title: 'Swalath' }); });
    playSealCandidates(consider, earned);
    next.sort((a, b) => (a.n - a.run) - (b.n - b.run) || b.run - a.run);
    return { earned, next };
}

function loadSeals() { try { return JSON.parse(localStorage.getItem('hisab_seals') || 'null'); } catch (e) { return null; } }
function sealCopy(s) {
    const fmt = n => n >= 1000 ? (n / 1000).toLocaleString() + 'k' : String(n);
    switch (s.kind) {
        case 'clean': return { num: s.n, unit: 'clean days', head: s.title, line: `${s.n} days without a slip.` };
        case 'khatm': return { num: s.n, unit: s.n === 1 ? 'khatm' : 'khatms', head: 'Quran', line: s.n === 1 ? 'Your first full recitation is complete.' : `Full recitation number ${s.n} is complete.` };
        case 'cwclean': return { num: s.n, unit: s.n === 1 ? 'crossword' : 'crosswords', head: 'News crossword', line: s.n === 1 ? 'Your first crossword solved without a single reveal.' : `${s.n} crosswords solved without a reveal.` };
        case 'swalath': return { num: fmt(s.n), unit: 'swalath', head: 'Swalath', line: `Your lifetime count passed ${s.n.toLocaleString()}.` };
        default: return { num: s.n, unit: 'days', head: s.title, line: `${s.n} days in a row, without a gap.` };
    }
}

let _sealTimer = null;
function scheduleSealCheck() { clearTimeout(_sealTimer); _sealTimer = setTimeout(checkSeals, 350); }
function checkSeals() {
    const { earned } = sealCandidates();
    let store = loadSeals();
    const first = !store;
    store = store || {};
    const fresh = earned.filter(s => !store[s.id]);
    fresh.forEach(s => { store[s.id] = { ...s, t: Date.now() }; });
    if (fresh.length || first) localStorage.setItem('hisab_seals', JSON.stringify(store));
    // Only celebrate what the person just did; seals that arrive with a sync are filed quietly.
    if (!first && fresh.length && fresh.length <= 3 && recentTap()) {
        fresh.sort((a, b) => b.n - a.n);
        showSealMoment(fresh[0], fresh.length - 1);
    }
    if (fresh.length) renderSealStrip();
}

function showSealMoment(seal, more = 0) {
    document.querySelector('.seal-moment')?.remove();
    const c = sealCopy(seal);
    const wrap = document.createElement('div');
    wrap.className = 'seal-moment';
    wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true'); wrap.setAttribute('aria-labelledby', 'seal-moment-title');
    wrap.innerHTML = `
        <div class="seal-card">
            <div class="seal-medal">
                <svg viewBox="0 0 104 104" aria-hidden="true">
                    <path class="sm-bloom" d="${KHATAM_D}"/>
                    <path class="sm-line" d="${KHATAM_D}" pathLength="100"/>
                    <circle class="sm-ring" cx="52" cy="52" r="29" pathLength="100"/>
                </svg>
                ${Array.from({ length: 8 }, (_, i) => `<i style="--a:${i * 45 + 22.5}deg"></i>`).join('')}
                <div class="sm-num"><b>${escapeHTML(String(c.num))}</b><span>${escapeHTML(c.unit)}</span></div>
            </div>
            <h3 id="seal-moment-title">${escapeHTML(c.head)}</h3>
            <p>${escapeHTML(c.line)}</p>
            ${more > 0 ? `<p class="sm-more">${more} more seal${more > 1 ? 's' : ''} earned with this.</p>` : ''}
            <button class="btn" type="button">Keep going</button>
        </div>`;
    const close = () => { wrap.classList.add('out'); setTimeout(() => wrap.remove(), 220); document.removeEventListener('keydown', onKey); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('button')) close(); });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(wrap);
    wrap.querySelector('button').focus({ preventScroll: true });
    if (navigator.vibrate) navigator.vibrate([15, 40, 15, 40, 60]);
}
window.showSealMoment = showSealMoment;
window.showSealById = id => { const s = (loadSeals() || {})[id]; if (s) showSealMoment(s); };

function renderSealStrip() {
    const host = document.getElementById('dash-seals');
    if (!host) return;
    const store = loadSeals() || {};
    const earned = Object.values(store).sort((a, b) => (b.t || 0) - (a.t || 0));
    const { next } = sealCandidates();
    const wk = Date.now() - 7 * 86400000;
    const setbacks = activityHistory.filter(h => h.timestamp >= wk && (h.actionType === 'missed' || h.actionType === 'bad'));
    const owed = setbacks.reduce((s, h) => s + (h.donationAdded || 0) + (h.coveredBySurplus || 0), 0);
    if (!earned.length && !next.length && !setbacks.length) { host.innerHTML = ''; host.hidden = true; return; }
    host.hidden = false;
    const medals = earned.slice(0, 5).map(s => {
        const c = sealCopy(s);
        const label = `${c.head}: ${c.num} ${c.unit}`;
        return `<button class="seal-chip" type="button" title="${escapeHTML(label)}" aria-label="${escapeHTML(label)}" data-seal="${escapeHTML(s.id)}" onclick="showSealById(this.dataset.seal)">${sealIcon()}<b>${escapeHTML(String(c.num))}</b></button>`;
    }).join('');
    let nextHtml = '';
    if (next.length) {
        const n = next[0], left = n.n - n.run;
        const what = n.kind === 'clean' ? `a ${n.n}-day clean seal for ${n.title}` : `a ${n.n}-day seal for ${n.title}`;
        nextHtml = `<div class="seal-next"><span class="seal-progress" style="--p:${Math.round(n.run / n.n * 100)}">${sealIcon('track')}${sealIcon('fill')}</span><span>${left} ${left === 1 ? 'day' : 'days'} to ${escapeHTML(what)}</span></div>`;
    } else if (!earned.length) {
        nextHtml = `<div class="seal-next"><span class="seal-progress" style="--p:0">${sealIcon('track')}</span><span>Keep any daily task 7 days in a row to earn your first seal</span></div>`;
    }
    const setbackHtml = setbacks.length
        ? `<button class="seal-setbacks" type="button" onclick="openHistory('all')">${sealIcon('cracked')}<span>${setbacks.length} ${setbacks.length === 1 ? 'setback' : 'setbacks'} this week${owed ? `, ₹${owed.toLocaleString()} to charity` : ''}</span></button>`
        : '';
    host.innerHTML = `${medals ? `<div class="seal-row" aria-label="Seals earned">${medals}</div>` : ''}${nextHtml}${setbackHtml}`;
}
window.renderSealStrip = renderSealStrip;

function maybeSealDay(pct, totalGoals, todayKey) {
    if (!(pct >= 100 && totalGoals > 0)) return;
    if (localStorage.getItem('hisab_day_sealed') === todayKey) return;
    localStorage.setItem('hisab_day_sealed', todayKey);
    if (!recentTap()) return;
    const star = document.querySelector('.hero-star');
    if (star && !reduceMotion()) {
        star.classList.remove('sealing'); void star.offsetWidth; star.classList.add('sealing');
        setTimeout(() => star.classList.remove('sealing'), 1400);
        const r = star.getBoundingClientRect();
        setTimeout(() => sealBurst('gain', r.left + r.width / 2, r.top + r.height / 2), 250);
    }
    showToast('Day sealed. Every goal is done.', sealIcon(), 'gain');
}

// ==========================================
// CHARITY & SURPLUS WALLET LOGIC
// ==========================================
function applyPenalty(penaltyAmount) {
    let remainingPenalty = penaltyAmount;
    let coveredBySurplus = 0;
    if ((charityData.surplus || 0) > 0) {
        if (charityData.surplus >= remainingPenalty) {
            charityData.surplus -= remainingPenalty;
            coveredBySurplus = remainingPenalty;
            remainingPenalty = 0;
        } else {
            coveredBySurplus = charityData.surplus;
            remainingPenalty -= charityData.surplus;
            charityData.surplus = 0;
        }
    }
    if (remainingPenalty > 0) {
        charityData.pending += remainingPenalty;
    }
    return { addedToPending: remainingPenalty, coveredBySurplus };
}

function refundPenaltyFromLog(missedLog) {
    if (!missedLog) return 0;
    let totalRefunded = 0;
    if (missedLog.donationAdded && missedLog.donationAdded > 0) {
        charityData.pending = Math.max(0, charityData.pending - missedLog.donationAdded);
        totalRefunded += missedLog.donationAdded;
    }
    if (missedLog.coveredBySurplus && missedLog.coveredBySurplus > 0) {
        charityData.surplus = (charityData.surplus || 0) + missedLog.coveredBySurplus;
        totalRefunded += missedLog.coveredBySurplus;
    }
    return totalRefunded;
}

function payDonation() {
    const input = document.getElementById('donation-pay-amount');
    const amount = parseFloat(input.value) || 0;
    if (amount <= 0) { showToast('Enter the amount you paid', '💸'); input.focus(); return; }
    charityData.pending -= amount;
    if (charityData.pending < 0) charityData.pending = 0;
    charityData.paid += amount;
 input.value = '';
    showToast(`Recorded ₹${amount.toLocaleString()} paid — may Allah accept it`, '🤲');
    saveData(); 
    if (document.getElementById('tab-dashboard').classList.contains('active')) updateDashboard();
    sealBurst('gain');
}

function deductFromSurplus() {
    if ((charityData.surplus || 0) <= 0 || (charityData.pending || 0) <= 0) return;
    const toCover = Math.min(charityData.surplus, charityData.pending);
    charityData.surplus -= toCover;
    charityData.pending -= toCover;
    charityData.paid = (charityData.paid || 0) + toCover;
    saveData();
    if (document.getElementById('tab-dashboard')?.classList.contains('active')) updateDashboard();
    sealBurst('gain');
    showToast('Deducted ₹' + toCover.toLocaleString() + ' penalty using Surplus Wallet!', '✨');
}

// ==========================================
// TASKS & SPIRITUAL AUTOMATION ENGINE
// ==========================================
function applyDeenAutomation(taskTitle, amountDelta) {
    const tName = (taskTitle || '').toLowerCase();
    if (!deenData.quranStats) deenData.quranStats = { totalHizb: 0, totalJuz: 0, totalKhatm: 0 };
    if (!deenData.swalathStats) deenData.swalathStats = { total: 0 };
    const juzBefore = Math.floor((deenData.quranStats.totalHizb || 0) / 2);

    if (tName.includes('hizb')) {
        deenData.quranStats.totalHizb = Math.max(0, (deenData.quranStats.totalHizb || 0) + amountDelta);
        deenData.quranStats.totalJuz = Math.floor(deenData.quranStats.totalHizb / 2);
        deenData.quranStats.totalKhatm = Math.floor(deenData.quranStats.totalHizb / 60);
    }
    // A task logged elsewhere as "Juz" counts in Hizb-equivalent terms (1 Juz = 2 Hizb) so it
    // feeds the same Hizb/Juz/Khatm totals shown on the Deen tab, instead of being a separate silo.
    else if (tName.includes('juz') || tName.includes('khatm')) {
        deenData.quranStats.totalHizb = Math.max(0, (deenData.quranStats.totalHizb || 0) + amountDelta * 2);
        deenData.quranStats.totalJuz = Math.floor(deenData.quranStats.totalHizb / 2);
        deenData.quranStats.totalKhatm = Math.floor(deenData.quranStats.totalHizb / 60);
    }
    if (SWALATH_RE.test(taskTitle || '')) {
        deenData.swalathStats.total = Math.max(0, (deenData.swalathStats.total || 0) + amountDelta);
    }
    if (amountDelta > 0) noteJuzProgress(juzBefore);
}

function resetSwalathCounter() {
    if (!confirm("Start the Swalath counter afresh from 0? This only resets the total shown here — past logs stay in your history.")) return;
    if (!deenData.swalathStats) deenData.swalathStats = { total: 0 };
    deenData.swalathStats.total = 0;
    deenData.counterResets = { ...(deenData.counterResets || {}), swalath: Date.now() };
    saveData(); renderDeen();
    showToast('Swalath counter reset to 0', '🔄');
}

function resetHizbCounter() {
    if (!confirm("Start the Quran progress counter (Hizb / Juz / Khatm) afresh from 0? This only resets the totals shown here — past logs stay in your history.")) return;
    deenData.quranStats = { totalHizb: 0, totalJuz: 0, totalKhatm: 0 };
    deenData.counterResets = { ...(deenData.counterResets || {}), hizb: Date.now() };
    saveData(); renderDeen();
    showToast('Quran progress reset to 0', '🔄');
}

function resetDhikrProgress(index) {
    const d = deenData.dhikr[index]; if (!d) return;
    if (!confirm(`Start "${d.name}" afresh from 0? Its target and intention stay the same — only the count resets.`)) return;
    d.current = 0; d.completed = false;
    saveData(); renderDeen();
    showToast(`"${d.name}" reset to 0`, '🔄');
}

function getPeriodsLeft(type, dateObj) {
    const now = new Date(); const currentYear = now.getFullYear(); let start = new Date(dateObj);
    if (isNaN(start.getTime())) start = new Date(); 
    if (start.getFullYear() < currentYear) { start = new Date(currentYear, 0, 1); }
    start.setHours(0, 0, 0, 0); const eoy = new Date(currentYear, 11, 31, 23, 59, 59); const msPerDay = 1000 * 60 * 60 * 24; const daysLeft = Math.round((eoy.getTime() - start.getTime()) / msPerDay) + 1; 
    if (type === 'daily') return daysLeft; if (type === 'weekly') return Math.ceil(daysLeft / 7); if (type === 'monthly') return (12 - start.getMonth()); return 1; 
}


// ==========================================
// TASK TAG & RECURRENCE ENGINE
// ==========================================
let currentEditingTags = [];
const TAG_ICONS = { health: '💪', study: '📚', deen: '🕌', finance: '💰', personal: '🌟' };

function toggleTaskTag(tag, btnEl) {
    const idx = currentEditingTags.indexOf(tag);
    if (idx === -1) {
        currentEditingTags.push(tag);
        if (btnEl) btnEl.classList.add('selected');
    } else {
        currentEditingTags.splice(idx, 1);
        if (btnEl) btnEl.classList.remove('selected');
    }
}

function resetTagSelector(tags = []) {
    currentEditingTags = [...tags];
    document.querySelectorAll('.tag-btn').forEach(btn => {
        btn.classList.toggle('selected', currentEditingTags.includes(btn.dataset.tag));
    });
}

function renderTaskTags(tags = []) {
    if (!tags || tags.length === 0) return '';
    return tags.map(tag => `<span class="tag-chip tag-${tag}">${TAG_ICONS[tag] || ''} ${tag}</span>`).join('');
}

function toggleActiveDaysSelector() {
    const typeEl = document.getElementById('task-type');
    const selectorEl = document.getElementById('active-days-selector');
    if (selectorEl) {
        selectorEl.style.display = typeEl?.value === 'daily-custom' ? 'block' : 'none';
    }
    const flexEl = document.getElementById('flex-recur-selector');
    if (flexEl) {
        flexEl.style.display = typeEl?.value === 'daily-flex' ? 'block' : 'none';
        if (typeEl?.value === 'daily-flex') { toggleRecurFields(); const a = document.getElementById('recur-anchor'); if (a && !a.value) a.value = toDateKey(Date.now()); }
    }
    const dueRow = document.getElementById('due-date-row');
    if (dueRow) dueRow.style.display = typeEl?.value === 'once' ? 'block' : 'none';
}

function getActiveDays() {
    return [...document.querySelectorAll('.day-toggle:checked')].map(cb => parseInt(cb.value));
}

function setActiveDays(days = []) {
    document.querySelectorAll('.day-toggle').forEach(cb => {
        cb.checked = days.includes(parseInt(cb.value));
    });
}

function saveTask() { 
    const id = document.getElementById('task-id').value;
    const title = document.getElementById('task-title').value.trim();
    const rawType = document.getElementById('task-type').value;
    const type = (rawType === 'daily-custom' || rawType === 'daily-flex') ? 'daily' : rawType;
    const activeDays = rawType === 'daily-custom' ? getActiveDays() : null;
    const recur = rawType === 'daily-flex' ? readRecurFromForm() : null;
    const baseTarget = parseFloat(document.getElementById('task-base-target').value) || 1;
    const donationPenalty = parseFloat(document.getElementById('task-donation').value) || 0;
    const reminderTime = document.getElementById('task-reminder-time').value;
    const isMaxOnceDaily = document.getElementById('task-is-max-once').checked;
 const tags = [...currentEditingTags];
    const dueDate = rawType === 'once' ? (document.getElementById('task-due-date')?.value || '') : '';
    const prayerAnchor = readPrayerAnchorFromForm();
    
    if (!title) { showToast('Please enter a task name', '✏️'); document.getElementById('task-title')?.focus(); return; }
    if (rawType === 'daily-custom' && activeDays.length === 0) { showToast('Pick at least one day', '📅'); return; }
    if (id) { 
        const task = tasks.find(t => t.id === id);
        task.title = title;
        task.reminderTime = reminderTime;
        task.donationPenalty = donationPenalty;
        task.isMaxOnceDaily = isMaxOnceDaily;
        task.tags = tags;
        task.activeDays = activeDays;
        task.recur = recur;
        task.dueDate = dueDate;
        task.prayerAnchor = prayerAnchor;
        if (prayerAnchor) task.reminderTime = '';
        task.lastNotified = null;
        const creationTime = task.createdAt || Date.now();
        const newPeriodsLeft = getPeriodsLeft(type, creationTime);
        const newTotalYearly = newPeriodsLeft * baseTarget;
        const targetDiff = newTotalYearly - (task.totalYearlyTarget || 0);
        task.type = type;
        task.baseTarget = baseTarget;
        task.totalYearlyTarget = newTotalYearly;
        task.currentTarget = Math.max(0, (task.currentTarget || 0) + targetDiff);
        task.isCompleted = task.currentTarget <= 0;
    } else { 
        const creationTime = Date.now();
        const periodsLeft = getPeriodsLeft(type, creationTime);
        const totalYearlyTarget = periodsLeft * baseTarget;
        const yesterdayKey = toDateKey(new Date(Date.now() - 86400000));
        tasks.push({
            id: creationTime.toString(),
            createdAt: creationTime,
            title,
            type,
            activeDays,
            recur,
            dueDate,
            prayerAnchor,
            subtasks: [],
            tags,
            baseTarget,
            totalYearlyTarget,
            currentTarget: totalYearlyTarget,
            reminderTime: prayerAnchor ? '' : reminderTime,
            donationPenalty,
            isMaxOnceDaily,
            missedCount: 0,
            sortOrder: tasks.length,
            penaltyCheckDate: new Date().toDateString(),
            lastEvaluatedDateKey: yesterdayKey,
            isCompleted: false,
            legacyMigrated: true
        }); 
    } 
    const wasEdit = !!id;
    if (prayerAnchor) ensurePrayerTimes();
    cancelEdit();
    closeModal('task-modal');
    saveData();
    render(); 
    showToast(wasEdit ? 'Task updated' : 'Task added', '✅');
}

function editTask(id) { 
    const task = tasks.find(t => t.id === id); if (!task) return; 
    document.getElementById('form-title').innerText = 'Edit task';
    const dueEl = document.getElementById('task-due-date'); if (dueEl) dueEl.value = task.dueDate || '';
    writePrayerAnchorToForm(task.prayerAnchor || null);
    document.getElementById('btn-save-task').innerText = 'Save changes';
    document.getElementById('btn-cancel-edit').style.display = 'inline-block'; 
    document.getElementById('task-id').value = task.id;
    document.getElementById('task-title').value = task.title;
    const typeSelect = document.getElementById('task-type');
    if (task.recur && task.recur.kind) {
        if (typeSelect) typeSelect.value = 'daily-flex';
        writeRecurToForm(task.recur);
        toggleActiveDaysSelector();
        setActiveDays([]);
    } else if (task.activeDays && task.activeDays.length > 0) {
        if (typeSelect) typeSelect.value = 'daily-custom';
        toggleActiveDaysSelector();
        setActiveDays(task.activeDays);
    } else {
        if (typeSelect) typeSelect.value = task.type || 'daily';
        toggleActiveDaysSelector();
        setActiveDays([]);
    }
    document.getElementById('task-base-target').value = task.baseTarget; 
    document.getElementById('task-donation').value = task.donationPenalty || '';
    document.getElementById('task-reminder-time').value = task.reminderTime || '';
    document.getElementById('task-is-max-once').checked = task.isMaxOnceDaily || false; 
    resetTagSelector(task.tags || []);
    openModal('task-modal');
}

function cancelEdit() { 
    document.getElementById('form-title').innerText = 'New task';
    document.getElementById('btn-save-task').innerText = 'Save task';
    const dueEl = document.getElementById('task-due-date'); if (dueEl) dueEl.value = '';
    writePrayerAnchorToForm(null);
    document.getElementById('btn-cancel-edit').style.display = 'none'; 
    document.getElementById('task-id').value = '';
    document.getElementById('task-title').value = '';
    const typeSelect = document.getElementById('task-type');
    if (typeSelect) typeSelect.value = 'daily';
    toggleActiveDaysSelector();
    setActiveDays([]);
    document.getElementById('task-base-target').value = '';
    document.getElementById('task-donation').value = '';
    document.getElementById('task-reminder-time').value = '';
    document.getElementById('task-is-max-once').checked = false;
    resetTagSelector([]);
}


// ==========================================
// CUSTOM CONFIRM SHEET (replaces native confirm)
// ==========================================
let _confirmResolve = null;
function showConfirmSheet(message, options = {}) {
    return new Promise(resolve => {
        _confirmResolve = resolve;
        const sheet = document.getElementById('confirm-sheet');
        if (!sheet) { resolve(window.confirm(message)); return; }
        const msgEl = document.getElementById('confirm-sheet-msg');
        const titleEl = document.getElementById('confirm-sheet-title');
        const iconEl = document.getElementById('confirm-sheet-icon');
        const okBtn = document.getElementById('confirm-sheet-ok');
        if (msgEl) msgEl.innerHTML = message;
        if (titleEl) titleEl.innerText = options.title || 'Are you sure?';
        if (iconEl) iconEl.innerText = options.icon || '❓';
        if (okBtn) {
            okBtn.innerText = options.okText || 'Confirm';
            okBtn.className = options.danger ? 'btn-danger' : '';
            const cancelBtn = document.getElementById('confirm-sheet-cancel');
            if (cancelBtn) cancelBtn.innerText = options.cancelText || 'Cancel';
        }
        sheet.style.display = 'flex';
    });
}
function closeConfirmSheet(result) {
    const sheet = document.getElementById('confirm-sheet');
    if (sheet) sheet.style.display = 'none';
    if (_confirmResolve) { _confirmResolve(result); _confirmResolve = null; }
}

function deleteTask(id) { showConfirmSheet("Delete this task? All logs will remain in history.", { title: 'Delete Task', icon: '🗑️', okText: 'Delete', danger: true }).then(ok => { if (ok) { markDeleted(id); tasks = tasks.filter(t => t.id !== id); saveData(); render(); showToast('Task deleted', '🗑️'); } }); }

function logProgress(id, explicitAmount = null, opts = {}) {
    const task = tasks.find(t => t.id === id); if (!task) return;
    const inputEl = document.getElementById(`input-${id}`);
    const amountDone = explicitAmount != null ? Number(explicitAmount) : (parseFloat(inputEl ? inputEl.value : task.baseTarget) || task.baseTarget || 1);
    if (amountDone <= 0) return;
    // A daily Swalath / Hizb task is counted in Deen: ask how much (and for which intention), then the Deen log ticks it.
    const dKind = opts.direct ? null : deenTaskKind(task);
    if (dKind && dKind !== 'prayer' && dKind !== 'surah' && !(dKind === 'dhikr' && !taskDhikrMatches(task, true).length)) { openDeenTaskSheet(task.id, amountDone); return; }
    // A prayer / surah task: mark it in the prayer tracker / daily surahs too.
    const linkKey = opts.linkKey || (dKind === 'prayer' || dKind === 'surah' ? markLinkFromTask(task) : null);

    const todayStr = new Date().toDateString();
    const todayKey = toDateKey(Date.now());

    // If this task was already marked missed today, automatically reverse today's missed log & refund penalty
    const missedTodayLogs = activityHistory.filter(h => h.taskId === task.id && h.actionType === 'missed' && isLogOnDateKey(h, todayKey));
    missedTodayLogs.forEach(mLog => {
        refundPenaltyFromLog(mLog);
        task.currentTarget += (mLog.amount || 1);
        syncToGoogleSheets({ actionType: 'undo', id: mLog.id });
        markDeleted(mLog.id);
        activityHistory = activityHistory.filter(h => h.id !== mLog.id);
    });

    triggerHaptic([20, 40, 20]);
    sealBurst('gain');
    task.lastCompletedDay = todayStr;
    if (task.isMaxOnceDaily) task.missedCount = 0;
    
    const noteInput = document.getElementById(`note-${task.id}`);
    const noteText = noteInput ? noteInput.value.trim() : '';
    if (noteInput) noteInput.value = '';
    let newLog = { id: Date.now().toString(), taskId: task.id, category: 'tasks', taskType: task.type, timestamp: Date.now(), fulfilledDateKey: todayKey, title: "Completed: " + task.title, actionType: 'complete', amount: amountDone, note: noteText || "", ...(opts.noDeen ? { noDeen: true } : {}), ...(linkKey ? { linkKey } : {}) };
    activityHistory.push(newLog);
    syncToGoogleSheets(newLog);

    task.currentTarget = Math.max(0, (task.currentTarget || 0) - amountDone);
    if (task.currentTarget <= 0) task.isCompleted = true; 
    
    if (!opts.noDeen) applyDeenAutomation(task.title, amountDone);

    saveData(); render();
}

function markMissed(id, event) {
    const task = tasks.find(t => t.id === id); if (!task) return;
    showConfirmSheet(`Mark <b>${escapeHTML(task.title)}</b> as missed for today?${task.donationPenalty > 0 ? ` A ₹${task.donationPenalty} penalty will be added.` : ''}`, { title: 'Mark as missed', icon: '⚠️', okText: 'Mark missed', danger: true }).then(ok => {
    if (ok) {
        const runBefore = task.type === 'daily' ? dayRun(task.id, 'complete') : 0;
        triggerSadEffect(event);
        let addedPenalty = 0; let coveredSurplus = 0;
        if (task.donationPenalty > 0) { 
            const penaltyRes = applyPenalty(task.donationPenalty);
            addedPenalty = penaltyRes.addedToPending;
            coveredSurplus = penaltyRes.coveredBySurplus;
        }

        let newLog = { id: Date.now().toString(), taskId: task.id, category: 'tasks', taskType: task.type, timestamp: Date.now(), missedDateKey: toDateKey(Date.now()), title: "Missed: " + task.title, actionType: 'missed', amount: task.baseTarget || 1, donationAdded: addedPenalty, coveredBySurplus: coveredSurplus };
        activityHistory.push(newLog);
        syncToGoogleSheets(newLog);

        task.currentTarget = Math.max(0, (task.currentTarget || 0) - (task.baseTarget || 1));
        if (task.currentTarget <= 0) task.isCompleted = true;
        saveData(); render();
        const fine = (task.donationPenalty || 0) > 0 ? ` ₹${task.donationPenalty} added to the charity wallet.` : '';
        showToast(runBefore >= 2 ? `Your ${runBefore}-day run on ${task.title} ended.${fine}` : `Missed ${task.title}.${fine}`, sealIcon('cracked'), 'loss');
    }
    });
}

// ==========================================
// 30-DAY PER-TASK INTERACTIVE CALENDAR,
// DAY INSPECTOR, UNDO, & PENALTY DEDUCTION ENGINE
// ==========================================
function openTask30DayModal(taskId, initialDateKey = null) {
    const task = tasks.find(t => t.id === taskId);
    if (!task) return;
    active30DayTaskId = taskId;

    document.getElementById('task-30day-title').innerText = `📅 ${task.title}`;
    const grid = document.getElementById('task-30day-grid');
    const summaryEl = document.getElementById('task-30day-summary');
    grid.innerHTML = '';

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const todayKey = toDateKey(todayStart);

    if (!selected30DayDateKey || initialDateKey) {
        selected30DayDateKey = initialDateKey || todayKey;
    }

    let doneDaysCount = 0;
    let missedDaysCount = 0;

    for (let i = 29; i >= 0; i--) {
        const cellDate = new Date(todayStart - i * 86400000);
        const dateKey = toDateKey(cellDate);
        const shortLabel = cellDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
        const weekdayLabel = cellDate.toLocaleDateString(undefined, { weekday: 'short' });

        const doneLogs = activityHistory.filter(h => h.taskId === task.id && h.actionType === 'complete' && isLogOnDateKey(h, dateKey));
        const missedLogs = activityHistory.filter(h => h.taskId === task.id && h.actionType === 'missed' && isLogOnDateKey(h, dateKey));

        const amountDone = doneLogs.reduce((s, h) => s + (h.amount || 1), 0);
        const penaltyDay = missedLogs.reduce((s, h) => s + (h.donationAdded || 0) + (h.coveredBySurplus || 0), 0);

        const cell = document.createElement('div');
        let statusClass = 'status-unlogged';
        let iconHtml = i === 0 ? '⏳' : '⚪';
        let metaHtml = i === 0 ? 'Today' : 'Unlogged';

        if (amountDone >= (task.baseTarget || 1) || doneLogs.length > 0) {
            doneDaysCount++;
            statusClass = 'status-done';
            iconHtml = '✅';
            metaHtml = `${amountDone} done`;
        } else if (missedLogs.length > 0) {
            missedDaysCount++;
            const displayPenalty = penaltyDay > 0 ? penaltyDay : (task.donationPenalty || 0);
            statusClass = 'status-missed';
            iconHtml = '❌';
            metaHtml = displayPenalty > 0 ? `-₹${displayPenalty}` : 'Missed';
        }

        const isSelected = (dateKey === selected30DayDateKey);
        cell.className = `cal-day-card ${statusClass} ${isSelected ? 'selected-day' : ''}`;
        cell.innerHTML = `
            <div class="cal-date-top">${shortLabel}</div>
            <div class="cal-weekday">${weekdayLabel}</div>
            <div class="cal-icon-mid">${iconHtml}</div>
            <div class="cal-meta-bot">${metaHtml}</div>
        `;

        cell.onclick = () => {
            selected30DayDateKey = dateKey;
            openTask30DayModal(task.id, dateKey);
        };

        grid.appendChild(cell);
    }

    summaryEl.innerHTML = `
        <span class="badge done-badge">✅ Completed: ${doneDaysCount}d</span>
        <span class="badge" style="background:rgba(255,82,82,0.15); color:var(--danger); border:1px solid rgba(255,82,82,0.35);">❌ Missed: ${missedDaysCount}d</span>
        <span class="badge donation">💸 Task Penalty Rate: ₹${task.donationPenalty || (task.isMaxOnceDaily ? '50 / 5d' : 0)}</span>
        <span class="badge target">⚖️ Pending Wallet: ₹${charityData.pending}</span>
    `;

    render30DayInspector(task, selected30DayDateKey);
    openModal('task-30day-modal');
}

function render30DayInspector(task, dateKey) {
    const inspector = document.getElementById('task-30day-inspector');
    if (!inspector || !task || !dateKey) return;

    const doneLogs = activityHistory.filter(h => h.taskId === task.id && h.actionType === 'complete' && isLogOnDateKey(h, dateKey));
    const missedLogs = activityHistory.filter(h => h.taskId === task.id && h.actionType === 'missed' && isLogOnDateKey(h, dateKey));
    const amountDone = doneLogs.reduce((s, h) => s + (h.amount || 1), 0);

    const loggedPenalty = missedLogs.reduce((s, h) => s + (h.donationAdded || 0) + (h.coveredBySurplus || 0), 0);
    const taskPenaltyRate = task.donationPenalty || 0;
    const effectiveRefund = loggedPenalty > 0 ? loggedPenalty : (taskPenaltyRate > 0 ? Math.min(charityData.pending, taskPenaltyRate) : 0);

    const [y, m, d] = dateKey.split('-').map(Number);
    const readableDate = new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'short', day: 'numeric' });

    inspector.style.display = 'block';

    if (doneLogs.length > 0) {
        inspector.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:12px;">
                <div>
                    <div style="font-size:0.8rem; color:var(--text-muted);">Selected Date</div>
                    <div style="font-size:1.05rem; font-weight:800; color:var(--success);">✅ ${readableDate}</div>
                </div>
                <span class="badge done-badge" style="margin:0;">Logged: ${amountDone} / ${task.baseTarget || 1}</span>
            </div>
            <div style="display:flex; gap:10px; flex-wrap:wrap;">
                <button onclick="undoTaskDayLogs('${task.id}', '${dateKey}')" style="background:rgba(255, 82, 82, 0.16); color:var(--danger); border:1px solid rgba(255, 82, 82, 0.4); flex:1; margin:0;">
                    ↩️ Undo Completion on ${dateKey}
                </button>
                <button onclick="fulfillMissedTaskDay('${task.id}', '${dateKey}')" style="background:var(--card); color:var(--primary); border:1px solid var(--primary); flex:1; margin:0;">
                    ➕ Log Extra Units
                </button>
            </div>
        `;
    } else if (missedLogs.length > 0) {
        inspector.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:12px;">
                <div>
                    <div style="font-size:0.8rem; color:var(--text-muted);">Selected Date (Missed)</div>
                    <div style="font-size:1.05rem; font-weight:800; color:var(--danger);">❌ ${readableDate}</div>
                </div>
                <span class="badge donation" style="margin:0;">
                    💸 Refund on Completion: ₹${effectiveRefund}
                </span>
            </div>
            <div style="display:flex; gap:8px; align-items:center; margin-bottom:10px;">
                <div style="width:95px; flex-shrink:0;">
                    <input type="number" id="inspector-amount-input" value="${task.baseTarget || 1}" step="any" min="0.1" style="margin:0; text-align:center; font-weight:bold;">
                </div>
                <button onclick="fulfillMissedTaskDay('${task.id}', '${dateKey}', true)" style="background:var(--success); color:var(--on-accent); flex:1; margin:0;">
                    ✅ Fulfill Task & Deduct ₹${effectiveRefund} Penalty
                </button>
            </div>
            <button onclick="undoTaskDayLogs('${task.id}', '${dateKey}')" style="background:transparent; color:var(--text-muted); border:1px solid var(--border); width:100%; margin:0; min-height:38px; font-size:0.82rem;">
                ↩️ Remove Missed Status (Undo Missed Log Only)
            </button>
        `;
    } else {
        inspector.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:12px;">
                <div>
                    <div style="font-size:0.8rem; color:var(--text-muted);">Selected Date (Unlogged)</div>
                    <div style="font-size:1.05rem; font-weight:800; color:var(--text);">⚪ ${readableDate}</div>
                </div>
                ${effectiveRefund > 0 ? `<span class="badge donation" style="margin:0;">💸 Deducts ₹${effectiveRefund} Penalty</span>` : `<span class="badge target" style="margin:0;">Target: ${task.baseTarget || 1}</span>`}
            </div>
            <div style="display:flex; gap:8px; align-items:center;">
                <div style="width:95px; flex-shrink:0;">
                    <input type="number" id="inspector-amount-input" value="${task.baseTarget || 1}" step="any" min="0.1" style="margin:0; text-align:center; font-weight:bold;">
                </div>
                <button onclick="fulfillMissedTaskDay('${task.id}', '${dateKey}', true)" style="background:var(--primary); color:var(--on-accent); flex:1; margin:0;">
                    ✅ Mark Completed${effectiveRefund > 0 ? ` (& Deduct ₹${effectiveRefund})` : ''}
                </button>
                <button onclick="markTaskMissedOnDate('${task.id}', '${dateKey}')" style="background:rgba(255,82,82,0.15); color:var(--danger); border:1px solid rgba(255,82,82,0.35); width:auto; padding:0 14px; margin:0;" title="Mark Missed on this Date">
                    ❌ Missed
                </button>
            </div>
        `;
    }
}

function fulfillMissedTaskDay(taskId, dateKey, fromInspector = false) {
    const task = tasks.find(t => t.id === taskId);
    if (!task) return;

    const { noon } = getDayBounds(dateKey);
    const missedLogs = activityHistory.filter(h => h.taskId === task.id && h.actionType === 'missed' && isLogOnDateKey(h, dateKey));

    let amountDone = task.baseTarget || 1;
    const inspectorInput = document.getElementById('inspector-amount-input');
    if (fromInspector && inspectorInput) {
        amountDone = parseFloat(inspectorInput.value);
    } else {
        const inputVal = prompt(`Complete "${task.title}" for ${dateKey}.\nEnter units completed:`, task.baseTarget || 1);
        if (inputVal === null) return;
        amountDone = parseFloat(inputVal);
    }

    if (isNaN(amountDone) || amountDone <= 0) return alert("Please enter a valid positive number.");

    let refundedAmount = 0;
    missedLogs.forEach(mLog => {
        refundedAmount += refundPenaltyFromLog(mLog);
        task.currentTarget += (mLog.amount || 1);
        syncToGoogleSheets({ actionType: 'undo', id: mLog.id });
        markDeleted(mLog.id);
        activityHistory = activityHistory.filter(h => h.id !== mLog.id);
    });

    if (refundedAmount === 0 && charityData.pending > 0) {
        if (task.donationPenalty > 0) {
            const deduct = Math.min(charityData.pending, task.donationPenalty);
            charityData.pending = Math.max(0, charityData.pending - deduct);
            refundedAmount += deduct;
        } else if (task.isMaxOnceDaily && missedLogs.length > 0) {
            const recentStrictLog = activityHistory.find(h => h.taskId === task.id && h.actionType === 'missed' && h.strict50Applied && (h.donationAdded > 0 || h.coveredBySurplus > 0));
            if (recentStrictLog) {
                refundedAmount += refundPenaltyFromLog(recentStrictLog);
                recentStrictLog.donationAdded = 0;
                recentStrictLog.coveredBySurplus = 0;
                recentStrictLog.strict50Applied = false;
            }
        }
    }

    if (missedLogs.length > 0 && task.isMaxOnceDaily && (task.missedCount || 0) > 0) {
        task.missedCount = Math.max(0, task.missedCount - 1);
    }

    const retroLog = {
        id: Date.now().toString(),
        taskId: task.id,
        category: 'tasks',
        taskType: task.type,
        timestamp: noon,
        fulfilledRetroactively: true,
        fulfilledDateKey: dateKey,
        penaltyRefunded: refundedAmount,
        title: `Completed (${dateKey}): ${task.title}`,
        actionType: 'complete',
        amount: amountDone
    };
    activityHistory.push(retroLog);
    syncToGoogleSheets(retroLog);

    task.currentTarget = Math.max(0, (task.currentTarget || 0) - amountDone);
    task.isCompleted = task.currentTarget <= 0;

    applyDeenAutomation(task.title, amountDone);

    sealBurst('gain');

    saveData();
    render();
    selected30DayDateKey = dateKey;
    openTask30DayModal(taskId, dateKey);
}

function undoTaskDayLogs(taskId, dateKey) {
    const task = tasks.find(t => t.id === taskId);
    if (!task) return;

    const dayLogs = activityHistory.filter(h => h.taskId === task.id && isLogOnDateKey(h, dateKey));
    if (dayLogs.length === 0) return;

    if (!confirm(`Undo ${dayLogs.length} log(s) for "${task.title}" on ${dateKey}?`)) return;

    dayLogs.forEach(entry => {
        if (entry.actionType === 'complete') {
            task.currentTarget += (entry.amount || 1);
            task.isCompleted = task.currentTarget <= 0;
            if (entry.linkKey) onLinkedTickUndone(entry);
            if (entry.linkedLogId) reverseTaskSource(entry); // a mirrored tick: take back the Deen entry it came from, if the tick made it
            else if (!entry.noDeen) applyDeenAutomation(task.title, -(entry.amount || 1));
            if (entry.penaltyRefunded && entry.penaltyRefunded > 0) {
                applyPenalty(entry.penaltyRefunded);
            }
        } else if (entry.actionType === 'missed') {
            task.currentTarget += (entry.amount || 1);
            task.isCompleted = task.currentTarget <= 0;
            refundPenaltyFromLog(entry);
            if (task.isMaxOnceDaily && (task.missedCount || 0) > 0) {
                task.missedCount = Math.max(0, task.missedCount - 1);
            }
        }
        syncToGoogleSheets({ actionType: 'undo', id: entry.id });
        markDeleted(entry.id);
        activityHistory = activityHistory.filter(h => h.id !== entry.id);
    });

    saveData();
    render();
    selected30DayDateKey = dateKey;
    openTask30DayModal(taskId, dateKey);
}

function markTaskMissedOnDate(taskId, dateKey) {
    const task = tasks.find(t => t.id === taskId);
    if (!task) return;

    const { noon } = getDayBounds(dateKey);
    let addedPenalty = 0;
    let coveredSurplus = 0;
    if (task.donationPenalty > 0) {
        const res = applyPenalty(task.donationPenalty);
        addedPenalty = res.addedToPending;
        coveredSurplus = res.coveredBySurplus;
    }

    const missedLog = {
        id: Date.now().toString(),
        taskId: task.id,
        category: 'tasks',
        taskType: task.type,
        timestamp: noon,
        missedDateKey: dateKey,
        title: `Missed (${dateKey}): ${task.title}`,
        actionType: 'missed',
        amount: task.baseTarget || 1,
        donationAdded: addedPenalty,
        coveredBySurplus: coveredSurplus
    };
    activityHistory.push(missedLog);
    syncToGoogleSheets(missedLog);

    task.currentTarget = Math.max(0, (task.currentTarget || 0) - (task.baseTarget || 1));
    task.isCompleted = task.currentTarget <= 0;

    saveData();
    render();
    selected30DayDateKey = dateKey;
    openTask30DayModal(taskId, dateKey);
}


// ==========================================
// SWIPE GESTURE ENGINE (Mobile)
// ==========================================
function addSwipeGesture(el, task) {
    if (!task || task.currentTarget <= 0) return;
    let startX = 0, startY = 0, isDragging = false;
    const SWIPE_THRESHOLD = 60;

    const rightLabel = document.createElement('div');
    rightLabel.className = 'swipe-hint-label right-label';
    rightLabel.innerText = '✔️';
    const leftLabel = document.createElement('div');
    leftLabel.className = 'swipe-hint-label left-label';
    leftLabel.innerText = '❌';
    el.appendChild(rightLabel);
    el.appendChild(leftLabel);

    el.addEventListener('touchstart', e => {
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
        isDragging = true;
    }, { passive: true });

    el.addEventListener('touchmove', e => {
        if (!isDragging) return;
        const dx = e.touches[0].clientX - startX;
        const dy = e.touches[0].clientY - startY;
        if (Math.abs(dy) > Math.abs(dx)) { isDragging = false; return; }
        if (dx > 20) {
            el.classList.add('swipe-right-hint');
            el.classList.remove('swipe-left-hint');
        } else if (dx < -20) {
            el.classList.add('swipe-left-hint');
            el.classList.remove('swipe-right-hint');
        } else {
            el.classList.remove('swipe-right-hint', 'swipe-left-hint');
        }
    }, { passive: true });

    el.addEventListener('touchend', e => {
        if (!isDragging) return;
        isDragging = false;
        const dx = e.changedTouches[0].clientX - startX;
        el.classList.remove('swipe-right-hint', 'swipe-left-hint');
        if (dx > SWIPE_THRESHOLD) {
            logProgress(task.id);
        } else if (dx < -SWIPE_THRESHOLD) {
            if (task.donationPenalty > 0 || task.isMaxOnceDaily) {
                markMissed(task.id, { target: el, clientX: startX, clientY: startY });
            }
        }
    }, { passive: true });
}

// ==========================================
// DRAG-TO-REORDER TASKS
// ==========================================
let dragSrcTaskId = null;
function addDragAndDrop(el, taskId) {
    el.setAttribute('draggable', 'true');
    el.style.cursor = 'grab';

    el.addEventListener('dragstart', e => {
        dragSrcTaskId = taskId;
        el.style.opacity = '0.5';
        e.dataTransfer.effectAllowed = 'move';
    });

    el.addEventListener('dragend', () => {
        el.style.opacity = '1';
        document.querySelectorAll('.task-card-minimal').forEach(item => item.classList.remove('drag-over'));
    });

    el.addEventListener('dragover', e => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        el.classList.add('drag-over');
    });

    el.addEventListener('dragleave', () => {
        el.classList.remove('drag-over');
    });

    el.addEventListener('drop', e => {
        e.preventDefault();
        el.classList.remove('drag-over');
        if (dragSrcTaskId === taskId) return;
        const srcTask = tasks.find(t => t.id === dragSrcTaskId);
        const destTask = tasks.find(t => t.id === taskId);
        if (!srcTask || !destTask || srcTask.type !== destTask.type) return;

        const same = tasks.filter(t => t.type === srcTask.type).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        const from = same.indexOf(srcTask), to = same.indexOf(destTask);
        same.splice(from, 1); same.splice(to, 0, srcTask);
        same.forEach((t, i) => { t.sortOrder = i; });
        saveData();
        renderTasks();
    });
}

// ==========================================
// ARCHIVE ENGINE
// ==========================================
function archiveTask(id) {
    const task = tasks.find(t => t.id === id);
    if (!task) return;
    task.archivedAt = Date.now();
    archivedTasks.push(task);
    tasks = tasks.filter(t => t.id !== id);
    saveData();
    render();
}

function unarchiveTask(id) {
    const task = archivedTasks.find(t => t.id === id);
    if (!task) return;
    delete task.archivedAt;
    tasks.push(task);
    archivedTasks = archivedTasks.filter(t => t.id !== id);
    saveData();
    render();
    openArchive();
}

function openArchive() {
    const modal = document.getElementById('archive-modal');
    if (!modal) return;
    const list = document.getElementById('archive-list');
    if (!list) return;
    list.innerHTML = '';
    if (archivedTasks.length === 0) {
        list.innerHTML = '<p style="color:var(--text-muted); text-align:center; padding:20px;">No archived tasks yet.</p>';
    } else {
        archivedTasks.forEach(task => {
            const div = document.createElement('div');
            div.style = 'background:var(--card-elevated); padding:14px; border-radius:12px; margin-bottom:10px; border-left:4px solid var(--success); display:flex; justify-content:space-between; align-items:center; gap:10px;';
            div.innerHTML = `
                <div>
                    <div style="font-weight:700; color:var(--text-main);">✅ ${escapeHTML(task.title)}</div>
                    <div style="font-size:0.75rem; color:var(--text-muted); margin-top:4px;">Archived ${new Date(task.archivedAt).toLocaleDateString()} · ${task.type}</div>
                </div>
                <button onclick="unarchiveTask('${task.id}')" style="background:rgba(3,218,198,0.15); color:var(--success); border:1px solid rgba(3,218,198,0.3); padding:6px 12px; margin:0; width:auto; font-size:0.8rem; border-radius:8px;">↩️ Restore</button>
            `;
            list.appendChild(div);
        });
    }
    modal.style.display = 'flex';
}

function renderTasks() {
    const container = document.getElementById('task-list-container'); if (!container) return; container.innerHTML = '';
    const filterView = currentTaskFilter || 'all';
    const setText = (id, v) => { const el = document.getElementById(id); if (el) el.innerText = v; };
    setText('filter-all-count', tasks.length);
    setText('filter-daily-count', tasks.filter(t => t.type === 'daily').length);
    setText('filter-weekly-count', tasks.filter(t => t.type === 'weekly').length);
    setText('filter-monthly-count', tasks.filter(t => t.type === 'monthly').length);
    setText('filter-once-count', tasks.filter(t => t.type === 'once').length);
    setText('archive-count', archivedTasks.length);
    updateWeeklyGoalBanner();

    const searchQuery = (document.getElementById('task-search-input')?.value || '').trim().toLowerCase();
    const categories = [
        { id: 'daily', title: 'Daily' }, { id: 'weekly', title: 'Weekly' },
        { id: 'monthly', title: 'Monthly' }, { id: 'once', title: 'One-time' }
    ];

    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

    // Today's daily focus: only tasks scheduled today count
    const todaysDaily = tasks.filter(t => t.type === 'daily' && isTaskActiveOn(t, now));
    const dailyDoneCount = todaysDaily.filter(t => getTaskStatus(t, now).isDone).length;
    const focusLabel = document.getElementById('daily-focus-label');
    const focusFill = document.getElementById('daily-focus-fill');
    if (focusLabel && focusFill) {
        const pct = todaysDaily.length > 0 ? Math.round((dailyDoneCount / todaysDaily.length) * 100) : 0;
        focusLabel.innerText = `${dailyDoneCount} / ${todaysDaily.length} · ${pct}%`;
        focusFill.style.width = `${pct}%`;
    }
    setText('drawer-count-tasks', todaysDaily.length ? `${todaysDaily.length - dailyDoneCount}` : '');

    if (tasks.length === 0) {
        container.innerHTML = `<div class="empty-state">${svgIcon('check-square')}<div style="font-weight:650; color:var(--text);">No tasks yet</div><div>Add your first task or reminder to get started.</div><button class="btn-sm" style="margin-top:12px;" onclick="cancelEdit(); openModal('task-modal');">${svgIcon('plus', 'icon icon-sm')}New task</button></div>`;
        return;
    }

    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    let anyShown = false;

    categories.forEach(cat => {
        if (filterView !== 'all' && cat.id !== filterView) return;
        const list = tasks.filter(t => t.type === cat.id && (!searchQuery || (t.title || '').toLowerCase().includes(searchQuery)));
        if (list.length === 0) return;
        anyShown = true;

        const withStatus = list.map(t => ({ t, st: getTaskStatus(t, now) }));
        withStatus.sort((a, b) => {
            // pending & scheduled first, then rest days, then done; respect manual order inside groups
            const rank = x => x.st.isDone ? 2 : (x.st.isActiveToday ? 0 : 1);
            const r = rank(a) - rank(b);
            if (r !== 0) return r;
            if (cat.id === 'once') {
                const ad = a.t.dueDate || '9999', bd = b.t.dueDate || '9999';
                if (ad !== bd) return ad < bd ? -1 : 1;
            }
            return (a.t.sortOrder ?? 0) - (b.t.sortOrder ?? 0);
        });

        const section = document.createElement('div');
        section.innerHTML = `<div class="task-group-head"><h3>${cat.title}</h3><span>${withStatus.filter(x => x.st.isDone).length}/${list.length} done</span></div>`;

        withStatus.forEach(({ t: task, st }) => {
            const primaryTag = task.tags && task.tags[0];
            const div = document.createElement('div');
            div.className = `task-card-minimal ${st.isDone ? 'is-completed' : ''}`;
            div.id = `task-card-${task.id}`;

            const thirtyDaysAgo = startOfDay - 29 * 86400000;
            const missed30Count = activityHistory.filter(h => h.taskId === task.id && h.actionType === 'missed' && h.timestamp >= thirtyDaysAgo).length;
            const streak = computeItemStreak(task.id, 'tasks').currentStreak;

            // Meta line
            const meta = [];
            meta.push(`<span class="task-chip chip-${task.type}">${task.recur && task.recur.kind ? escapeHTML(Core.describeRecur(task.recur)) : task.activeDays && task.activeDays.length ? task.activeDays.slice().sort((a,b)=>((a+6)%7)-((b+6)%7)).map(d => dayNames[d]).join(' ') : task.type}</span>`);
            if (task.type !== 'once' || (task.baseTarget || 1) > 1) meta.push(`<span class="num">${fmtNum(st.doneAmt)}/${fmtNum(st.target)} ${st.periodLabel}</span>`);
            if (!st.isActiveToday) meta.push(`<span>Rest day</span>`);
            if (st.dueLabel) meta.push(`<span class="${st.isOverdue ? 'warn' : ''}">${st.dueLabel}</span>`);
            const remLabel = effectiveReminderLabel(task);
            if (task.snoozedUntil && task.snoozedUntil > Date.now()) meta.push(`<span>😴 until ${new Date(task.snoozedUntil).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>`);
            else if (remLabel) meta.push(`<span>${svgIcon('bell', 'icon icon-sm')} ${escapeHTML(remLabel)}</span>`);
            const sts = subtaskState(task);
            if (sts.total) meta.push(`<span>${svgIcon('check-square', 'icon icon-sm')} ${sts.done}/${sts.total}</span>`);
            if (streak > 0) meta.push(`<span class="streak">${svgIcon('flame', 'icon icon-sm')} ${streak}d</span>`);
            if (missed30Count > 0) meta.push(`<span class="warn" style="cursor:pointer" onclick="event.stopPropagation(); openTask30DayModal('${task.id}')">${missed30Count} missed</span>`);
            if (primaryTag) meta.push(`<span style="text-transform:capitalize">${escapeHTML(primaryTag)}</span>`);

            // 7-day strip for daily tasks
            let miniWeekHtml = '';
            if (task.type === 'daily') {
                let pills = '';
                for (let d = 6; d >= 0; d--) {
                    const pDate = new Date(startOfDay - d * 86400000);
                    const dKey = toDateKey(pDate);
                    const amt = activityHistory.filter(h => h.taskId === task.id && h.actionType === 'complete' && isLogOnDateKey(h, dKey)).reduce((a, h) => a + (h.amount || 1), 0);
                    const isDone = amt >= (task.baseTarget || 1);
                    const isPartial = !isDone && amt > 0;
                    const isMiss = !isDone && activityHistory.some(h => h.taskId === task.id && h.actionType === 'missed' && isLogOnDateKey(h, dKey));
                    const rest = !isTaskActiveOn(task, pDate);
                    const pClass = isDone ? 'done' : (isMiss ? 'missed' : (isPartial ? 'partial' : (rest ? 'rest' : '')));
                    const mark = isDone ? '✓' : (isMiss ? '✕' : (isPartial ? '½' : '·'));
                    pills += `<span class="day-pill ${pClass}" onclick="openTask30DayModal('${task.id}', '${dKey}')" title="${dKey}"><span>${d === 0 ? 'Today' : pDate.toLocaleDateString(undefined, { weekday: 'short' })}</span><b>${mark}</b></span>`;
                }
                miniWeekHtml = `<div class="tray-label">Last 7 days</div><div class="mini-week-strip">${pills}</div>`;
            }

            const canLog = (task.currentTarget ?? 1) > 0;
            const badges = [
                renderTaskTags(task.tags),
                `<span class="badge target">${fmtNum(task.currentTarget)} left this year</span>`,
                task.donationPenalty ? `<span class="badge donation">₹${task.donationPenalty} penalty if missed</span>` : '',
                task.isMaxOnceDaily ? `<span class="badge">Strict · ${task.missedCount || 0}/5 misses</span>` : ''
            ].join('');

            div.innerHTML = `
                <div class="task-row">
                    <button class="task-check" onclick="event.stopPropagation(); quickCompleteTask('${task.id}', event)" title="${st.isDone ? 'Done — tap to log more' : 'Mark done'}" aria-label="Complete ${escapeHTML(task.title)}">
                        ${svgIcon('check')}
                    </button>
                    <div class="task-main" onclick="toggleTaskSlider('${task.id}', event)">
                        <div class="task-minimal-title">${escapeHTML(task.title)}</div>
                        <div class="task-minimal-meta">${meta.join('')}</div>
                    </div>
                    <button class="btn-slider-chevron" onclick="toggleTaskSlider('${task.id}', event)" aria-label="Details">${svgIcon('chevron-down')}<span id="chevron-${task.id}" class="sr-only"></span></button>
                </div>
                ${(task.baseTarget || 1) > 1 && task.type !== 'once' ? `<div class="task-period-bar"><span style="width:${st.pct}%"></span></div>` : ''}
                <div class="task-slider-tray" id="task-slider-${task.id}">
                    ${canLog ? `
                        <div class="tray-label">Log progress</div>
                        <div class="log-row">
                            <input type="number" class="qty" step="any" id="input-${task.id}" value="${task.baseTarget || 1}" min="0.1" inputmode="decimal" aria-label="Amount">
                            <input type="text" id="note-${task.id}" placeholder="Note (optional)">
                            <button onclick="logProgress('${task.id}')">Log</button>
                        </div>` : ''}
                    ${renderSubtasksHtml(task)}
                    ${miniWeekHtml}
                    <div class="task-badges" style="margin-top:12px;">${badges}</div>
                    <div class="tool-row">
                        <button class="tool-btn" onclick="openTask30DayModal('${task.id}')">${svgIcon('calendar')}30 days</button>
                        <button class="tool-btn" onclick="openPomodoroTimer('${task.id}')">${svgIcon('timer')}Focus</button>
                        <button class="tool-btn" onclick="addToGoogleCalendar('${task.id}')">${svgIcon('alarm')}Calendar</button>
                        ${canLog && !st.isDone ? `<button class="tool-btn" onclick="snoozeTask('${task.id}', 60)" title="Remind me in 1 hour">😴 1h</button><button class="tool-btn" onclick="snoozeTask('${task.id}', 'tomorrow')" title="Remind me tomorrow">😴 Tomorrow</button>` : ''}
                        ${canLog && (task.donationPenalty > 0 || task.isMaxOnceDaily) ? `<button class="tool-btn danger" onclick="markMissed('${task.id}', event)">${svgIcon('x')}Missed</button>` : ''}
                        <span class="spacer"></span>
                        <button class="tool-btn" onclick="editTask('${task.id}')">${svgIcon('pen')}Edit</button>
                        ${!canLog || task.type === 'once' ? `<button class="tool-btn success" onclick="archiveTask('${task.id}')">${svgIcon('archive')}Archive</button>` : ''}
                        <button class="tool-btn danger" onclick="deleteTask('${task.id}')" aria-label="Delete">${svgIcon('trash')}</button>
                    </div>
                </div>
            `;

            addSwipeGesture(div, task);
            addDragAndDrop(div, task.id);
            section.appendChild(div);
        });
        container.appendChild(section);
    });

    if (!anyShown) {
        container.innerHTML = `<div class="empty-state">${svgIcon('search')}<div>No tasks match.</div></div>`;
    }
}

// One-tap completion from the checkbox: logs one period's target (or the remainder of it).
function quickCompleteTask(id, event) {
    const task = tasks.find(t => t.id === id); if (!task) return;
    if ((task.currentTarget ?? 1) <= 0) { showToast('Yearly target already reached 🎉', '🏆'); return; }
    const st = getTaskStatus(task);
    const remaining = Math.max(0, st.target - st.doneAmt);
    const amount = remaining > 0 ? remaining : (task.baseTarget || 1);
    if (['swalath', 'hizb', 'qada'].includes(deenTaskKind(task)) || (deenTaskKind(task) === 'dhikr' && taskDhikrMatches(task, true).length)) { openDeenTaskSheet(id, amount); return; }
    const inputEl = document.getElementById(`input-${id}`);
    if (inputEl) inputEl.value = amount;
    logProgress(id, amount);
    const run = task.type === 'daily' ? dayRun(task.id, 'complete') : 0;
    if (remaining > 0) showToast(run >= 2 ? `${task.title} done. Day ${run} in a row.` : `${task.title} done.`, sealIcon(), 'gain');
    else showToast(`Extra logged for ${task.title}.`, sealIcon(), 'gain');
}
window.quickCompleteTask = quickCompleteTask;

// ==========================================
// GOOD HABITS, BAD HABITS & 30-DAY HABIT CALENDAR
// ==========================================
function addGoodHabit() {
    const id = document.getElementById('good-habit-id').value;
    const title = document.getElementById('good-habit-title').value.trim();
    const rewardType = document.getElementById('good-habit-reward-type').value; 
    const rewardValue = parseFloat(document.getElementById('good-habit-reward-value').value) || 0;
    
    if (!title) return alert("Enter a good habit name.");
    if (rewardValue <= 0) return alert("Enter a valid reward value.");

    if (id) {
        const habit = goodHabits.find(h => h.id === id);
        if (habit) { habit.title = title; habit.rewardType = rewardType; habit.rewardValue = rewardValue; }
    } else {
        goodHabits.push({ id: Date.now().toString(), title, rewardType, rewardValue, annualCount: 0 });
    }
    cancelEditGoodHabit(); closeModal('good-habit-modal'); saveData(); renderHabits(); if (document.getElementById('tab-dashboard').classList.contains('active')) updateDashboard();
}

function editGoodHabit(id) {
    const habit = goodHabits.find(h => h.id === id); if (!habit) return;
    document.getElementById('good-habit-form-title').innerText = '✏️ Edit Good Habit';
    document.getElementById('good-habit-id').value = habit.id;
    document.getElementById('good-habit-title').value = habit.title;
    document.getElementById('good-habit-reward-type').value = habit.rewardType || 'reduce';
    document.getElementById('good-habit-reward-value').value = habit.rewardValue || '';
    document.getElementById('btn-save-good-habit').innerText = 'Save Changes';
    document.getElementById('btn-cancel-edit-good-habit').style.display = 'block';
    openModal('good-habit-modal');
}

function cancelEditGoodHabit() {
    document.getElementById('good-habit-form-title').innerText = '🌟 Add Good Habit';
    document.getElementById('good-habit-id').value = '';
    document.getElementById('good-habit-title').value = '';
    document.getElementById('good-habit-reward-type').value = 'reduce';
    document.getElementById('good-habit-reward-value').value = '';
    document.getElementById('btn-save-good-habit').innerHTML = 'Save Good Habit';
    document.getElementById('btn-cancel-edit-good-habit').style.display = 'none';
}

function logGoodHabit(id, event, customDateKey = null) {
    const habit = goodHabits.find(h => h.id === id); if (!habit) return;
    if (event) triggerHappyEffect(event);
    
    let pointsAdded = 0; let penaltyReduced = 0; let surplusAdded = 0;

    if (habit.rewardType === 'points') {
        bonusPoints += habit.rewardValue; pointsAdded = habit.rewardValue;
    } else if (habit.rewardType === 'reduce') {
        let val = habit.rewardValue;
        if (charityData.pending > 0) {
            if (charityData.pending >= val) {
                charityData.pending -= val;
                penaltyReduced = val;
            } else {
                penaltyReduced = charityData.pending;
                surplusAdded = val - charityData.pending;
                charityData.pending = 0;
                charityData.surplus = (charityData.surplus || 0) + surplusAdded;
            }
        } else {
            charityData.surplus = (charityData.surplus || 0) + val;
            surplusAdded = val;
        }
    }
    
    habit.annualCount++;
    const logTime = customDateKey ? getDayBounds(customDateKey).noon : Date.now();
    const dateKeyUsed = customDateKey || toDateKey(Date.now());
    let newLog = { id: Date.now().toString(), taskId: habit.id, category: 'habits', timestamp: logTime, habitDateKey: dateKeyUsed, title: `Logged Good (${dateKeyUsed}): ` + habit.title, actionType: 'good', amount: 1, pointsAdded, penaltyReduced, surplusAdded };
    activityHistory.push(newLog);
    syncToGoogleSheets(newLog);
    if (event) {
        const run = dayRun(habit.id, 'good');
        const gain = pointsAdded ? ` +${pointsAdded} points.` : penaltyReduced ? ` ₹${penaltyReduced} off the charity penalty.` : surplusAdded ? ` ₹${surplusAdded} to surplus.` : '';
        showToast(`${run >= 2 ? `${habit.title}, day ${run} in a row.` : `${habit.title} logged.`}${gain}`, sealIcon(), 'gain');
    }

    saveData(); renderHabits(); if (document.getElementById('tab-dashboard').classList.contains('active')) updateDashboard();
}

function deleteGoodHabit(id) { showConfirmSheet("Delete this good habit tracker?", { title: 'Delete Habit', icon: '🗑️', okText: 'Delete', danger: true }).then(ok => { if (ok) { markDeleted(id); goodHabits = goodHabits.filter(h => h.id !== id); saveData(); renderHabits(); } }); }


// ==========================================
// HABIT STREAK ENGINE
// ==========================================
function computeItemStreak(itemId, category = 'tasks') {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const loggedDates = new Set(
        activityHistory
            .filter(h => {
                if (category === 'tasks') {
                    return h.taskId === itemId && h.actionType === 'complete';
                } else if (category === 'good-habits') {
                    return h.taskId === itemId && h.actionType === 'good';
                } else if (category === 'bad-habits') {
                    return h.taskId === itemId && h.actionType === 'bad';
                }
                return false;
            })
            .map(h => h.fulfilledDateKey || h.habitDateKey || toDateKey(h.timestamp))
    );
    let currentStreak = 0;
    let longestStreak = 0;
    let tempStreak = 0;
    let streakBroken = false;
    for (let i = 0; i < 365; i++) {
        const checkDate = new Date(todayStart - i * 86400000);
        const checkKey = toDateKey(checkDate);
        const isLogged = loggedDates.has(checkKey);
        const isPositive = category === 'bad-habits' ? !isLogged : isLogged;
        if (isPositive) {
            tempStreak++;
            if (!streakBroken) currentStreak = tempStreak;
        } else {
            if (!streakBroken && i > 0) streakBroken = true;
            if (streakBroken) {
                longestStreak = Math.max(longestStreak, tempStreak);
                tempStreak = 0;
            } else {
                currentStreak = 0;
                streakBroken = true;
                longestStreak = Math.max(longestStreak, tempStreak);
                tempStreak = 0;
            }
        }
    }
    longestStreak = Math.max(longestStreak, tempStreak, currentStreak);
    return { currentStreak, longestStreak };
}
window.computeItemStreak = computeItemStreak;

function computeHabitStreak(habitId, actionType) {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const loggedDates = new Set(
        activityHistory
            .filter(h => h.taskId === habitId && h.actionType === actionType)
            .map(h => h.habitDateKey || toDateKey(h.timestamp))
    );
    let currentStreak = 0;
    let longestStreak = 0;
    let tempStreak = 0;
    let streakBroken = false;
    for (let i = 0; i < 365; i++) {
        const checkDate = new Date(todayStart - i * 86400000);
        const checkKey = toDateKey(checkDate);
        const isLogged = loggedDates.has(checkKey);
        const isPositive = actionType === 'good' ? isLogged : !isLogged;
        if (isPositive) {
            tempStreak++;
            if (!streakBroken) currentStreak = tempStreak;
        } else {
            if (!streakBroken && i > 0) streakBroken = true;
            if (streakBroken) {
                longestStreak = Math.max(longestStreak, tempStreak);
                tempStreak = 0;
            } else {
                currentStreak = 0;
                streakBroken = true;
                longestStreak = Math.max(longestStreak, tempStreak);
                tempStreak = 0;
            }
        }
    }
    longestStreak = Math.max(longestStreak, tempStreak, currentStreak);
    return { currentStreak, longestStreak };
}

function renderGoodHabits() {
    const container = document.getElementById('good-habit-list-container'); 
    const displayPoints = document.getElementById('display-bonus-points');
    const displaySurplus = document.getElementById('display-surplus-wallet-habits');
    if(displayPoints) displayPoints.innerText = bonusPoints.toLocaleString();
    if(displaySurplus) displaySurplus.innerText = (charityData.surplus || 0).toLocaleString();
    if (!container) return;
    
    container.innerHTML = '';
    if (goodHabits.length === 0) { container.innerHTML = '<p style="color:var(--muted); text-align:center;">No good habits tracked yet.</p>'; return; }

    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

    goodHabits.forEach(habit => {
        const div = document.createElement('div'); div.className = 'task-item'; div.style.borderLeftColor = 'var(--success)';
        let rewardText = habit.rewardType === 'points' ? `🏆 +${habit.rewardValue} Points` : `🌟 Bank ₹${habit.rewardValue} Surplus / Reduce Penalty`;
        
        const todayLogs = activityHistory.filter(h => h.taskId === habit.id && h.actionType === 'good' && h.timestamp >= startOfDay);
        const timesDoneToday = todayLogs.reduce((sum, log) => sum + (log.amount || 1), 0);
        let doneTodayHtml = timesDoneToday > 0 ? `<span class="badge done-badge">⭐ Done Today: ${timesDoneToday}</span>` : '';
        const { currentStreak: gCurr, longestStreak: gLong } = computeHabitStreak(habit.id, 'good');
        const streakHtml = gCurr > 0 ? `<span class="badge" style="background:rgba(255,180,0,0.15); color:var(--amber); border:1px solid rgba(255,180,0,0.3);">🔥 ${gCurr}d streak${gLong > gCurr ? ` (best: ${gLong}d)` : ''}</span>` : (gLong > 0 ? `<span class="badge" style="background:var(--surface-2); color:var(--muted);">Best: 🔥${gLong}d</span>` : '');

        let pills = '';
        for (let d = 6; d >= 0; d--) {
            const pDate = new Date(startOfDay - d * 86400000);
            const dKey = toDateKey(pDate);
            const dayShort = d === 0 ? 'Today' : pDate.toLocaleDateString(undefined, { weekday: 'short' });
            const countDay = activityHistory.filter(h => h.taskId === habit.id && h.actionType === 'good' && isLogOnDateKey(h, dKey)).reduce((s, l) => s + (l.amount || 1), 0);
            const pClass = countDay > 0 ? 'done' : '';
            const pIcon = countDay > 0 ? `🌟${countDay > 1 ? countDay : ''}` : '⚪';
            pills += `<span class="day-pill ${pClass}" onclick="openHabit30DayModal('${habit.id}', 'good', '${dKey}')" title="Inspect ${dKey}">${pIcon} ${dayShort}</span>`;
        }

        div.innerHTML = `
            <div class="task-header">
                <div>
                    <div class="task-title" style="color:var(--success);">${escapeHTML(habit.title)}</div>
                    <div class="task-badges"><span class="badge" style="background:var(--surface-2); color:var(--text);">Annual Total: ${habit.annualCount}</span><span class="badge" style="background:rgba(3, 218, 198, 0.1); color:var(--success);">${rewardText}</span>${doneTodayHtml}${streakHtml}</div>
                </div>
                <div class="task-controls">
                    <button class="btn-icon" onclick="openHabit30DayModal('${habit.id}', 'good')" title="30-Day Habit Streak">📅</button>
                    <button class="btn-icon" onclick="editGoodHabit('${habit.id}')">✏️</button>
                    <button class="btn-icon" onclick="deleteGoodHabit('${habit.id}')">🗑️</button>
                </div>
            </div>
            <div class="mini-week-strip">${pills}</div>
            <div class="task-action-row"><button class="btn-task-action" style="background:var(--success); color:var(--on-accent);" onclick="logGoodHabit('${habit.id}', event)">+1 Log Good Habit</button></div>
        `;
        container.appendChild(div);
    });
}

function addBadHabit() {
    const id = document.getElementById('bad-habit-id').value;
    const title = document.getElementById('bad-habit-title').value.trim(); 
    const donationPenalty = parseFloat(document.getElementById('bad-habit-donation').value) || 0;
    if (!title) return alert("Enter a habit name.");
    
    if (id) {
        const habit = badHabits.find(h => h.id === id);
        if (habit) { habit.title = title; habit.donationPenalty = donationPenalty; }
    } else {
        badHabits.push({ id: Date.now().toString(), title, donationPenalty, annualCount: 0 });
    }
    cancelEditBadHabit(); closeModal('bad-habit-modal'); saveData(); renderHabits(); if (document.getElementById('tab-dashboard').classList.contains('active')) updateDashboard();
}

function editBadHabit(id) {
    const habit = badHabits.find(h => h.id === id); if (!habit) return;
    document.getElementById('bad-habit-form-title').innerText = '✏️ Edit Bad Habit';
    document.getElementById('bad-habit-id').value = habit.id;
    document.getElementById('bad-habit-title').value = habit.title;
    document.getElementById('bad-habit-donation').value = habit.donationPenalty || '';
    document.getElementById('btn-save-bad-habit').innerText = 'Save Changes';
    document.getElementById('btn-cancel-edit-bad-habit').style.display = 'block';
    openModal('bad-habit-modal');
}

function cancelEditBadHabit() {
    document.getElementById('bad-habit-form-title').innerText = '🚫 Add Bad Habit';
    document.getElementById('bad-habit-id').value = '';
    document.getElementById('bad-habit-title').value = '';
    document.getElementById('bad-habit-donation').value = '';
    document.getElementById('btn-save-bad-habit').innerHTML = 'Save Bad Habit';
    document.getElementById('btn-cancel-edit-bad-habit').style.display = 'none';
}

function logBadHabit(id, event, customDateKey = null) {
    const habit = badHabits.find(h => h.id === id); if (!habit) return;
    const cleanBefore = customDateKey ? 0 : cleanRun(habit);
    if (event) triggerSadEffect(event);
    let addedPenalty = 0; let coveredSurplus = 0;
    if (habit.donationPenalty > 0) { 
        const penaltyRes = applyPenalty(habit.donationPenalty);
        addedPenalty = penaltyRes.addedToPending;
        coveredSurplus = penaltyRes.coveredBySurplus;
    }
    habit.annualCount++;
    
    const logTime = customDateKey ? getDayBounds(customDateKey).noon : Date.now();
    const dateKeyUsed = customDateKey || toDateKey(Date.now());
    let newLog = { id: Date.now().toString(), taskId: habit.id, category: 'habits', timestamp: logTime, habitDateKey: dateKeyUsed, title: `Logged Bad (${dateKeyUsed}): ` + habit.title, actionType: 'bad', amount: 1, donationAdded: addedPenalty, coveredBySurplus: coveredSurplus };
    activityHistory.push(newLog);
    syncToGoogleSheets(newLog);
    if (event) {
        const fine = habit.donationPenalty > 0 ? ` ₹${habit.donationPenalty} added to the charity wallet.` : '';
        showToast(cleanBefore >= 2 ? `${cleanBefore} clean days ended. Day one starts again.${fine}` : `Slip logged for ${habit.title}.${fine}`, sealIcon('cracked'), 'loss');
    }

    saveData(); renderHabits(); if (document.getElementById('tab-dashboard').classList.contains('active')) updateDashboard();
}

function deleteBadHabit(id) { showConfirmSheet("Delete this bad habit tracker?", { title: 'Delete Vice', icon: '🗑️', okText: 'Delete', danger: true }).then(ok => { if (ok) { markDeleted(id); badHabits = badHabits.filter(h => h.id !== id); saveData(); renderHabits(); } }); }

function renderBadHabits() {
    const container = document.getElementById('bad-habit-list-container'); if (!container) return; container.innerHTML = '';
    if (badHabits.length === 0) { container.innerHTML = '<p style="color:var(--muted); text-align:center;">No bad habits tracked yet.</p>'; return; }

    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

    badHabits.forEach(habit => {
        const div = document.createElement('div'); div.className = 'task-item bad-log';
        let donationHtml = habit.donationPenalty ? `<span class="badge donation">💸 Penalty: ₹${habit.donationPenalty}</span>` : ``;
        
        const todayLogs = activityHistory.filter(h => h.taskId === habit.id && h.actionType === 'bad' && h.timestamp >= startOfDay);
        const timesDoneToday = todayLogs.reduce((sum, log) => sum + (log.amount || 1), 0);
        let doneTodayHtml = timesDoneToday > 0 ? `<span class="badge" style="background:rgba(255, 82, 82, 0.2); color:var(--danger);">⚠️ Logged Today: ${timesDoneToday}</span>` : '';
        const { currentStreak: bCurr, longestStreak: bLong } = computeHabitStreak(habit.id, 'bad');
        const badStreakHtml = bCurr > 0 ? `<span class="badge" style="background:rgba(3,218,198,0.12); color:var(--success); border:1px solid rgba(3,218,198,0.3);">🛡️ ${bCurr}d clean${bLong > bCurr ? ` (best: ${bLong}d)` : ''}</span>` : (bLong > 0 ? `<span class="badge" style="background:var(--surface-2); color:var(--muted);">Best clean: 🛡️${bLong}d</span>` : '');

        let pills = '';
        for (let d = 6; d >= 0; d--) {
            const pDate = new Date(startOfDay - d * 86400000);
            const dKey = toDateKey(pDate);
            const dayShort = d === 0 ? 'Today' : pDate.toLocaleDateString(undefined, { weekday: 'short' });
            const countDay = activityHistory.filter(h => h.taskId === habit.id && h.actionType === 'bad' && isLogOnDateKey(h, dKey)).reduce((s, l) => s + (l.amount || 1), 0);
            const pClass = countDay > 0 ? 'missed' : 'done';
            const pIcon = countDay > 0 ? `⚠️${countDay}` : '🛡️';
            pills += `<span class="day-pill ${pClass}" onclick="openHabit30DayModal('${habit.id}', 'bad', '${dKey}')" title="Inspect ${dKey}">${pIcon} ${dayShort}</span>`;
        }

        div.innerHTML = `
            <div class="task-header">
                <div>
                    <div class="task-title" style="color:var(--bad);">${escapeHTML(habit.title)}</div>
                    <div class="task-badges"><span class="badge" style="background:var(--surface-2); color:var(--text);">Annual Total: ${habit.annualCount}</span>${donationHtml}${doneTodayHtml}${badStreakHtml}</div>
                </div>
                <div class="task-controls">
                    <button class="btn-icon" onclick="openHabit30DayModal('${habit.id}', 'bad')" title="30-Day Vice History">📅</button>
                    <button class="btn-icon" onclick="editBadHabit('${habit.id}')">✏️</button>
                    <button class="btn-icon" onclick="deleteBadHabit('${habit.id}')">🗑️</button>
                </div>
            </div>
            <div class="mini-week-strip">${pills}</div>
            <div class="task-action-row"><button class="btn-task-action bad" onclick="logBadHabit('${habit.id}', event)">+1 Log Occurrence</button></div>
        `;
        container.appendChild(div);
    });
}

function openHabit30DayModal(habitId, kind = 'good', initialDateKey = null) {
    const list = kind === 'good' ? goodHabits : badHabits;
    const habit = list.find(h => h.id === habitId);
    if (!habit) return;

    active30DayHabitId = habitId;
    active30DayHabitKind = kind;

    const titleEl = document.getElementById('habit-30day-title');
    titleEl.innerText = `${kind === 'good' ? '🌟' : '🚫'} ${habit.title} (Last 30 Days)`;
    titleEl.style.color = kind === 'good' ? 'var(--success)' : 'var(--bad)';

    const grid = document.getElementById('habit-30day-grid');
    const summaryEl = document.getElementById('habit-30day-summary');
    grid.innerHTML = '';

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const todayKey = toDateKey(todayStart);

    if (!selectedHabit30DayDateKey || initialDateKey) {
        selectedHabit30DayDateKey = initialDateKey || todayKey;
    }

    let activeDays = 0;
    let totalCount30 = 0;

    for (let i = 29; i >= 0; i--) {
        const cellDate = new Date(todayStart - i * 86400000);
        const dateKey = toDateKey(cellDate);
        const shortLabel = cellDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
        const weekdayLabel = cellDate.toLocaleDateString(undefined, { weekday: 'short' });

        const logs = activityHistory.filter(h => h.taskId === habit.id && h.actionType === kind && isLogOnDateKey(h, dateKey));
        const count = logs.reduce((s, l) => s + (l.amount || 1), 0);

        const cell = document.createElement('div');
        let statusClass = 'status-unlogged';
        let iconHtml = '⚪';
        let metaHtml = '0';

        if (kind === 'good') {
            if (count > 0) {
                activeDays++;
                totalCount30 += count;
                statusClass = 'status-done';
                iconHtml = '🌟';
                metaHtml = `+${count}x`;
            } else {
                metaHtml = i === 0 ? 'Today' : '—';
            }
        } else {
            if (count > 0) {
                activeDays++;
                totalCount30 += count;
                statusClass = 'status-missed';
                iconHtml = '⚠️';
                metaHtml = `${count}x`;
            } else {
                statusClass = 'status-done';
                iconHtml = '🛡️';
                metaHtml = 'Clean';
            }
        }

        const isSelected = (dateKey === selectedHabit30DayDateKey);
        cell.className = `cal-day-card ${statusClass} ${isSelected ? 'selected-day' : ''}`;
        cell.innerHTML = `
            <div class="cal-date-top">${shortLabel}</div>
            <div class="cal-weekday">${weekdayLabel}</div>
            <div class="cal-icon-mid">${iconHtml}</div>
            <div class="cal-meta-bot">${metaHtml}</div>
        `;
        cell.onclick = () => {
            selectedHabit30DayDateKey = dateKey;
            openHabit30DayModal(habit.id, kind, dateKey);
        };
        grid.appendChild(cell);
    }

    if (kind === 'good') {
        summaryEl.innerHTML = `
            <span class="badge done-badge">🌟 Active Days: ${activeDays}/30</span>
            <span class="badge target">Total Logged (30d): ${totalCount30}x</span>
            <span class="badge done-badge">🌟 Surplus Wallet: ₹${charityData.surplus || 0}</span>
        `;
    } else {
        summaryEl.innerHTML = `
            <span class="badge done-badge">🛡️ Clean Days: ${30 - activeDays}/30</span>
            <span class="badge" style="background:rgba(255,82,82,0.16); color:var(--danger);">⚠️ Triggered Days: ${activeDays} (${totalCount30}x)</span>
            <span class="badge donation">⚖️ Pending Penalty: ₹${charityData.pending || 0}</span>
        `;
    }

    renderHabit30DayInspector(habit, kind, selectedHabit30DayDateKey);
    openModal('habit-30day-modal');
}

function renderHabit30DayInspector(habit, kind, dateKey) {
    const inspector = document.getElementById('habit-30day-inspector');
    if (!inspector || !habit || !dateKey) return;

    const logs = activityHistory.filter(h => h.taskId === habit.id && h.actionType === kind && isLogOnDateKey(h, dateKey));
    const count = logs.reduce((s, l) => s + (l.amount || 1), 0);

    const [y, m, d] = dateKey.split('-').map(Number);
    const readableDate = new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'short', day: 'numeric' });

    inspector.style.display = 'block';
    inspector.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:12px;">
            <div>
                <div style="font-size:0.8rem; color:var(--text-muted);">Selected Date</div>
                <div style="font-size:1.05rem; font-weight:800; color:${kind === 'good' ? 'var(--success)' : 'var(--bad)'};">${readableDate}</div>
            </div>
            <span class="badge ${count > 0 ? (kind === 'good' ? 'done-badge' : 'donation') : 'target'}" style="margin:0;">
                Logged on this date: ${count}x
            </span>
        </div>
        <div style="display:flex; gap:10px; flex-wrap:wrap;">
            <button onclick="logHabitOnDate('${habit.id}', '${kind}', '${dateKey}')" style="background:${kind === 'good' ? 'var(--success)' : 'var(--bad)'}; color:#fff; flex:1; margin:0;">
                ➕ Log +1 on ${dateKey}
            </button>
            ${count > 0 ? `
                <button onclick="undoHabitDayLog('${habit.id}', '${kind}', '${dateKey}')" style="background:rgba(255, 82, 82, 0.16); color:var(--danger); border:1px solid rgba(255, 82, 82, 0.4); flex:1; margin:0;">
                    ↩️ Undo Last Entry (${dateKey})
                </button>
            ` : ''}
        </div>
    `;
}

function logHabitOnDate(habitId, kind, dateKey) {
    if (kind === 'good') {
        logGoodHabit(habitId, null, dateKey);
    } else {
        logBadHabit(habitId, null, dateKey);
    }
    openHabit30DayModal(habitId, kind, dateKey);
}

function undoHabitDayLog(habitId, kind, dateKey) {
    const logs = activityHistory.filter(h => h.taskId === habitId && h.actionType === kind && isLogOnDateKey(h, dateKey));
    if (logs.length === 0) return;

    const entry = logs[logs.length - 1];
    if (kind === 'bad') {
        const habit = badHabits.find(h => h.id === entry.taskId);
        if (habit) habit.annualCount = Math.max(0, habit.annualCount - (entry.amount || 1));
        refundPenaltyFromLog(entry);
    } else if (kind === 'good') {
        const habit = goodHabits.find(h => h.id === entry.taskId);
        if (habit) habit.annualCount = Math.max(0, habit.annualCount - (entry.amount || 1));
        if (entry.pointsAdded) bonusPoints = Math.max(0, bonusPoints - entry.pointsAdded);
        if (entry.penaltyReduced) charityData.pending += entry.penaltyReduced;
        if (entry.surplusAdded) charityData.surplus = Math.max(0, (charityData.surplus || 0) - entry.surplusAdded);
    }

    syncToGoogleSheets({ actionType: 'undo', id: entry.id });
    markDeleted(entry.id);
    activityHistory = activityHistory.filter(h => h.id !== entry.id);

    saveData();
    render();
    openHabit30DayModal(habitId, kind, dateKey);
}

function renderHabits() {
    renderGoodHabits(); renderBadHabits();
    const el = document.getElementById('filter-habits-count'); if (el) el.innerText = (goodHabits.length + badHabits.length) || '';
}

// ==========================================
// DEEN TAB DIRECT LOGGING & RENDERING
// ==========================================
function logSwalathDirect() {
    const forId = document.getElementById('swalath-for')?.value;
    if (forId) {
        const idx = (deenData.dhikr || []).findIndex(d => d.id === forId);
        const amt = parseInt(document.getElementById('swalath-input-amount').value) || 0;
        if (idx >= 0 && amt > 0) { logDhikrAmount(idx, amt); return; }
    }
    const input = document.getElementById('swalath-input-amount');
    const amount = parseInt(input ? input.value : 100) || 0;
    if (amount <= 0) return alert("Please enter a valid amount.");
    logSwalathAmount(amount);
    if (input) input.value = '100';
}
// extra: fields saved on the log, e.g. { viaTask } when it was logged by ticking a task.
function logSwalathAmount(amount, extra) {
    if (!deenData.swalathStats) deenData.swalathStats = { total: 0 };
    deenData.swalathStats.total += amount;

    let newLog = { 
        id: Date.now().toString(), 
        taskId: 'swalath-direct', 
        category: 'deen', 
        timestamp: Date.now(), 
        title: `Logged Swalath (+${amount})`, 
        actionType: 'deen_swalath', 
        amount: amount,
        ...(extra || {})
    };
    activityHistory.push(newLog);
    syncToGoogleSheets(newLog);
    feedSwalathTasks();

    sealBurst('gain');
    saveData();
    render();
    return newLog;
}

function logHizbDirect() {
    const input = document.getElementById('hizb-input-amount');
    const amount = parseFloat(input ? input.value : 1) || 0;
    if (amount <= 0) return alert("Please enter a valid Hizb amount.");
    logHizbAmount(amount);
    if (input) input.value = '1';
}
function logHizbAmount(amount, label, extra) {
    const juzDone = extra && extra.juzDone; if (juzDone) { extra = { ...extra }; delete extra.juzDone; }

    if (!deenData.quranStats) deenData.quranStats = { totalHizb: 0, totalJuz: 0, totalKhatm: 0 };
    const juzBefore = Math.floor((deenData.quranStats.totalHizb || 0) / 2);
    deenData.quranStats.totalHizb += amount;
    deenData.quranStats.totalJuz = Math.floor(deenData.quranStats.totalHizb / 2);
    deenData.quranStats.totalKhatm = Math.floor(deenData.quranStats.totalHizb / 60);

    let newLog = { 
        id: Date.now().toString(), 
        taskId: 'hizb-direct', 
        category: 'deen', 
        timestamp: Date.now(), 
        title: label ? `${label} (+${amount} hizb)` : `Logged Hizb (+${amount})`, 
        actionType: 'deen_hizb', 
        amount: amount,
        ...(extra || {})
    };
    activityHistory.push(newLog);
    syncToGoogleSheets(newLog);
    feedSwalathTasks(); // also ticks a daily Hizb / Quran task
    if (juzDone && juzDone.length) { clearTimeout(juzPromptT); juzPromptT = setTimeout(() => openJuzDuaSheet(0, juzDone), 700); }
    else noteJuzProgress(juzBefore);

    sealBurst('gain');
    saveData();
    render();
    return newLog;
}

// ==========================================
// UNDO, BACKUP & FILTERED HISTORY MODAL
// ==========================================
function exportDataBackup() {
    const backup = {
        exportedAt: new Date().toISOString(),
        lastModified: lastModifiedLocal,
        tasks,
        history: activityHistory,
        badHabits,
        goodHabits,
        bonusPoints,
        charity: charityData,
        deen: deenData,
        budget: budgetData,
        backlog: backlogData,
        archivedTasks,
        journal: journalData,
        weeklyGoal: weeklyGoalData,
        deletedIds,
        extra: extraData,
        settings: collectSettings()
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hisab_backup_${toDateKey(Date.now())}.json`;
    a.click();
    URL.revokeObjectURL(url);
    localStorage.setItem('hisab_last_backup', String(Date.now()));
    if (typeof renderBackupNudge === 'function') { renderBackupNudge(); updateBackupStatusLine(); }
    showToast('Backup saved to your downloads', '💾');
}

function importDataBackup(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const parsed = JSON.parse(e.target.result);
            showConfirmSheet('Restore this backup? It will be merged with your current data and synced.', { title: 'Restore backup', icon: '📂', okText: 'Restore' }).then(ok => {
                if (!ok) return;
                applyCloudPayload(parsed);
                saveData(); render(); openHistory(currentHistoryFilter);
                showToast('Backup restored', '✅');
            });
        } catch (err) {
            showToast('Invalid backup file: ' + err.message, '⚠️');
        }
        event.target.value = '';
    };
    reader.readAsText(file);
}

function undoAction(historyId) {
    const entry = activityHistory.find(h => h.id === historyId); if (!entry) return;
    
    showConfirmSheet(`Undo <b>${escapeHTML(entry.title)}</b>? Balances and targets will be reversed.`, { title: 'Undo entry', icon: '↩️', okText: 'Undo', danger: true }).then(ok => {
    if (ok) {
        if (entry.actionType === 'expense') {
            const expId = entry.expenseId || entry.id;
            budgetData.expenses = budgetData.expenses.filter(e => e.id !== expId);
            (budgetData.bills || []).forEach(b => { for (const k of Object.keys(b.paid || {})) if (b.paid[k] === expId) delete b.paid[k]; });
        }
        if (entry.actionType === 'debt') removeDebt(String(entry.id).replace(/l$/, ''));
        if (entry.actionType === 'income') removeIncome(String(entry.id).replace(/l$/, ''));
        if (entry.actionType === 'zakat_paid') { const z = zakatData(); z.payments = z.payments.filter(p => String(p.id) !== String(entry.id)); }
        if (entry.actionType === 'repayment') {
            const d = (budgetData.debts || []).find(x => String(x.id) === String(entry.taskId));
            if (d) {
                const i = (d.payments || []).findIndex(pay => pay.logId === entry.id || (Number(pay.amount) === Number(entry.amount) && Number(pay.date) === Number(entry.timestamp)));
                if (i >= 0) d.payments.splice(i, 1);
                d.repaid = Math.max(0, (d.repaid || 0) - (Number(entry.amount) || 0));
            }
        }
        if (entry.actionType === 'complete' || entry.actionType === 'missed') {
            const task = tasks.find(t => t.id === entry.taskId);
            
            if (task) { 
                task.currentTarget += entry.amount; 
                task.isCompleted = task.currentTarget <= 0; 
                if (entry.actionType === 'complete' && task.isMaxOnceDaily) { 
                    task.lastCompletedDay = ''; 
                } 
                if (entry.actionType === 'complete') {
                    if (entry.linkKey) onLinkedTickUndone(entry);
                    if (entry.linkedLogId) reverseTaskSource(entry); // a mirrored tick never added to the Deen totals; undo the Deen entry if this tick made it
                    else if (!entry.noDeen) applyDeenAutomation(task.title, -entry.amount);
                    if (entry.penaltyRefunded && entry.penaltyRefunded > 0) {
                        applyPenalty(entry.penaltyRefunded);
                    }
                }
            } else if (entry.category === 'deen' && entry.taskId && entry.taskId.startsWith('dhikr-')) {
                const dk = (entry.dhikrId && (deenData.dhikr || []).find(x => x.id === entry.dhikrId)) || (deenData.dhikr || [])[parseInt(entry.taskId.replace('dhikr-', ''))];
                if (dk) {
                    dk.current = Math.max(0, (dk.current || 0) - entry.amount);
                    dk.completed = dk.current >= dk.target;
                }
            }
        } 
        else if (entry.actionType === 'deen_swalath') {
            if (!deenData.swalathStats) deenData.swalathStats = { total: 0 };
            deenData.swalathStats.total = Math.max(0, deenData.swalathStats.total - entry.amount);
        }
        else if (entry.actionType === 'deen_qada_done') {
            const pr = String(entry.title || '').replace(/^Qada prayed:\s*/i, '').trim();
            if (deenData.qada && deenData.qada[pr] !== undefined) deenData.qada[pr] += Number(entry.amount) || 1;
        }
        else if (entry.actionType === 'deen_hizb') {
            if (!deenData.quranStats) deenData.quranStats = { totalHizb: 0, totalJuz: 0, totalKhatm: 0 };
            deenData.quranStats.totalHizb = Math.max(0, deenData.quranStats.totalHizb - entry.amount);
            deenData.quranStats.totalJuz = Math.floor(deenData.quranStats.totalHizb / 2);
            deenData.quranStats.totalKhatm = Math.floor(deenData.quranStats.totalHizb / 60);
        }
        else if (entry.actionType === 'bad') {
            const habit = badHabits.find(h => h.id === entry.taskId); if (habit) { habit.annualCount = Math.max(0, habit.annualCount - entry.amount); }
        }
        else if (entry.actionType === 'good') {
            const habit = goodHabits.find(h => h.id === entry.taskId); if (habit) { habit.annualCount = Math.max(0, habit.annualCount - entry.amount); }
            if (entry.pointsAdded) bonusPoints = Math.max(0, bonusPoints - entry.pointsAdded);
            if (entry.penaltyReduced) charityData.pending += entry.penaltyReduced;
            if (entry.surplusAdded) charityData.surplus = Math.max(0, (charityData.surplus || 0) - entry.surplusAdded);
        }
        
        if (entry.donationAdded) { charityData.pending = Math.max(0, charityData.pending - entry.donationAdded); }
        if (entry.coveredBySurplus) { charityData.surplus = (charityData.surplus || 0) + entry.coveredBySurplus; }
        
        syncToGoogleSheets({ actionType: 'undo', id: historyId });
        
        markDeleted(historyId);
        activityHistory = activityHistory.filter(h => h.id !== historyId);
        undoLinkedTicks(historyId);
        saveData(); render(); openHistory(currentHistoryFilter); 
    }
    });
}

function filterHistory(category, btnElement) {
    currentHistoryFilter = category;
    if (btnElement) {
        document.querySelectorAll('.hist-filter-btn').forEach(btn => btn.classList.remove('active'));
        btnElement.classList.add('active');
    }
    openHistory(category);
}

function openHistory(filter = 'all') {
    document.getElementById('history-modal').style.display = 'block'; const list = document.getElementById('history-list'); list.innerHTML = '';
    
    let filteredHistory = activityHistory;
    if (filter !== 'all') {
        filteredHistory = activityHistory.filter(h => (h.category || 'tasks') === filter);
    }

    if (filteredHistory.length === 0) { list.innerHTML = '<div class="empty-state">Nothing logged here yet.</div>'; return; }
    
    const sorted = [...filteredHistory].sort((a, b) => b.timestamp - a.timestamp);
    const MAX = 300;
    const html = sorted.slice(0, MAX).map(item => {
        const date = new Date(item.timestamp).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
        const neg = item.actionType === 'bad' || item.actionType === 'missed' || item.actionType === 'expense';
        const details = [];
        if (item.donationAdded) details.push(`<span style="color:var(--amber)">+₹${item.donationAdded} penalty</span>`);
        if (item.coveredBySurplus) details.push(`<span style="color:var(--green)">₹${item.coveredBySurplus} covered by surplus</span>`);
        if (item.penaltyRefunded) details.push(`<span style="color:var(--green)">₹${item.penaltyRefunded} refunded</span>`);
        if (item.pointsAdded) details.push(`<span style="color:var(--green)">+${item.pointsAdded} points</span>`);
        if (item.penaltyReduced) details.push(`<span style="color:var(--green)">−₹${item.penaltyReduced} penalty</span>`);
        if (item.surplusAdded) details.push(`<span style="color:var(--green)">+₹${item.surplusAdded} surplus</span>`);
        if (item.note) details.push(`<span class="muted">“${escapeHTML(item.note)}”</span>`);
        const fulfill = (item.actionType === 'missed' && item.taskId)
            ? `<button class="btn-sm" onclick="closeHistory(); openTask30DayModal('${item.taskId}', '${item.missedDateKey || toDateKey(item.timestamp)}')">Complete late & refund</button>` : '';
        return `<div class="history-item ${neg ? 'neg' : ''}">
            <div class="t">${escapeHTML(item.title)}</div>
            <div class="d">${date}${item.amount && item.amount !== 1 ? ` · ${fmtNum(item.amount)}` : ''}</div>
            ${details.length ? `<div class="x" style="display:flex; gap:10px; flex-wrap:wrap;">${details.join('')}</div>` : ''}
            <div class="a">${fulfill}<button class="btn-sm btn-secondary" onclick="openLogEdit('${item.id}')">${svgIcon('pen', 'icon icon-sm')}Edit</button><button class="btn-sm btn-secondary" onclick="undoAction('${item.id}')">${svgIcon('history', 'icon icon-sm')}Undo</button></div>
        </div>`;
    }).join('');
    list.innerHTML = html + (sorted.length > MAX ? `<div class="muted" style="text-align:center; font-size:12.5px; padding:10px;">Showing latest ${MAX} of ${sorted.length}. Export a backup for the full log.</div>` : '');
}
function closeHistory() { document.getElementById('history-modal').style.display = 'none'; }

// ---------- Edit any logged entry ----------
let logEditFromHistory = false;
function openLogEdit(id) {
    const h = activityHistory.find(x => String(x.id) === String(id)); if (!h) return;
    logEditFromHistory = document.getElementById('history-modal').style.display === 'block';
    // Money entries open their own editor so the record and its log stay in step.
    const base = String(h.id).replace(/l$/, '');
    const go = fn => { closeHistory(); fn(); };
    if (h.actionType === 'expense' && (budgetData.expenses || []).some(e => String(e.id) === String(h.expenseId || h.id))) return go(() => openExpenseModal(h.expenseId || h.id));
    if (h.actionType === 'debt' && (budgetData.debts || []).some(d => String(d.id) === base)) return go(() => openDebtModal(null, null, base));
    if (h.actionType === 'income' && (budgetData.income || []).some(i => String(i.id) === base)) return go(() => openIncomeModal({ editId: base }));
    if (h.actionType === 'zakat_paid' && zakatData().payments.some(p => String(p.id) === String(h.id))) return go(() => openZakatPay(null, h.id));
    if (h.actionType === 'repayment') {
        const d = (budgetData.debts || []).find(x => String(x.id) === String(h.taskId));
        const i = d ? (d.payments || []).findIndex(pay => pay.logId === h.id || (Number(pay.amount) === Number(h.amount) && Number(pay.date) === Number(h.timestamp))) : -1;
        if (i >= 0) return go(() => openRepayEdit(d.id, i));
    }
    const noAmount = ['missed', 'add_backlog'].includes(h.actionType);
    document.getElementById('log-edit-id').value = h.id;
    document.getElementById('log-edit-title').innerText = h.title || 'Entry';
    document.getElementById('log-edit-amount-wrap').style.display = noAmount ? 'none' : '';
    document.getElementById('log-edit-amount').value = h.amount ?? 1;
    document.getElementById('log-edit-amount-label').innerText = h.actionType === 'complete' ? 'Amount done' : (String(h.actionType).startsWith('deen_') ? 'Count' : 'Amount');
    const d = new Date(Number(h.timestamp) || Date.now());
    document.getElementById('log-edit-date').value = toDateKey(d.getTime());
    document.getElementById('log-edit-time').value = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    document.getElementById('log-edit-note').value = h.note || '';
    hijriHint('log-edit-date', 'log-edit-hijri');
    document.getElementById('log-edit-hint').innerText = h.actionType === 'complete' && h.taskId && tasks.some(t => t.id === h.taskId)
        ? 'Changing the amount also updates the task\'s remaining target.' : '';
    closeHistory();
    openModal('log-edit-modal');
}
function saveLogEdit() {
    const h = activityHistory.find(x => String(x.id) === String(document.getElementById('log-edit-id').value)); if (!h) return closeModal('log-edit-modal');
    const noAmount = ['missed', 'add_backlog'].includes(h.actionType);
    const old = Number(h.amount) || 0;
    const amt = noAmount ? old : parseFloat(document.getElementById('log-edit-amount').value);
    if (!noAmount && !(amt > 0)) return alert('Enter an amount greater than 0.');
    const dk = document.getElementById('log-edit-date').value, tm = document.getElementById('log-edit-time').value || '12:00';
    const ts = dk ? new Date(`${dk}T${tm}:00`).getTime() : h.timestamp;
    const delta = amt - old;
    if (delta) {
        if (h.actionType === 'complete') {
            const task = tasks.find(t => t.id === h.taskId);
            if (task) { task.currentTarget = Math.max(0, (task.currentTarget || 0) - delta); task.isCompleted = task.currentTarget <= 0; applyDeenAutomation(task.title, delta); }
            else if (String(h.taskId || '').startsWith('dhikr-')) {
                const dk2 = (h.dhikrId && (deenData.dhikr || []).find(x => x.id === h.dhikrId)) || (deenData.dhikr && deenData.dhikr[parseInt(String(h.taskId).replace('dhikr-', ''))]);
                if (dk2) { dk2.current = Math.max(0, (dk2.current || 0) + delta); dk2.completed = dk2.current >= dk2.target; }
            }
        } else if (h.actionType === 'deen_swalath') {
            if (!deenData.swalathStats) deenData.swalathStats = { total: 0 };
            deenData.swalathStats.total = Math.max(0, (deenData.swalathStats.total || 0) + delta);
        } else if (h.actionType === 'deen_hizb') {
            if (!deenData.quranStats) deenData.quranStats = { totalHizb: 0, totalJuz: 0, totalKhatm: 0 };
            const q = deenData.quranStats; q.totalHizb = Math.max(0, (q.totalHizb || 0) + delta); q.totalJuz = Math.floor(q.totalHizb / 2); q.totalKhatm = Math.floor(q.totalHizb / 60);
        } else if (h.actionType === 'deen_qada') {
            const prayer = String(h.title || '').replace(/^Qada:\s*/i, '').trim();
            if (deenData.qada && deenData.qada[prayer] !== undefined) deenData.qada[prayer] = Math.max(0, deenData.qada[prayer] + delta);
        } else if (h.actionType === 'bad' || h.actionType === 'good') {
            const habit = (h.actionType === 'bad' ? badHabits : goodHabits).find(x => x.id === h.taskId);
            if (habit) habit.annualCount = Math.max(0, (habit.annualCount || 0) + delta);
        }
    }
    h.amount = amt;
    if (ts && ts !== h.timestamp) {
        h.timestamp = ts;
        if (h.fulfilledDateKey) h.fulfilledDateKey = toDateKey(ts);
        if (h.missedDateKey) h.missedDateKey = toDateKey(ts);
    }
    const note = document.getElementById('log-edit-note').value.trim();
    if (note) h.note = note; else delete h.note;
    h.updatedAt = freshStamp();
    closeModal('log-edit-modal'); saveData(); render();
    showToast('Entry updated', '✏️');
    if (logEditFromHistory) openHistory(currentHistoryFilter);
}
function undoFromLogEdit() {
    const id = document.getElementById('log-edit-id').value;
    closeModal('log-edit-modal');
    undoAction(id);
}

// ==========================================
// DASHBOARD & DUAL CHARTS
// ==========================================

// ==========================================
// PROGRESS RINGS & HEATMAP ENGINES
// ==========================================
function createProgressRing(pct, color, label) {
    const r = 32;
    const circ = 2 * Math.PI * r;
    const offset = circ - (Math.min(pct, 100) / 100) * circ;
    return `
        <div class="progress-ring-container">
            <svg class="progress-ring-svg" width="80" height="80" viewBox="0 0 80 80">
                <circle class="progress-ring-track" cx="40" cy="40" r="${r}"/>
                <circle class="progress-ring-fill" cx="40" cy="40" r="${r}"
                    stroke="${color}"
                    stroke-dasharray="${circ}"
                    stroke-dashoffset="${offset}"/>
            </svg>
            <div class="progress-ring-label" style="color:${color};">${Math.round(pct)}%<br><span style="font-size:0.6rem;color:var(--text-muted);">${label}</span></div>
        </div>
    `;
}

function renderHeatmap() {
    let heatmapCard = document.getElementById('heatmap-card');
    if (!heatmapCard) {
        heatmapCard = document.createElement('div');
        heatmapCard.id = 'heatmap-card';
        heatmapCard.className = 'bento-stat-card';
        heatmapCard.style = 'margin-bottom:20px;';
        const dashTab = document.getElementById('tab-dashboard');
        if (dashTab) {
            const grid = dashTab.querySelector('.dashboard-grid');
            if (grid) dashTab.insertBefore(heatmapCard, grid);
        }
    }

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const totalDays = 84;
    const totalTasks = tasks.filter(t => t.type === 'daily').length || 1;

    const intensityMap = {};
    for (let i = 0; i < totalDays; i++) {
        const d = new Date(todayStart - (totalDays - 1 - i) * 86400000);
        const dk = toDateKey(d);
        const count = activityHistory.filter(h => h.actionType === 'complete' && h.category === 'tasks' && (h.fulfilledDateKey === dk || toDateKey(h.timestamp) === dk)).length;
        const pct = Math.min(count / Math.max(totalTasks, 1), 1);
        intensityMap[dk] = pct === 0 ? 0 : pct <= 0.25 ? 1 : pct <= 0.5 ? 2 : pct <= 0.75 ? 3 : 4;
    }

    let weeksHtml = '';
    let labelsHtml = '';
    for (let w = 0; w < 12; w++) {
        let weekHtml = '<div class="heatmap-week">';
        const weekStart = new Date(todayStart - (11 - w) * 7 * 86400000);
        const monthLabel = weekStart.toLocaleDateString(undefined, { month: 'short' });
        labelsHtml += `<div class="heatmap-week-label">${w % 3 === 0 ? monthLabel : ''}</div>`;
        for (let d = 0; d < 7; d++) {
            const dayDate = new Date(weekStart.getTime() + d * 86400000);
            const dk = toDateKey(dayDate);
            const intensity = intensityMap[dk] || 0;
            const dayName = dayDate.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
            weekHtml += `<div class="heatmap-day" data-intensity="${intensity}" title="${dayName}: ${intensity === 0 ? 'No activity' : intensity === 4 ? 'All daily targets met' : 'Partial'}" onclick="filterHistory('tasks')"></div>`;
        }
        weekHtml += '</div>';
        weeksHtml += weekHtml;
    }

    heatmapCard.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; flex-wrap:wrap; gap:8px;">
            <h3 style="margin:0; font-size:0.95rem; color:var(--text-muted);">📅 12-Week Activity Heatmap</h3>
            <div style="display:flex; align-items:center; gap:5px; font-size:0.72rem; color:var(--text-muted);">
                Less <div style="width:10px;height:10px;border-radius:2px;background:var(--card-elevated);display:inline-block;margin:0 2px;"></div>
                <div style="width:10px;height:10px;border-radius:2px;background:rgba(3,218,198,0.2);display:inline-block;margin:0 2px;"></div>
                <div style="width:10px;height:10px;border-radius:2px;background:rgba(3,218,198,0.65);display:inline-block;margin:0 2px;"></div>
                <div style="width:10px;height:10px;border-radius:2px;background:rgba(3,218,198,0.9);display:inline-block;margin:0 2px;"></div> More
            </div>
        </div>
        <div class="heatmap-wrap">
            <div class="heatmap-labels">${labelsHtml}</div>
            <div class="heatmap-grid">${weeksHtml}</div>
        </div>
    `;
}

function renderTodayAgenda() {
    const box = document.getElementById('dash-today-list');
    if (!box) return;
    const now = new Date();
    const sod = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const list = tasks.map(t => ({ t, st: getTaskStatus(t, now) })).filter(({ t, st }) => {
        if (st.isDueToday) return true;
        if (st.isDone && t.type === 'daily' && st.isActiveToday) return true;
        return activityHistory.some(h => h.taskId === t.id && h.actionType === 'complete' && h.timestamp >= sod);
    });
    list.sort((a, b) => {
        if (a.st.isDone !== b.st.isDone) return a.st.isDone ? 1 : -1;
        if (a.st.isOverdue !== b.st.isOverdue) return a.st.isOverdue ? -1 : 1;
        const ar = a.t.reminderTime || '99:99', br = b.t.reminderTime || '99:99';
        if (ar !== br) return ar < br ? -1 : 1;
        return (a.t.sortOrder ?? 0) - (b.t.sortOrder ?? 0);
    });
    const billsDue = dueBillsForAgenda();
    const billsHtml = billsDue.map(({ b, s }) => `
            <div class="agenda-item">
                <button class="agenda-check" onclick="markBillPaid('${b.id}')" aria-label="Mark paid">${svgIcon('check')}</button>
                <div class="agenda-body" onclick="switchTab('budget')">
                    <div class="agenda-title">${escapeHTML(b.name)} <span class="num muted" style="font-weight:600;">₹${Number(b.amount).toLocaleString()}</span></div>
                    <div class="agenda-meta"><span>Bill</span><span class="${s.daysLeft <= 0 ? 'late' : ''}">${Core.dueLabel(s.daysLeft)}</span></div>
                </div>
            </div>`).join('');
    if (list.length === 0 && billsDue.length) { box.innerHTML = billsHtml; return; }
    if (list.length === 0) {
        box.innerHTML = tasks.length === 0
            ? `<div class="muted" style="font-size:14px; padding:6px 2px;">No tasks yet. Add something you want to be reminded about.</div>`
            : `<div class="muted" style="font-size:14px; padding:6px 2px;">Nothing due today. Enjoy the calm ✨</div>`;
        return;
    }
    const nowHM = now.toTimeString().slice(0, 5);
    box.innerHTML = list.slice(0, 8).map(({ t, st }) => {
        const meta = [];
        if (t.type !== 'daily') meta.push(`<span style="text-transform:capitalize">${t.type === 'once' ? 'One-time' : t.type}</span>`);
        if ((t.baseTarget || 1) > 1 || t.type === 'weekly' || t.type === 'monthly') meta.push(`<span class="num">${fmtNum(st.doneAmt)}/${fmtNum(st.target)}</span>`);
        if (st.dueLabel) meta.push(`<span class="${st.isOverdue ? 'late' : ''}">${st.dueLabel}</span>`);
        const rm = Core.reminderMinute(t, getTodayPrayerTimings());
        if (t.snoozedUntil && t.snoozedUntil > Date.now()) meta.push(`<span>😴 ${new Date(t.snoozedUntil).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>`);
        else if (rm != null) meta.push(`<span class="${!st.isDone && Core.minToHm(rm) < nowHM ? 'late' : ''}">${t.prayerAnchor ? escapeHTML(Core.describeAnchor(t.prayerAnchor)) + ' · ' : ''}${Core.minToHm(rm)}</span>`);
        else if (t.prayerAnchor) meta.push(`<span>${escapeHTML(Core.describeAnchor(t.prayerAnchor))}</span>`);
        const sts = subtaskState(t); if (sts.total) meta.push(`<span>☑ ${sts.done}/${sts.total}</span>`);
        return `
            <div class="agenda-item ${st.isDone ? 'done' : ''}">
                <button class="agenda-check" onclick="quickCompleteTask('${t.id}', event)" aria-label="Complete">${svgIcon('check')}</button>
                <div class="agenda-body" onclick="switchTab('tasks'); setTimeout(() => toggleTaskSlider('${t.id}'), 150);">
                    <div class="agenda-title">${escapeHTML(t.title)}</div>
                    ${meta.length ? `<div class="agenda-meta">${meta.join('')}</div>` : ''}
                </div>
            </div>`;
    }).join('') + billsHtml + (list.length > 8 ? `<div style="padding-top:10px;"><button class="btn-sm btn-ghost" onclick="switchTab('tasks')">+${list.length - 8} more</button></div>` : '');
}
window.renderTodayAgenda = renderTodayAgenda;

function updateDashboard() {
    renderHeatmap();
    renderTodayAgenda();

    const spiritContainer = document.getElementById('spiritual-milestones');
    if (spiritContainer) {
        spiritContainer.innerHTML = `
            <div class="milestone" onclick="switchTab('deen')" style="cursor:pointer">
                <div class="l">Quran khatms</div>
                <div class="v" style="color:var(--brand)">${deenData.quranStats?.totalKhatm || 0}</div>
                <div class="s">${deenData.quranStats?.totalJuz || 0} juz · ${fmtNum(deenData.quranStats?.totalHizb || 0)} hizb</div>
            </div>
            <div class="milestone" onclick="switchTab('deen')" style="cursor:pointer">
                <div class="l">Swalath</div>
                <div class="v" style="color:var(--sky)">${(deenData.swalathStats?.total || 0).toLocaleString()}</div>
                <div class="s">Lifetime count</div>
            </div>`;
    }

    const setText = (id, v) => { const el = document.getElementById(id); if (el) el.innerText = v; };
    setText('donation-pending', (charityData.pending || 0).toLocaleString());
    setText('donation-paid', (charityData.paid || 0).toLocaleString());
    setText('display-surplus-wallet', (charityData.surplus || 0).toLocaleString());

    let dTotal = 0, dComp = 0, wTotal = 0, wComp = 0, mTotal = 0, mComp = 0, oTotal = 0, oComp = 0;
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay()).getTime();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const startOfYear = new Date(now.getFullYear(), 0, 1).getTime();

    let dayPts = 0, weekPts = 0, monthPts = 0, yearPts = 0;
    activityHistory.forEach(r => {
        if (r.actionType === 'complete' && r.category === 'tasks') {
            const a = Number(r.amount) || 0;
            if (r.timestamp >= startOfDay) dayPts += a; if (r.timestamp >= startOfWeek) weekPts += a; if (r.timestamp >= startOfMonth) monthPts += a; if (r.timestamp >= startOfYear) yearPts += a;
        }
    });
    tasks.forEach(t => {
        const total = t.totalYearlyTarget || 1; const pending = Math.max(0, t.currentTarget || 0); const completed = Math.max(0, Math.min(total, total - pending));
        if (t.type === 'daily') { dTotal += total; dComp += completed; } if (t.type === 'weekly') { wTotal += total; wComp += completed; } if (t.type === 'monthly') { mTotal += total; mComp += completed; } if (t.type === 'once') { oTotal += total; oComp += completed; }
    });
    const pctOf = (c, t) => t > 0 ? parseFloat(((c / t) * 100).toFixed(1)) : 0;
    const dPct = pctOf(dComp, dTotal), wPct = pctOf(wComp, wTotal), mPct = pctOf(mComp, mTotal), oPct = pctOf(oComp, oTotal);

    let ringsRow = document.getElementById('dashboard-rings-row');
    if (!ringsRow) {
        ringsRow = document.createElement('div');
        ringsRow.id = 'dashboard-rings-row';
        const heat = document.getElementById('heatmap-card');
        if (heat && heat.parentNode) heat.parentNode.insertBefore(ringsRow, heat.nextSibling);
    }
    ringsRow.innerHTML = createProgressRing(dPct, 'var(--brand)', 'Daily') + createProgressRing(wPct, 'var(--indigo)', 'Weekly') + createProgressRing(mPct, 'var(--sky)', 'Monthly') + createProgressRing(oPct, 'var(--orange)', 'One-time');

    setText('day-completed', fmtNum(dayPts)); setText('week-completed', fmtNum(weekPts));
    setText('month-completed', fmtNum(monthPts)); setText('year-completed', fmtNum(yearPts));

    // ---- Today's numbers ----
    const todayKey = toDateKey(now);
    const todaysDaily = tasks.filter(t => t.type === 'daily' && isTaskActiveOn(t, now));
    const completedDailyCount = todaysDaily.filter(t => getTaskStatus(t, now).isDone).length;
    const otherDue = tasks.filter(t => t.type !== 'daily' && getTaskStatus(t, now).isDueToday);
    const pendingDailyCount = todaysDaily.length - completedDailyCount;

    setText('tile-tasks-sub', tasks.length === 0 ? 'No tasks yet'
        : (pendingDailyCount + otherDue.length === 0 ? 'All done for today 🎉' : `${pendingDailyCount + otherDue.length} to do today`));

    // Penalty banner
    const bannerWrap = document.getElementById('dash-penalty-banner-wrap');
    if (bannerWrap) {
        if ((charityData.pending || 0) > 0) {
            bannerWrap.innerHTML = `
                <div class="banner warn">
                    <div class="b-left">
                        <div class="b-icon">${svgIcon('scale')}</div>
                        <div><div class="b-title">Pending charity penalty</div><div class="b-amount">₹${charityData.pending.toLocaleString()}</div></div>
                    </div>
                    <div class="b-actions">
                        ${(charityData.surplus || 0) > 0 ? `<button class="btn-sm btn-secondary" onclick="deductFromSurplus()">Use ₹${Math.min(charityData.surplus, charityData.pending).toLocaleString()} surplus</button>` : ''}
                        <button class="btn-sm" onclick="scrollToCharity(); setTimeout(() => document.getElementById('donation-pay-amount')?.focus(), 400)">Record payment</button>
                    </div>
                </div>`;
        } else {
            bannerWrap.innerHTML = '';
        }
    }

    // Unified daily score
    const completedHabitsCount = (goodHabits || []).filter(h => activityHistory.some(log => log.taskId === h.id && log.actionType === 'good' && (log.habitDateKey === todayKey || toDateKey(log.timestamp) === todayKey))).length;
    const totalHabitsGoal = (goodHabits || []).length;
    const hasDeenActivityToday = activityHistory.some(log => (log.category === 'deen' || (log.actionType && log.actionType.startsWith('deen_'))) && log.timestamp >= startOfDay);
    const hasTodayJournal = !!(journalData && journalData[todayKey] && journalData[todayKey].trim().length > 0);
    const otherDoneToday = tasks.filter(t => t.type !== 'daily' && activityHistory.some(h => h.taskId === t.id && h.actionType === 'complete' && h.timestamp >= startOfDay)).length;

    const taskTotal = todaysDaily.length + otherDue.length + otherDoneToday;
    const taskDone = completedDailyCount + otherDoneToday;
    const totalGoals = taskTotal + totalHabitsGoal + 1 + 1;
    const doneGoals = taskDone + completedHabitsCount + (hasDeenActivityToday ? 1 : 0) + (hasTodayJournal ? 1 : 0);
    const pct = totalGoals > 0 ? Math.min(100, Math.round((doneGoals / totalGoals) * 100)) : 0;

    setText('dash-hero-stats', `${doneGoals} of ${totalGoals} goals done`);
    setText('dash-hero-pct', `${pct}%`);
    const ring = document.getElementById('dash-hero-ring');
    if (ring) { ring.style.strokeDashoffset = String(276.5 * (1 - pct / 100)); ring.closest('.hero-ring')?.classList.toggle('complete', pct >= 100); }
    const heroBar = document.getElementById('dash-hero-bar'); if (heroBar) heroBar.style.width = `${pct}%`;
    maybeSealDay(pct, totalGoals, todayKey);
    renderSealStrip();
    const greetDate = document.getElementById('dash-greeting-date');
    if (greetDate) greetDate.innerHTML = `<span class="greg">${escapeHTML(now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }))}</span><button type="button" class="hijri" onclick="openHijriFromToday()" title="Correct for your local moon sighting">${escapeHTML(Core.hijriLabel(toDateKey(now.getTime()), hijriAdj()))}</button>`;
    const hr = now.getHours();
    const firstName = (currentUser && currentUser.displayName ? currentUser.displayName.split(' ')[0] : '');
    setText('dash-greeting', `${hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening'}${firstName ? ', ' + firstName : ''}`);

    const pill = (ok, icon, label, val, tab) => `<span class="goal-pill ${ok ? 'ok' : ''}" onclick="switchTab('${tab}')">${svgIcon(ok ? 'check' : icon)}${label} <b>${val}</b></span>`;
    const goalsBreakdown = document.getElementById('dash-goals-breakdown');
    if (goalsBreakdown) {
        goalsBreakdown.innerHTML =
            pill(taskTotal > 0 && taskDone >= taskTotal, 'check-square', 'Tasks', `${taskDone}/${taskTotal}`, 'tasks') +
            pill(totalHabitsGoal > 0 && completedHabitsCount >= totalHabitsGoal, 'shield', 'Habits', `${completedHabitsCount}/${totalHabitsGoal}`, 'bad-habits') +
            pill(hasDeenActivityToday, 'moon-star', 'Deen', hasDeenActivityToday ? '✓' : '—', 'deen') +
            pill(hasTodayJournal, 'book', 'Journal', hasTodayJournal ? '✓' : '—', 'journal');
    }

    // Habit streaks
    let maxGoodStreak = 0, maxCleanStreak = 0;
    (goodHabits || []).forEach(h => { const r = dayRun(h.id, 'good'); if (r > maxGoodStreak) maxGoodStreak = r; });
    (badHabits || []).forEach(h => { const { currentStreak } = computeHabitStreak(h.id, 'bad'); if (currentStreak > maxCleanStreak) maxCleanStreak = currentStreak; });
    let bestTaskStreak = 0;
    tasks.filter(t => t.type === 'daily').forEach(t => { const s = dayRun(t.id, 'complete'); if (s > bestTaskStreak) bestTaskStreak = s; });
    const bestStreak = Math.max(maxGoodStreak, bestTaskStreak);
    setText('tile-habits-sub', (maxGoodStreak > 0 || maxCleanStreak > 0) ? `${maxGoodStreak}d streak · ${maxCleanStreak}d clean` : `${(goodHabits || []).length + (badHabits || []).length} habits tracked`);
    setText('dash-streak-pill', bestStreak > 0 ? `${bestStreak}-day streak` : 'Start a streak today');

    const khatmCount = deenData.quranStats?.totalKhatm || 0;
    setText('tile-deen-sub', khatmCount > 0 ? `${khatmCount} khatm · prayers` : 'Prayers & Quran');

    const monthSpent = (budgetData.expenses || []).filter(e => e.date >= startOfMonth).reduce((s, e) => s + (Number(e.amount) || 0), 0);
    setText('tile-budget-sub', monthSpent > 0 ? `₹${monthSpent.toLocaleString()} spent${budgetData.limit ? ` of ₹${Number(budgetData.limit).toLocaleString()}` : ''}` : 'Expenses & debts');
    const pendingSaved = (backlogData || []).filter(b => !b.completed).length;
    setText('tile-saved-sub', pendingSaved > 0 ? `${pendingSaved} to watch/read` : 'Library is clear');
    setText('tile-journal-sub', hasTodayJournal ? 'Written today ✓' : 'Write today\'s entry');
    updatePlayBadges();

    renderDashboardCharts(dPct, wPct, mPct, oPct);
}

function renderDashboardCharts(dPct, wPct, mPct, oPct) {
    if (typeof Chart === 'undefined') return;
    const content = document.getElementById('analytics-content');
    if (!content || content.style.display === 'none') return; // render lazily when visible
    const grid = cssVar('--border'), tick = cssVar('--muted');
    const tCanvas = document.getElementById('tasksProgressChart');
    if (tCanvas) {
        if (tasksProgressChart) tasksProgressChart.destroy();
        tasksProgressChart = new Chart(tCanvas.getContext('2d'), {
            type: 'bar',
            data: { labels: ['Daily', 'Weekly', 'Monthly', 'One-time'], datasets: [{ label: 'Yearly completion (%)', data: [dPct, wPct, mPct, oPct], backgroundColor: cssVar('--brand'), borderRadius: 6, maxBarThickness: 42 }] },
            options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true, max: 100, grid: { color: grid }, ticks: { color: tick, callback: v => v + '%' } }, x: { grid: { display: false }, ticks: { color: tick } } }, plugins: { legend: { display: false } } }
        });
    }
    const bCanvas = document.getElementById('badHabitsChart');
    if (bCanvas && badHabits.length > 0) {
        if (badHabitsChart) badHabitsChart.destroy();
        badHabitsChart = new Chart(bCanvas.getContext('2d'), {
            type: 'bar',
            data: { labels: badHabits.map(h => h.title), datasets: [{ label: 'Occurrences', data: badHabits.map(h => h.annualCount || 0), backgroundColor: cssVar('--rose'), borderRadius: 6, maxBarThickness: 42 }] },
            options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true, grid: { color: grid }, ticks: { color: tick, stepSize: 1 } }, x: { grid: { display: false }, ticks: { color: tick } } }, plugins: { legend: { display: false } } }
        });
    }
}
window.onThemeChanged = () => { try { updateDashboard(); renderBudget(); } catch (e) {} };

// ==========================================
// DEEN TAB
// ==========================================

// ==========================================
// PRAYER TIMES ENGINE (Aladhan API)
// ==========================================
let prayerTimesData = null;
let prayerCountdownInterval = null;

async function loadPrayerTimes() {
    const content = document.getElementById('prayer-times-content');
    if (content) content.innerHTML = '<div style="text-align:center; color:var(--text-muted);">📍 Requesting location...</div>';
    if (!navigator.geolocation) {
        if (content) content.innerHTML = 'Geolocation is not supported by your browser.';
        return;
    }
    navigator.geolocation.getCurrentPosition(async (pos) => {
        const { latitude, longitude } = pos.coords;
        deenData.location = { lat: Math.round(latitude * 1000) / 1000, lng: Math.round(longitude * 1000) / 1000, method: 2, savedAt: Date.now() };
        saveData();
        try {
            if (content) content.innerHTML = '<div style="text-align:center; color:var(--text-muted);">⏳ Fetching prayer times...</div>';
            const d0 = new Date(); const dd = `${String(d0.getDate()).padStart(2, '0')}-${String(d0.getMonth() + 1).padStart(2, '0')}-${d0.getFullYear()}`;
            const resp = await fetch(`https://api.aladhan.com/v1/timings/${dd}?latitude=${latitude}&longitude=${longitude}&method=2`);
            const data = await resp.json();
            if (data.code === 200) {
                prayerTimesData = data.data.timings;
                localStorage.setItem('hisab_prayer_times', JSON.stringify({ timings: prayerTimesData, date: toDateKey(Date.now()) }));
                renderPrayerTimes();
            } else {
                if (content) content.innerHTML = 'Could not fetch prayer times. Please try again.';
            }
        } catch (e) {
            if (content) content.innerHTML = 'Network error fetching prayer times.';
        }
    }, () => {
        if (content) content.innerHTML = 'Location permission denied. Please allow location access.';
    });
}

function renderPrayerTimes() {
    const content = document.getElementById('prayer-times-content');
    if (!content || !prayerTimesData) return;
    const prayers = ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
    const prayerIcons = { Fajr: '🌅', Sunrise: '☀️', Dhuhr: '🌞', Asr: '🌤️', Maghrib: '🌇', Isha: '🌙' };
    let html = '<div style="display:grid; grid-template-columns: repeat(3, 1fr); gap:8px;">';
    prayers.forEach(p => {
        if (!prayerTimesData[p]) return;
        html += `
            <div style="background:var(--card-elevated); padding:10px 8px; border-radius:10px; border:1px solid var(--border); text-align:center;">
                <div style="font-size:1.1rem;">${prayerIcons[p] || '🕌'}</div>
                <div style="font-size:0.72rem; color:var(--text-muted); margin:2px 0;">${p}</div>
                <div style="font-size:0.85rem; font-weight:700; font-family:var(--font-mono); color:var(--deen);">${prayerTimesData[p]}</div>
            </div>
        `;
    });
    html += '</div>';
    content.innerHTML = html;
    startPrayerCountdown();
}

function startPrayerCountdown() {
    if (prayerCountdownInterval) clearInterval(prayerCountdownInterval);
    updatePrayerCountdown();
    prayerCountdownInterval = setInterval(updatePrayerCountdown, 1000);
}

function updatePrayerCountdown() {
    if (!prayerTimesData) return;
    const countdownEl = document.getElementById('next-prayer-countdown');
    const nameEl = document.getElementById('next-prayer-name');
    const textEl = document.getElementById('next-prayer-countdown-text');
    if (!countdownEl || !nameEl || !textEl) return;
    const prayers = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
    const now = new Date();
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    let nextPrayer = null;
    let minDiff = Infinity;
    prayers.forEach(p => {
        if (!prayerTimesData[p]) return;
        const [h, m] = prayerTimesData[p].split(':').map(Number);
        const pMin = h * 60 + m;
        const diff = pMin > nowMinutes ? pMin - nowMinutes : (24 * 60 - nowMinutes + pMin);
        if (diff < minDiff) { minDiff = diff; nextPrayer = { name: p, diff }; }
    });
    if (nextPrayer) {
        countdownEl.style.display = 'block';
        nameEl.innerText = nextPrayer.name;
        const hrs = Math.floor(nextPrayer.diff / 60);
        const mins = nextPrayer.diff % 60;
        textEl.innerText = `${hrs > 0 ? hrs + 'h ' : ''}${mins}m remaining`;
    }
}

// Auto-load cached prayer times if from today
const cachedPrayer = JSON.parse(localStorage.getItem('hisab_prayer_times') || 'null');
if (cachedPrayer && cachedPrayer.date === toDateKey(Date.now())) {
    prayerTimesData = cachedPrayer.timings;
}

let deenViewInit = false;
function renderDeen() {
    if (!deenViewInit) { deenViewInit = true; setDeenView(localStorage.getItem('hisab_deen_view') || 'today'); }
    try { renderSwalathCommitments(); } catch (e) { console.warn(e); }
    if (prayerTimesData) renderPrayerTimes(); 
    if (!deenData.quranStats) deenData.quranStats = { totalHizb: 0, totalJuz: 0, totalKhatm: 0 };
    if (!deenData.swalathStats) deenData.swalathStats = { total: 0 };

    const swalathEl = document.getElementById('deen-total-swalath');
    if (swalathEl) swalathEl.innerText = (deenData.swalathStats.total || 0).toLocaleString();

    const hizbEl = document.getElementById('deen-total-hizb');
    const juzEl = document.getElementById('deen-total-juz');
    const khatmEl = document.getElementById('deen-total-khatm');
    if (hizbEl) hizbEl.innerText = deenData.quranStats.totalHizb || 0;
    if (juzEl) juzEl.innerText = deenData.quranStats.totalJuz || 0;
    if (khatmEl) khatmEl.innerText = deenData.quranStats.totalKhatm || 0;

    const dhikrContainer = document.getElementById('dhikr-list-container');
    if (dhikrContainer) {
        dhikrContainer.innerHTML = '';
        deenData.dhikr.forEach((d, index) => {
            const div = document.createElement('div'); div.className = 'task-item'; div.style.borderLeftColor = 'var(--deen)'; if (d.completed) div.style.opacity = '0.6';
            let intentionHtml = d.intention ? `<div style="font-size:0.85rem; color:var(--muted); margin-bottom:8px;"><em>" ${escapeHTML(d.intention)} "</em></div>` : ''; let deadlineHtml = d.deadline ? `<span class="badge" style="background:rgba(246, 229, 141, 0.15); color:var(--warning);">⏳ ${d.deadline}</span>` : ''; let progressHtml = d.completed ? `<span class="badge done-badge">✅ Completed</span>` : `<span class="badge target">Progress: ${d.current} / ${d.target}</span>`;
            div.innerHTML = `<div class="task-header"><div><div class="task-title">${escapeHTML(d.name)}</div>${intentionHtml}<div class="task-badges">${progressHtml}${deadlineHtml}</div></div><div class="task-controls"><button class="btn-icon" onclick="resetDhikrProgress(${index})" title="Start afresh" aria-label="Reset dhikr progress">🔄</button><button class="btn-icon" onclick="openDhikrEdit(${index})" title="Edit" aria-label="Edit dhikr">✏️</button><button class="btn-icon" onclick="deleteDhikr(${index})" title="Delete" aria-label="Delete dhikr">🗑️</button></div></div>${!d.completed ? `<div class="task-action-row"><div class="task-input-box"><input type="number" id="dhikr-input-${index}" value="1" min="1"></div><button class="btn-task-action" style="flex:1; background:var(--deen); color:var(--on-accent);" onclick="logDhikr(${index})">Log Dhikr</button></div>` : ''}`;
            dhikrContainer.appendChild(div);
        });
    }

    const select = document.getElementById('juz-select'); if(select && select.options && select.options.length <= 1) { for(let i=1; i<=30; i++) { let opt = document.createElement('option'); opt.value = i; opt.innerHTML = `Juz ${i}`; select.appendChild(opt); } } 
    
    const juzContainer = document.getElementById('juz-list-container'); 
    if (juzContainer) {
        juzContainer.innerHTML = ''; 
        let remainderJuz = (deenData.quranStats?.totalJuz || 0) % 30;
        let autoTracker = document.createElement('div');
        autoTracker.style = "background:rgba(3, 218, 198, 0.06); padding:12px; border-radius:10px; margin-bottom:12px; border-left:3px solid var(--deen);";
        autoTracker.innerHTML = `
            <div style="font-size:0.8rem; color:var(--muted);">Automated Reading Progress</div>
            <div style="font-weight:bold; color:var(--deen); margin-top:2px;">Currently on Juz ${remainderJuz + 1} (${deenData.quranStats?.totalHizb || 0} Total Hizb read)</div>
        `;
        juzContainer.appendChild(autoTracker);

        deenData.quran.forEach((q, index) => { 
            const div = document.createElement('div'); 
            div.className = 'quran-item'; 
            div.style.opacity = q.completed ? '0.5' : '1'; 
            div.style.flexDirection = 'column'; 
            div.style.gap = '10px'; 
            let intentionText = q.intention ? `<div style="font-size:0.85rem; color:var(--muted); margin-top:4px;"><em>" ${escapeHTML(q.intention)} "</em></div>` : ''; 
            div.innerHTML = `<div><strong>${q.completed ? '✅' : '📖'} Juz ${q.juz}</strong>${intentionText}</div><div style="display: flex; gap: 6px; justify-content: flex-end;">${!q.completed ? `<button onclick="completeJuz(${index})" style="background:var(--success); color:var(--on-accent); padding:6px 12px; margin:0; width:auto; font-size:0.8rem;">Complete</button><button onclick="editJuz(${index})" style="background:var(--warning); color:var(--on-accent); padding:6px 12px; margin:0; width:auto; font-size:0.8rem;">✏️ Edit</button>` : ''}<button onclick="deleteJuz(${index})" style="background:transparent; color:var(--danger); border:1px solid var(--danger); padding:6px 12px; margin:0; width:auto; font-size:0.8rem;">🗑️</button></div>`; 
            juzContainer.appendChild(div); 
        }); 
    }

    const qadaContainer = document.getElementById('qada-container');
    if (qadaContainer) {
        qadaContainer.innerHTML = '';
        const prayers = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha', 'Witr'];
        let totalQada = prayers.reduce((acc, p) => acc + deenData.qada[p], 0);
        if (totalQada === 0 && !showAllQada) { qadaContainer.innerHTML = `<div style="text-align:center; color:var(--muted); font-size:0.9rem; margin-bottom:10px;">🎉 All missed prayers are caught up!</div>`; }
        prayers.forEach(p => { const count = deenData.qada[p]; if (!showAllQada && count === 0) return; const div = document.createElement('div'); div.className = 'qada-row'; div.innerHTML = `<div><div style="font-weight:700;">${p}</div><div class="muted" style="font-size:12px;">${count > 0 ? count + ' still to make up' : 'all made up'}</div></div><div class="qada-controls"><span class="qada-n ${count > 0 ? 'owed' : ''}">${count}</span><button class="btn-sm btn-soft" onclick="updateQada('${p}', -1)" ${count > 0 ? '' : 'disabled'} title="I prayed one qada">Prayed 1</button><button class="btn-sm btn-ghost" onclick="updateQada('${p}', 1)" title="Add a missed prayer">+ Missed</button></div>`; qadaContainer.appendChild(div); }); 
        const toggleBtn = document.createElement('button'); toggleBtn.className = 'btn-secondary'; toggleBtn.style.marginTop = '10px'; toggleBtn.innerText = showAllQada ? "Hide prayers with nothing owed" : "Show all prayers (to add missed ones)"; toggleBtn.onclick = function() { showAllQada = !showAllQada; renderDeen(); }; qadaContainer.appendChild(toggleBtn);
        const qc = document.getElementById('dview-qada-count'); if (qc) qc.innerText = totalQada ? totalQada : '';
    }

    renderDeenZakatSummary();
}

// Put the cursor in a field just after a form opens, unless the user already tapped into another field.
function focusSoon(id) {
    setTimeout(() => {
        const el = document.getElementById(id); if (!el) return;
        const a = document.activeElement, box = el.closest('.modal-content') || document.body;
        if (a && a !== el && box.contains(a) && a.matches('input, select, textarea')) return;
        el.focus();
    }, 60);
}
// ---------- Stable ids for dhikr commitments and Juz dedications ----------
// Ids are derived from the item's content the first time, so a phone and a PC that both
// hold the same older item give it the same id and it is never duplicated or lost.
function deenItemId(prefix, text) {
    let h = 2166136261;
    for (const ch of String(text)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; }
    return prefix + h.toString(36);
}
function ensureDeenIds() {
    let changed = false;
    const seen = new Set();
    const fix = (arr, prefix, keyOf) => (arr || []).forEach(it => {
        if (!it || typeof it !== 'object') return;
        if (!it.id || seen.has(it.id)) {
            let base = deenItemId(prefix, keyOf(it)), id = base, n = 1;
            while (seen.has(id)) id = base + '-' + (++n);
            it.id = id; changed = true;
        }
        seen.add(it.id);
    });
    fix(deenData.dhikr, 'dk', d => `${String(d.name || '').trim().toLowerCase()}|${String(d.intention || '').trim().toLowerCase()}|${d.target || ''}`);
    fix(deenData.quran, 'jz', q => `${q.juz}|${String(q.intention || '').trim().toLowerCase()}`);
    return changed;
}
// Swalath commitments are dhikr whose name is a form of swalath (salawat, durood…).
const SWALATH_RE = /swal|salaw|salat\s*(?:ala|'?ala)|durood|darood|durud|salawat|صلو|صلاة على|الصلاة على/i;
function swalathCommitments() { return (deenData.dhikr || []).map((d, i) => ({ d, i })).filter(x => SWALATH_RE.test(x.d.name || '')); }
function renderSwalathCommitments() {
    const box = document.getElementById('swalath-commitments'), sel = document.getElementById('swalath-for');
    const list = swalathCommitments();
    if (box) box.innerHTML = list.length ? `<div class="sc-head">Your swalath intentions</div>` + list.map(({ d, i }) => {
        const pct = d.target ? Math.min(100, Math.round((d.current / d.target) * 100)) : 0;
        return `<div class="sc-row"><div class="sc-top"><span class="sc-name">${escapeHTML(d.intention || d.name)}</span><span class="sc-num">${Number(d.current || 0).toLocaleString()}${d.target ? ' / ' + Number(d.target).toLocaleString() : ''}</span></div>${d.target ? `<div class="mini-bar"><span style="width:${pct}%"></span></div>` : ''}${d.completed ? '<div class="sc-done">Completed</div>' : ''}</div>`;
    }).join('') : `<div class="muted" style="font-size:12.5px; margin-top:8px;">To count swalath for someone, add it under <b>Commit to a dhikr</b> below with a name like "Swalath" and the person in Intention.</div>`;
    if (sel) {
        const keep = sel.value;
        const open = list.filter(x => !x.d.completed);
        sel.innerHTML = `<option value="">General</option>` + open.map(({ d }) => `<option value="${escapeHTML(d.id)}">For ${escapeHTML(d.intention || d.name)}</option>`).join('');
        sel.value = open.some(x => x.d.id === keep) ? keep : '';
        document.getElementById('swalath-for-wrap').style.display = open.length ? '' : 'none';
    }
}

// ---------- Deen sub-tabs ----------
function setDeenView(v) {
    if (!['today', 'quran', 'dhikr', 'qada', 'zakat'].includes(v)) v = 'today';
    localStorage.setItem('hisab_deen_view', v);
    document.querySelectorAll('#deen-view-pills .filter-pill').forEach(b => b.classList.toggle('active', b.dataset.dview === v));
    document.querySelectorAll('.deen-view').forEach(x => x.classList.toggle('active', x.dataset.dview === v));
}
function quickDeen(kind, amount) {
    const id = kind === 'hizb' ? 'hizb-input-amount' : 'swalath-input-amount';
    const el = document.getElementById(id); if (!el) return;
    const keep = el.value; el.value = amount;
    if (kind === 'hizb') logHizbDirect(); else logSwalathDirect();
    el.value = keep || (kind === 'hizb' ? '1' : '100');
    showToast(kind === 'hizb' ? `${amount === 2 ? '1 juz' : amount + ' hizb'} logged` : `${amount} swalath logged`, kind === 'hizb' ? '📖' : '📿');
}
function renderDeenToday(todayKey, map, goals) {
    const el = document.getElementById('deen-today-strip'); if (!el) return;
    const td = map[todayKey] || { hizb: 0, swalath: 0, dhikr: 0 };
    const rec = (extraData.prayerLog || {})[todayKey] || {};
    const names = prayerNames();
    const prayed = names.filter(p => rec[p] === 'on' || rec[p] === 'late').length;
    const qada = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha', 'Witr'].reduce((a, p) => a + ((deenData.qada || {})[p] || 0), 0);
    const tile = (label, val, sub, view) => `<button class="dt-tile" onclick="${view ? `setDeenView('${view}')` : `document.getElementById('prayer-tracker-card')?.scrollIntoView({behavior:'smooth'})`}"><span class="dt-l">${label}</span><span class="dt-v">${val}</span><span class="dt-s">${sub}</span></button>`;
    el.innerHTML = tile('Prayers', `${prayed}/${names.length}`, 'prayed today', '')
        + tile('Quran', fmtNum(td.hizb || 0), goals.hizb ? `of ${fmtNum(goals.hizb)} hizb` : 'hizb today', 'quran')
        + tile('Swalath', (td.swalath || 0).toLocaleString(), goals.swalath ? `of ${Number(goals.swalath).toLocaleString()}` : 'today', 'dhikr')
        + tile('Qada', qada, qada ? 'to make up' : 'all caught up', 'qada');
}
function updateQada(prayer, amount) {
    if (amount < 0) { if ((deenData.qada[prayer] || 0) <= 0) return; logQadaDone(prayer, -amount); return; }
    deenData.qada[prayer] += amount; if(deenData.qada[prayer] < 0) deenData.qada[prayer] = 0; saveData(); renderDeen();
}
// A qada prayer made up: off the counter, into history (so it can be undone), and it ticks a Qada task.
function logQadaDone(prayer, n, extra) {
    if (!deenData.qada) deenData.qada = { Fajr: 0, Dhuhr: 0, Asr: 0, Maghrib: 0, Isha: 0, Witr: 0 };
    deenData.qada[prayer] = Math.max(0, (deenData.qada[prayer] || 0) - n);
    const log = { id: Date.now().toString(), taskId: 'qada-' + prayer, category: 'deen', timestamp: Date.now(), title: 'Qada prayed: ' + prayer, actionType: 'deen_qada_done', amount: n, ...(extra || {}) };
    activityHistory.push(log); syncToGoogleSheets(log);
    feedSwalathTasks();
    saveData(); render();
    return log;
}
function addDhikr() { const name = document.getElementById('dhikr-name').value.trim(); const target = parseInt(document.getElementById('dhikr-target').value); const intention = document.getElementById('dhikr-intention').value.trim(); const deadline = document.getElementById('dhikr-deadline').value; const startEl = document.getElementById('dhikr-start'); const start = Math.max(0, parseInt(startEl && startEl.value) || 0); if (!name || !target || target <= 0) return alert("Please provide a valid Dhikr name and target number."); deenData.dhikr.push({ id: 'dk' + Date.now().toString(36), name, target, current: Math.min(start, target), intention, deadline, completed: start >= target }); if (startEl) startEl.value = ''; document.getElementById('dhikr-name').value = ''; document.getElementById('dhikr-target').value = ''; document.getElementById('dhikr-intention').value = ''; document.getElementById('dhikr-deadline').value = ''; saveData(); renderDeen(); }
function logDhikr(index) { 
    const amount = parseInt(document.getElementById(`dhikr-input-${index}`).value) || 0; 
    logDhikrAmount(index, amount);
}
function logDhikrAmount(index, amount, extra) {
    if (amount <= 0 || !deenData.dhikr[index]) return; 
    const wasDone = !!deenData.dhikr[index].completed;
    deenData.dhikr[index].current += amount; 
    if (deenData.dhikr[index].current >= deenData.dhikr[index].target) { deenData.dhikr[index].current = deenData.dhikr[index].target; deenData.dhikr[index].completed = true; } 
    applyDeenAutomation(deenData.dhikr[index].name, amount);
    let newLog = { id: Date.now().toString(), taskId: 'dhikr-' + index, dhikrId: deenData.dhikr[index].id, category: 'deen', timestamp: Date.now(), title: "Dhikr: " + deenData.dhikr[index].name, actionType: 'complete', amount: amount, ...(extra || {}) };
    activityHistory.push(newLog); syncToGoogleSheets(newLog);
    if (!wasDone && deenData.dhikr[index].completed) promptDhikrDua(deenData.dhikr[index]);
    if (feedSwalathTasks() || SWALATH_RE.test(deenData.dhikr[index].name || '')) { saveData(); render(); return; }
    saveData(); renderDeen(); 
}
function deleteDhikr(index) { if (confirm("Delete this committed Dhikr?")) { deenData.dhikr.splice(index, 1); saveData(); renderDeen(); } }
function addJuzIntention() { const val = document.getElementById('juz-select').value; const intention = document.getElementById('juz-intention').value.trim(); if(!val) return alert("Please select a Juz."); if(deenData.quran.find(q => q.juz == val && !q.completed)) return alert("An active intention for this Juz already exists!"); deenData.quran.push({ id: 'jz' + Date.now().toString(36), juz: parseInt(val), intention: intention, completed: false }); document.getElementById('juz-select').value = ''; document.getElementById('juz-intention').value = ''; saveData(); renderDeen(); }
function completeJuz(index) { 
    deenData.quran[index].completed = true; 
    let newLog = { id: Date.now().toString(), taskId: 'juz-'+index, category: 'deen', timestamp: Date.now(), title: "Completed Juz " + deenData.quran[index].juz, actionType: 'complete', amount: 1 };
    activityHistory.push(newLog); syncToGoogleSheets(newLog);
    saveData(); renderDeen(); 
}
function editJuz(index) { const q = deenData.quran[index]; const newIntention = prompt(`Edit your intention for Juz ${q.juz}:`, q.intention); if (newIntention !== null) { deenData.quran[index].intention = newIntention.trim(); saveData(); renderDeen(); } }
function deleteJuz(index) { deenData.quran.splice(index, 1); saveData(); renderDeen(); }
function calculateZakat() { renderZakat(); }

// ==========================================
// BUDGET & EXPENSES LOGIC
// ==========================================
function setBudgetLimit() {
    const limitInput = document.getElementById('budget-set-limit').value;
    const newLimit = parseFloat(limitInput);
    if (!isNaN(newLimit) && newLimit >= 0) {
        budgetData.limit = newLimit;
        document.getElementById('budget-set-limit').value = '';
        const f = document.getElementById('budget-limit-form'); if (f) f.dataset.open = '';
        saveData(); renderBudget();
    } else { alert("Please enter a valid amount."); }
}

function addExpense() {
    const desc = document.getElementById('expense-desc').value.trim();
    const amount = parseFloat(document.getElementById('expense-amount').value);
    const dateInput = document.getElementById('expense-date').value;
    if (!desc || isNaN(amount) || amount <= 0) return alert("Please enter a valid description and amount.");
    
    const category = document.getElementById('expense-category')?.value || 'other';
    const editId = document.getElementById('expense-edit-id').value;
    const ex = editId ? (budgetData.expenses || []).find(x => String(x.id) === String(editId)) : null;
    if (ex) {
        if (dateInput && dateInput !== toDateKey(ex.date)) ex.date = keyToMs(dateInput);
        Object.assign(ex, { desc, amount, category, accountId: chosenAccount('expense-account'), hijri: hijriOfMs(ex.date) });
        for (const h of activityHistory) if (String(h.expenseId) === String(ex.id)) { h.title = (ex.billId ? 'Bill paid: ' : 'Expense: ') + desc; h.amount = amount; h.updatedAt = freshStamp(); }
        document.getElementById('expense-edit-id').value = '';
        closeModal('expense-modal'); saveData(); renderBudget();
        showToast('Expense updated', '✏️');
        return;
    }
    const expenseDate = dateInput ? (dateInput === toDateKey(Date.now()) ? Date.now() : keyToMs(dateInput)) : Date.now();
    const expenseId = Date.now().toString();
    budgetData.expenses.push({ id: expenseId, desc, amount, category, date: expenseDate, accountId: chosenAccount('expense-account'), hijri: hijriOfMs(expenseDate) });
    
    let newLog = { id: (Date.now() + 1).toString(), expenseId, taskId: 'exp-' + expenseId, category: 'budget', timestamp: Date.now(), title: "Expense: " + desc, actionType: 'expense', amount: amount };
    activityHistory.push(newLog); syncToGoogleSheets(newLog);
    
    document.getElementById('expense-desc').value = ''; document.getElementById('expense-amount').value = ''; document.getElementById('expense-date').value = '';
    closeModal('expense-modal');
    saveData(); renderBudget();
    showToast(`₹${amount.toLocaleString()} logged`, '🧾');
    setTimeout(() => checkCategoryWarning(category), 1200);
}

function removeExpense(id) {
    budgetData.expenses = (budgetData.expenses || []).filter(e => String(e.id) !== String(id));
    (budgetData.bills || []).forEach(b => { for (const k of Object.keys(b.paid || {})) if (String(b.paid[k]) === String(id)) delete b.paid[k]; });
    activityHistory.filter(h => String(h.expenseId) === String(id)).forEach(h => markDeleted(h.id));
    activityHistory = activityHistory.filter(h => String(h.expenseId) !== String(id));
}
function deleteExpense(id) {
    showConfirmSheet("Delete this expense?", { title: 'Delete expense', icon: '🗑️', okText: 'Delete', danger: true }).then(ok => {
        if (!ok) return;
        removeExpense(id);
        closeModal('expense-modal');
        saveData(); renderBudget();
    });
}

// ==========================================
// PEOPLE — lend / borrow ledger, contacts
// ==========================================
// A person is { id, name, phone }. Each debt row keeps `desc` (the name, so older
// code, the reminder server and the Sheet keep working) plus `personId`.
let expenseMonthOffset = 0;
let peopleFilter = 'open';
const openPeople = new Set();    // expanded person cards

function normName(s) { return String(s || '').trim().replace(/\s+/g, ' ').toLowerCase(); }
function normPhone(s) { const d = String(s || '').replace(/[^\d+]/g, ''); return d; }
function phoneDigits(s) { let d = String(s || '').replace(/\D/g, ''); if (d.length === 10) d = '91' + d; return d; }
function inr(n) { return '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN'); }

function ensurePeople() {
    if (!Array.isArray(budgetData.people)) budgetData.people = [];
    // Link every debt to a person (older rows only have a name in `desc`).
    let changed = false;
    for (const d of budgetData.debts || []) {
        let p = d.personId && budgetData.people.find(x => x.id === d.personId);
        if (!p) {
            p = budgetData.people.find(x => normName(x.name) === normName(d.desc));
            if (!p && normName(d.desc)) { p = { id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: String(d.desc).trim(), phone: '' }; budgetData.people.push(p); }
            if (p && d.personId !== p.id) { d.personId = p.id; changed = true; }
        }
    }
    return changed;
}
function findOrCreatePerson(name, phone) {
    ensurePeople();
    const nm = String(name || '').trim();
    let p = budgetData.people.find(x => normName(x.name) === normName(nm));
    if (!p && phone) p = budgetData.people.find(x => x.phone && phoneDigits(x.phone) === phoneDigits(phone));
    if (!p) { p = { id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: nm, phone: phone || '' }; budgetData.people.push(p); }
    else if (phone && !p.phone) p.phone = phone;
    return p;
}

function personLedger() {
    ensurePeople();
    const map = new Map();
    for (const p of budgetData.people) map.set(p.id, { p, rows: [], owesMe: 0, iOwe: 0, last: 0 });
    for (const d of budgetData.debts || []) {
        const g = map.get(d.personId); if (!g) continue;
        const pending = Math.max(0, (Number(d.amount) || 0) - (Number(d.repaid) || 0));
        g.rows.push(d);
        if (d.type === 'lent') g.owesMe += pending; else g.iOwe += pending;
        g.last = Math.max(g.last, Number(d.date) || 0);
    }
    return [...map.values()].filter(g => g.rows.length);
}
function debtTotals() {
    let lent = 0, borrowed = 0;
    for (const d of budgetData.debts || []) {
        const pending = Math.max(0, (Number(d.amount) || 0) - (Number(d.repaid) || 0));
        if (d.type === 'lent') lent += pending; else borrowed += pending;
    }
    return { lent, borrowed };
}

// ---------- Add entry modal ----------
function setDebtType(t) {
    document.getElementById('debt-type').value = t;
    document.querySelectorAll('#debt-type-seg button').forEach(b => b.classList.toggle('active', b.dataset.v === t));
    document.getElementById('debt-account-label').innerText = t === 'lent' ? 'Given from (account)' : 'Received into (account)';
    document.getElementById('debt-for-other-label').innerText = t === 'lent' ? "I lent someone else's money (not mine)" : 'I borrowed this for someone else';
    debtForOtherChanged();
}
// Money borrowed for another person (or lent on someone else's behalf) never becomes yours,
// so it's left out of your wealth, your accounts and the zakat / nisab check.
// Lending money you borrowed from someone else: link the two so you remember to pass repayments on.
function fillDebtSource(chosen, editingId) {
    const sel = document.getElementById('debt-src'); if (!sel) return;
    const open = (budgetData.debts || []).filter(d => d.type === 'borrowed' && !d.forName && String(d.id) !== String(editingId) && (d.amount - (d.repaid || 0) > 0 || String(d.id) === String(chosen)));
    sel.innerHTML = `<option value="">My own money</option>` + open.map(d => `<option value="${d.id}">Money I borrowed from ${escapeHTML(d.desc)} (${inr(d.amount)}, ${new Date(d.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })})</option>`).join('');
    sel.value = chosen && open.some(d => String(d.id) === String(chosen)) ? chosen : '';
    debtSrcChanged();
}
function debtSrcChanged() {
    const sel = document.getElementById('debt-src'), hint = document.getElementById('debt-src-hint'); if (!sel || !hint) return;
    const src = (budgetData.debts || []).find(d => String(d.id) === sel.value);
    // Suggest the account the borrowed money went into (still changeable below).
    const acc = document.getElementById('debt-account');
    if (src && src.accountId && acc && [...acc.options].some(o => o.value === src.accountId)) acc.value = src.accountId;
    hint.innerText = src ? `When this is paid back, Hisab will offer to pass it on to ${src.desc}. Your zakat is the same either way: in the Shafi'i school what you owe isn't subtracted, and money you lent still counts as yours.` : '';
}
function debtForOtherChanged() {
    const on = document.getElementById('debt-for-other').checked;
    const t = document.getElementById('debt-type').value;
    document.getElementById('debt-src-wrap').style.display = (t === 'lent' && !on && (budgetData.debts || []).some(d => d.type === 'borrowed' && !d.forName)) ? '' : 'none';
    document.getElementById('debt-for-wrap').style.display = on ? '' : 'none';
    document.getElementById('debt-acct-wrap').style.display = on ? 'none' : '';
    document.getElementById('debt-for-name-label').innerText = t === 'lent' ? 'Whose money was it?' : 'Borrowed for';
    document.getElementById('debt-for-hint').innerText = t === 'lent'
        ? "It isn't your money, so Hisab leaves it out of your zakat, nisab and account balances."
        : "The money went to them, not to you, so Hisab leaves it out of your zakat, nisab and account balances. It still shows here so you remember who owes whom.";
}
function fillPeopleDatalist() {
    const dl = document.getElementById('people-datalist'); if (!dl) return;
    ensurePeople();
    dl.innerHTML = budgetData.people.map(p => `<option value="${escapeHTML(p.name)}"></option>`).join('');
}
function openDebtModal(name, type, editId) {
    pickedContact = null;
    fillPeopleDatalist();
    const ed = editId ? (budgetData.debts || []).find(d => String(d.id) === String(editId)) : null;
    document.getElementById('debt-edit-id').value = ed ? ed.id : '';
    document.getElementById('debt-modal-title').innerText = ed ? 'Edit lend / borrow' : 'Lend or borrow';
    document.getElementById('debt-delete-btn').style.display = ed ? '' : 'none';
    const hint = document.getElementById('debt-edit-hint');
    hint.style.display = ed && ed.repaid ? '' : 'none';
    hint.innerText = ed && ed.repaid ? `${inr(ed.repaid)} has already been paid back on this entry. Edit repayments from the person's card.` : '';
    setDebtType(ed ? ed.type : (type || document.getElementById('debt-type').value || 'lent'));
    ['debt-amount', 'debt-note', 'debt-due', 'debt-date'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
    if (ed) name = ed.desc;
    const p = ed ? budgetData.people.find(x => x.id === ed.personId) || budgetData.people.find(x => normName(x.name) === normName(name)) : name ? budgetData.people.find(x => normName(x.name) === normName(name)) : null;
    document.getElementById('debt-desc').value = p ? p.name : (name || '');
    document.getElementById('debt-phone').value = p ? (p.phone || '') : '';
    document.getElementById('debt-date').value = toDateKey(ed ? ed.date : Date.now());
    if (ed) { document.getElementById('debt-amount').value = ed.amount; document.getElementById('debt-note').value = ed.note || ''; document.getElementById('debt-due').value = ed.due || ''; }
    document.getElementById('debt-for-other').checked = !!(ed && ed.forName);
    document.getElementById('debt-for-name').value = ed && ed.forName ? ed.forName : '';
    fillDebtSource(ed && ed.fromDebtId, ed && ed.id);
    debtForOtherChanged();
    hijriHint('debt-date', 'debt-hijri');
    fillAccountSelect('debt-account', 'debt-acct-wrap', ed && ed.accountId);
    openModal('debt-modal');
    focusSoon(name ? 'debt-amount' : 'debt-desc');
}
function debtNameTyped() {
    const name = document.getElementById('debt-desc').value;
    const p = (budgetData.people || []).find(x => normName(x.name) === normName(name));
    const ph = document.getElementById('debt-phone');
    if (p && p.phone && !ph.value) ph.value = p.phone;
}

function addDebt() {
    const desc = document.getElementById('debt-desc').value.trim();
    const amount = parseFloat(document.getElementById('debt-amount').value);
    const type = document.getElementById('debt-type').value === 'borrowed' ? 'borrowed' : 'lent';
    const dateInput = document.getElementById('debt-date').value;
    const phone = document.getElementById('debt-phone').value.trim();
    const note = document.getElementById('debt-note').value.trim();
    if (!desc) return alert("Enter the person's name, or tap Contacts to choose one.");
    if (isNaN(amount) || amount <= 0) return alert("Enter an amount greater than 0.");

    const forOther = document.getElementById('debt-for-other').checked;
    const forRaw = document.getElementById('debt-for-name').value.trim();
    if (forOther && !forRaw) return alert(type === 'lent' ? 'Enter whose money it was.' : 'Enter who you borrowed it for.');
    const p = findOrCreatePerson(desc, phone);
    if (phone) p.phone = phone;
    const fp = forOther ? findOrCreatePerson(forRaw, '') : null;
    const forFields = fp ? { forName: fp.name, forPersonId: fp.id } : { forName: '', forPersonId: '' };
    const srcId = (type === 'lent' && !fp) ? (document.getElementById('debt-src').value || '') : '';
    const src = srcId ? (budgetData.debts || []).find(d => String(d.id) === srcId) : null;
    const due = document.getElementById('debt-due').value || '';
    const editId = document.getElementById('debt-edit-id').value;
    const ed = editId ? (budgetData.debts || []).find(d => String(d.id) === String(editId)) : null;
    if (ed) {
        if (amount < (ed.repaid || 0)) return alert(`${inr(ed.repaid)} has already been paid back on this entry, so the amount can't be less than that.`);
        if (dateInput && dateInput !== toDateKey(ed.date)) ed.date = new Date(dateInput + 'T12:00:00').getTime();
        Object.assign(ed, { desc: p.name, personId: p.id, note, amount, type, due, accountId: fp ? '' : chosenAccount('debt-account'), hijri: hijriOfMs(ed.date) }, forFields);
        if (!fp) { delete ed.forName; delete ed.forPersonId; }
        if (src) ed.fromDebtId = src.id; else delete ed.fromDebtId;
        const lg = activityHistory.find(h => String(h.id) === String(ed.id) + 'l');
        if (lg) { lg.title = p.name + (note ? ` (${note})` : ''); lg.amount = amount; lg.taskType = type; lg.updatedAt = freshStamp(); }
        document.getElementById('debt-edit-id').value = '';
        closeModal('debt-modal'); openPeople.add(p.id); saveData(); renderBudget();
        showToast('Entry updated', '✏️');
        return;
    }
    const debtDate = dateInput ? new Date(dateInput + 'T12:00:00').getTime() : Date.now();
    const id = Date.now().toString();
    budgetData.debts.push({ id, desc: p.name, personId: p.id, note, amount, type, date: debtDate, repaid: 0, due, accountId: fp ? '' : chosenAccount('debt-account'), hijri: hijriOfMs(debtDate), ...(fp ? forFields : {}), ...(src ? { fromDebtId: src.id } : {}) });

    const newLog = { id: id + 'l', taskId: 'debt-' + id, category: 'budget', taskType: type, timestamp: Date.now(), title: p.name + (note ? ` (${note})` : ''), actionType: 'debt', amount };
    activityHistory.push(newLog); syncToGoogleSheets(newLog);

    closeModal('debt-modal');
    openPeople.add(p.id);
    saveData(); renderBudget();
    showToast(type === 'lent' ? `Lent ${inr(amount)} to ${p.name}${fp ? ` (${fp.name}'s money)` : ''}` : `Borrowed ${inr(amount)} from ${p.name}${fp ? ` for ${fp.name}` : ''}`, '🤝');
}

// Record money coming back (or going out) against one entry.
function applyRepayment(debt, amt, when, accountId) {
    const pending = Math.max(0, debt.amount - (debt.repaid || 0));
    const use = Math.min(pending, amt);
    if (use <= 0) return 0;
    debt.repaid = (debt.repaid || 0) + use;
    const log = { id: Date.now().toString() + Math.random().toString(36).slice(2, 5), taskId: debt.id, category: 'budget', timestamp: when, title: `Repaid Debt (${debt.desc})`, actionType: 'repayment', amount: use };
    const pay = { amount: use, date: when, logId: log.id };
    if (accountId && !debt.forName) pay.accountId = accountId;
    (debt.payments || (debt.payments = [])).push(pay);
    activityHistory.push(log); syncToGoogleSheets(log);
    return use;
}
function repayDebt(id) {
    const debt = budgetData.debts.find(d => d.id === id); if (!debt) return;
    openPersonPay(debt.personId, debt.type, id);
}
function removeDebt(id) {
    budgetData.debts = (budgetData.debts || []).filter(d => String(d.id) !== String(id));
    for (const d of budgetData.debts) if (String(d.fromDebtId) === String(id)) delete d.fromDebtId;
    const dead = activityHistory.filter(h => String(h.id) === String(id) + 'l' || (h.actionType === 'repayment' && String(h.taskId) === String(id)));
    dead.forEach(h => markDeleted(h.id));
    const ids = new Set(dead.map(h => h.id));
    activityHistory = activityHistory.filter(h => !ids.has(h.id));
}
function deleteDebt(id) {
    showConfirmSheet("Delete this entry and its repayments? Use this only for a mistake — to record money paid back, use the person's \"paid back\" button.", { title: 'Delete entry', icon: '🗑️', okText: 'Delete', danger: true }).then(ok => {
        if (!ok) return;
        removeDebt(id);
        closeModal('debt-modal');
        saveData(); renderBudget();
    });
}
// ---------- Edit a single repayment ----------
function repaymentLog(d, pay) {
    return activityHistory.find(h => h.actionType === 'repayment' && ((pay.logId && h.id === pay.logId) || (String(h.taskId) === String(d.id) && Number(h.amount) === Number(pay.amount) && Number(h.timestamp) === Number(pay.date))));
}
function openRepayEdit(debtId, idx) {
    const d = (budgetData.debts || []).find(x => String(x.id) === String(debtId)); if (!d || !d.payments || !d.payments[idx]) return;
    const pay = d.payments[idx];
    document.getElementById('repay-edit-key').value = d.id + '|' + idx;
    document.getElementById('repay-edit-title').innerText = d.type === 'lent' ? `${d.desc} paid you back` : `You paid ${d.desc} back`;
    document.getElementById('repay-edit-amount').value = pay.amount;
    document.getElementById('repay-edit-date').value = toDateKey(pay.date);
    fillAccountSelect('repay-account', 'repay-acct-wrap', pay.accountId || d.accountId);
    document.getElementById('repay-acct-wrap').style.display = d.forName ? 'none' : '';
    document.getElementById('repay-account-label').innerText = d.type === 'lent' ? 'Received into (account)' : 'Paid from (account)';
    openModal('repay-edit-modal');
}
function saveRepayEdit(del) {
    const [debtId, idxS] = document.getElementById('repay-edit-key').value.split('|');
    const d = (budgetData.debts || []).find(x => String(x.id) === String(debtId)); const idx = Number(idxS);
    if (!d || !d.payments || !d.payments[idx]) return closeModal('repay-edit-modal');
    const pay = d.payments[idx], lg = repaymentLog(d, pay), old = Number(pay.amount) || 0;
    if (del) {
        d.payments.splice(idx, 1);
        d.repaid = Math.max(0, (d.repaid || 0) - old);
        if (lg) { markDeleted(lg.id); activityHistory = activityHistory.filter(h => h.id !== lg.id); }
    } else {
        const amt = parseFloat(document.getElementById('repay-edit-amount').value);
        if (!(amt > 0)) return alert('Enter an amount greater than 0.');
        const max = d.amount - ((d.repaid || 0) - old);
        if (amt > max + 0.001) return alert(`Only ${inr(max)} was pending on this entry.`);
        const dv = document.getElementById('repay-edit-date').value;
        if (dv && dv !== toDateKey(pay.date)) pay.date = new Date(dv + 'T12:00:00').getTime();
        pay.amount = amt;
        if (!d.forName) pay.accountId = chosenAccount('repay-account');
        d.repaid = Math.max(0, (d.repaid || 0) - old + amt);
        if (lg) { lg.amount = amt; lg.timestamp = pay.date; lg.updatedAt = freshStamp(); pay.logId = lg.id; }
    }
    closeModal('repay-edit-modal'); saveData(); renderBudget();
    showToast(del ? 'Repayment removed' : 'Repayment updated', '✏️');
}

// ---------- Person payment (FIFO across open entries) ----------
function openPersonPay(personId, dir, onlyId) {
    const g = personLedger().find(x => x.p.id === personId); if (!g) return;
    const rows = g.rows.filter(d => d.type === dir && (!onlyId || d.id === onlyId) && d.amount - (d.repaid || 0) > 0);
    const pending = rows.reduce((s, d) => s + d.amount - (d.repaid || 0), 0);
    if (pending <= 0) return showToast('Nothing pending', 'ℹ️');
    document.getElementById('person-pay-key').value = personId + '|' + (onlyId || '');
    document.getElementById('person-pay-dir').value = dir;
    document.getElementById('person-pay-title').innerText = dir === 'lent' ? `${g.p.name} paid you back` : `You paid ${g.p.name}`;
    document.getElementById('person-pay-sub').innerText = `${inr(pending)} pending${onlyId ? ' on this entry' : ''}.`;
    document.getElementById('person-pay-amount').value = '';
    document.getElementById('person-pay-amount').dataset.full = pending;
    document.getElementById('person-pay-date').value = toDateKey(Date.now());
    const onlyOthers = rows.every(d => d.forName);
    fillAccountSelect('ppay-account', 'ppay-acct-wrap', rows[0] && rows[0].accountId);
    document.getElementById('ppay-acct-wrap').style.display = onlyOthers ? 'none' : '';
    document.getElementById('ppay-account-label').innerText = dir === 'lent' ? 'Received into (account)' : 'Paid from (account)';
    openModal('person-pay-modal');
    focusSoon('person-pay-amount');
}
function fillPersonPayFull() { const el = document.getElementById('person-pay-amount'); el.value = el.dataset.full || ''; }
function savePersonPay() {
    const [personId, onlyId] = document.getElementById('person-pay-key').value.split('|');
    const dir = document.getElementById('person-pay-dir').value;
    let amt = parseFloat(document.getElementById('person-pay-amount').value);
    if (isNaN(amt) || amt <= 0) return alert('Enter an amount greater than 0.');
    const dv = document.getElementById('person-pay-date').value;
    const when = dv ? new Date(dv + 'T12:00:00').getTime() : Date.now();
    const rows = (budgetData.debts || []).filter(d => d.personId === personId && d.type === dir && (!onlyId || d.id === onlyId) && d.amount - (d.repaid || 0) > 0).sort((a, b) => a.date - b.date);
    let used = 0;
    const acct = chosenAccount('ppay-account');
    const passOn = {};
    for (const d of rows) {
        if (amt - used <= 0) break;
        const got = applyRepayment(d, amt - used, when, acct);
        used += got;
        if (got > 0 && dir === 'lent' && d.fromDebtId) passOn[d.fromDebtId] = (passOn[d.fromDebtId] || 0) + got;
    }
    setTimeout(() => offerPassOn(passOn, when, acct), 400);
    closeModal('person-pay-modal');
    saveData(); renderBudget();
    const extra = amt - used;
    showToast(`${inr(used)} recorded${extra > 0 ? ` (${inr(extra)} more than was pending, ignored)` : ''}`, '💰');
}

// Money lent out of a loan has come back: offer to repay the original lender with it.
async function offerPassOn(map, when, acct) {
    for (const [srcId, amt] of Object.entries(map || {})) {
        const src = (budgetData.debts || []).find(d => String(d.id) === String(srcId));
        if (!src) continue;
        const pending = Math.max(0, src.amount - (src.repaid || 0));
        const give = Math.min(pending, amt);
        if (give <= 0) continue;
        const ok = await showConfirmSheet(`This was money you borrowed from ${src.desc}. Record paying ${inr(give)} back to ${src.desc} now?`, { title: `Pass it on to ${src.desc}?`, icon: '🔁', okText: `Yes, I paid ${src.desc}`, cancelText: 'Not yet' });
        if (!ok) continue;
        applyRepayment(src, give, Date.now(), acct);
        saveData(); renderBudget();
        showToast(`${inr(give)} paid back to ${src.desc}`, '✅');
    }
}
function openPersonEdit(personId) {
    const p = (budgetData.people || []).find(x => x.id === personId); if (!p) return;
    document.getElementById('person-edit-key').value = personId;
    document.getElementById('person-edit-name').value = p.name;
    document.getElementById('person-edit-phone').value = p.phone || '';
    openModal('person-edit-modal');
}
function savePersonEdit() {
    const p = (budgetData.people || []).find(x => x.id === document.getElementById('person-edit-key').value); if (!p) return;
    const name = document.getElementById('person-edit-name').value.trim();
    if (!name) return alert('Enter a name.');
    const other = budgetData.people.find(x => x.id !== p.id && normName(x.name) === normName(name));
    if (other) {
        if (!confirm(`"${other.name}" already exists. Merge ${p.name}'s entries into ${other.name}?`)) return;
        for (const d of budgetData.debts) if (d.personId === p.id) { d.personId = other.id; d.desc = other.name; }
        if (!other.phone) other.phone = document.getElementById('person-edit-phone').value.trim() || p.phone || '';
        budgetData.people = budgetData.people.filter(x => x.id !== p.id);
    } else {
        p.name = name; p.phone = document.getElementById('person-edit-phone').value.trim();
        for (const d of budgetData.debts) if (d.personId === p.id) d.desc = name;
    }
    closeModal('person-edit-modal'); saveData(); renderBudget();
}

function remindPerson(personId) {
    const g = personLedger().find(x => x.p.id === personId); if (!g || !g.p.phone) return;
    const msg = g.owesMe > 0
        ? `Assalamu alaikum ${g.p.name}, a gentle reminder about the ${inr(g.owesMe)} pending between us. No rush — just let me know when it suits you. JazakAllah khair.`
        : `Assalamu alaikum ${g.p.name}, just checking in.`;
    window.open(`https://wa.me/${phoneDigits(g.p.phone)}?text=${encodeURIComponent(msg)}`, '_blank');
}

// ---------- Render People ----------
function setPeopleFilter(f) {
    peopleFilter = f;
    document.querySelectorAll('#people-filter-pills .filter-pill').forEach(b => b.classList.toggle('active', b.dataset.pf === f));
    renderPeople();
}
function togglePerson(id) { if (openPeople.has(id)) openPeople.delete(id); else openPeople.add(id); renderPeople(); }

function renderPeople() {
    const el = document.getElementById('people-list');
    const tot = debtTotals();
    const setT = (id, v) => { const e = document.getElementById(id); if (e) e.innerText = Math.round(v).toLocaleString('en-IN'); };
    setT('total-lent', tot.lent); setT('total-borrowed', tot.borrowed);
    let groups = personLedger();
    const openCount = groups.filter(g => g.owesMe > 0 || g.iOwe > 0).length;
    const cnt = document.getElementById('bview-people-count'); if (cnt) cnt.innerText = openCount;
    if (!el) return;
    const q = normName(document.getElementById('people-search')?.value);
    if (q) groups = groups.filter(g => normName(g.p.name).includes(q) || (g.p.phone && g.p.phone.includes(q)));
    if (peopleFilter === 'open') groups = groups.filter(g => g.owesMe > 0 || g.iOwe > 0);
    if (peopleFilter === 'owes') groups = groups.filter(g => g.owesMe > 0);
    if (peopleFilter === 'iowe') groups = groups.filter(g => g.iOwe > 0);
    groups.sort((a, b) => ((b.owesMe + b.iOwe) > 0) - ((a.owesMe + a.iOwe) > 0) || b.last - a.last);

    if (!groups.length) {
        el.innerHTML = `<div class="empty-state">${q ? 'No one matches that search.' : peopleFilter === 'open' ? 'Nothing pending with anyone. Tap Add to record money you lend or borrow.' : 'No one here yet.'}</div>`;
        return;
    }
    const fmtD = t => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: '2-digit' });
    el.innerHTML = groups.map(g => {
        const p = g.p; const isOpen = openPeople.has(p.id);
        const net = g.owesMe - g.iOwe;
        const status = g.owesMe > 0 && g.iOwe > 0
            ? `<span class="pp-amt pos">owes you ${inr(g.owesMe)}</span><span class="pp-amt neg">you owe ${inr(g.iOwe)}</span>`
            : g.owesMe > 0 ? `<span class="pp-amt pos">owes you ${inr(g.owesMe)}</span>`
            : g.iOwe > 0 ? `<span class="pp-amt neg">you owe ${inr(g.iOwe)}</span>`
            : `<span class="pp-amt settled">settled</span>`;
        const initials = p.name.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
        const overdue = g.rows.some(d => { const st = Core.debtStatus(d, Core.ctxFromLocalDate(new Date())); return st.active && st.daysLeft < 0; });
        const rows = [...g.rows].sort((a, b) => b.date - a.date).map(d => {
            const pending = Math.max(0, d.amount - (d.repaid || 0));
            const done = pending <= 0;
            return `<div class="pp-row ${done ? 'done' : ''}">
                <div class="pp-row-main">
                    <div><span class="pp-kind ${d.type}">${d.type === 'lent' ? 'Lent' : 'Borrowed'}</span> ${inr(d.amount)}${d.note ? ` · ${escapeHTML(d.note)}` : ''}</div>
                    ${d.fromDebtId ? (() => { const s2 = (budgetData.debts || []).find(x => String(x.id) === String(d.fromDebtId)); return s2 ? `<div class="pp-for">From money borrowed from ${escapeHTML(s2.desc)}</div>` : ''; })() : ''}
                    ${d.type === 'borrowed' ? (() => { const on = (budgetData.debts || []).filter(x => String(x.fromDebtId) === String(d.id)); return on.length ? `<div class="pp-for">Lent on to ${on.map(x => `${escapeHTML(x.desc)} (${inr(x.amount)})`).join(', ')}</div>` : ''; })() : ''}
                    ${d.forName ? `<div class="pp-for">${d.type === 'lent' ? `${escapeHTML(d.forName)}'s money` : `For ${escapeHTML(d.forName)}`} · not counted in your zakat</div>` : ''}
                    <div class="muted" style="font-size:12px;">${fmtD(d.date)}${d.repaid ? ` · ${inr(d.repaid)} paid back` : ''}${done ? ' · settled' : ` · ${inr(pending)} pending`}</div>
                    ${done ? '' : debtDueBadge(d)}
                    ${(d.payments || []).map((pay, idx) => `<div class="pp-pay">↩ ${inr(pay.amount)} ${d.type === 'lent' ? 'received' : 'paid'} · ${fmtD(pay.date)}<button class="btn-icon" onclick="openRepayEdit('${d.id}', ${idx})" title="Edit repayment" aria-label="Edit repayment">✏️</button></div>`).join('')}
                </div>
                <div class="pp-row-act">
                    ${done ? '' : `<button class="btn-icon" onclick="repayDebt('${d.id}')" title="Record repayment" aria-label="Record repayment">💰</button><button class="btn-icon" onclick="openDebtDue('${d.id}')" title="Due date" aria-label="Set due date">📅</button>`}
                    <button class="btn-icon" onclick="openDebtModal(null, null, '${d.id}')" title="Edit" aria-label="Edit entry">✏️</button>
                </div>
            </div>`;
        }).join('');
        return `<div class="person-card ${isOpen ? 'open' : ''}">
            <div class="pp-head" onclick="togglePerson('${p.id}')">
                <div class="pp-avatar ${net > 0 ? 'pos' : net < 0 ? 'neg' : ''}">${escapeHTML(initials || '?')}</div>
                <div class="pp-mid"><div class="pp-name">${escapeHTML(p.name)}${overdue ? ' <span class="badge debt-over">overdue</span>' : ''}</div><div class="pp-status">${status}</div></div>
                <svg class="icon pp-chev"><use href="#i-chevron-down"/></svg>
            </div>
            ${isOpen ? `<div class="pp-body">
                <div class="pp-actions">
                    ${g.owesMe > 0 ? `<button class="btn-sm" onclick="openPersonPay('${p.id}','lent')">They paid back</button>` : ''}
                    ${g.iOwe > 0 ? `<button class="btn-sm" onclick="openPersonPay('${p.id}','borrowed')">I paid back</button>` : ''}
                    <button class="btn-sm btn-soft" onclick="openDebtModal(${escapeHTML(JSON.stringify(p.name))}, 'lent')">+ Lend</button>
                    <button class="btn-sm btn-soft" onclick="openDebtModal(${escapeHTML(JSON.stringify(p.name))}, 'borrowed')">+ Borrow</button>
                    ${p.phone ? `<button class="btn-sm btn-ghost" onclick="remindPerson('${p.id}')" title="WhatsApp"><svg class="icon icon-sm"><use href="#i-message"/></svg>WhatsApp</button><a class="btn-sm btn-ghost pp-link" href="tel:${escapeHTML(normPhone(p.phone))}"><svg class="icon icon-sm"><use href="#i-phone"/></svg>Call</a>` : ''}
                    <button class="btn-sm btn-ghost" onclick="openPersonEdit('${p.id}')"><svg class="icon icon-sm"><use href="#i-pen"/></svg>Edit</button>
                </div>
                ${rows}
            </div>` : ''}
        </div>`;
    }).join('');
}

// ---------- Contacts ----------
function contactPickerSupported() { return 'contacts' in navigator && 'ContactsManager' in window && typeof navigator.contacts.select === 'function'; }
let pickedContact = null; // last contact chosen for the open debt form; re-applied if a sync re-render touches the form
function firstStr(v) { if (Array.isArray(v)) { for (const x of v) { const t = String(x ?? '').trim(); if (t) return t; } return ''; } return String(v ?? '').trim(); }
// Contacts button: on phones that support it, open the phone's contact list straight away;
// otherwise (PC, iPhone, Samsung Internet) show the chooser with Google contacts.
async function pickContact() {
    if (contactPickerSupported()) { const ok = await pickPhoneContact(true); if (ok) return; }
    openContactChooser(contactPickerSupported() ? 'empty' : '');
}
async function pickPhoneContact(silentFail) {
    if (!contactPickerSupported()) { showToast("This browser can't open your phone's contacts. Use Google contacts.", '📇'); return false; }
    let res = null;
    try {
        // Call select() straight from the tap: awaiting anything first can use up the tap's permission on some phones.
        res = await navigator.contacts.select(['name', 'tel'], { multiple: true }); // single-select returns nothing on some Samsung phones
    } catch (ex) {
        console.warn('Contact picker (name+tel) failed:', ex);
        if (ex && ex.name === 'TypeError') { try { res = await navigator.contacts.select(['name'], { multiple: true }); } catch (e2) { res = null; } }
    }
    if (Array.isArray(res) && res.length) {
        const c = res[0] || {};
        const name = firstStr(c.name), phone = firstStr(c.tel);
        if (name || phone) { chooseContact(name || phone, phone); return true; }
    }
    if (!silentFail) setContactHint("Your phone's contact screen didn't send the contact back. Use Google contacts instead — phone contacts saved to your Google account show up there.");
    return false;
}

// ---------- Google contacts (People API, read-only) ----------
// Uses the same Google account you sign in with. Contacts are kept on this device only.
const GOOGLE_CONTACTS_SCOPE = 'https://www.googleapis.com/auth/contacts.readonly';
const PEOPLE_API_ENABLE_URL = `https://console.cloud.google.com/apis/library/people.googleapis.com?project=${firebaseConfig.projectId}`;
let googleContacts = null;
try { localStorage.removeItem('hisab_contact_book'); } catch (e) { } // old .vcf import, no longer used
function loadCachedGoogleContacts() {
    if (googleContacts) return googleContacts;
    try { const c = JSON.parse(localStorage.getItem('hisab_google_contacts') || 'null'); if (c && Array.isArray(c.list)) googleContacts = c; } catch (e) { }
    return googleContacts;
}
function setContactHint(html) { const el = document.getElementById('contact-import-hint'); if (el) el.innerHTML = html || ''; }
function updateGoogleButton(busy) {
    const lbl = document.getElementById('contact-google-label'); if (!lbl) return;
    const c = loadCachedGoogleContacts();
    lbl.innerText = busy ? 'Loading…' : c ? `Refresh Google (${c.list.length})` : 'Google contacts';
    const btn = document.getElementById('contact-google-btn'); if (btn) btn.disabled = !!busy;
}
// An access token for one Google API scope, kept for 50 minutes in this tab.
async function googleToken(scope, key, force) {
    if (!force) try {
        const t = JSON.parse(sessionStorage.getItem(key) || 'null');
        if (t && t.exp > Date.now() + 60000) return t.token;
    } catch (e) { }
    const prov = new GoogleAuthProvider();
    prov.addScope(scope);
    const result = currentUser
        ? await reauthenticateWithPopup(currentUser, (prov.setCustomParameters({ login_hint: currentUser.email || '' }), prov))
        : await signInWithPopup(auth, (prov.setCustomParameters({ prompt: 'select_account' }), prov));
    const cred = GoogleAuthProvider.credentialFromResult(result);
    const token = cred && cred.accessToken;
    if (!token) throw new Error('Google did not give Hisab access.');
    try { sessionStorage.setItem(key, JSON.stringify({ token, exp: Date.now() + 50 * 60000 })); } catch (e) { }
    return token;
}
window.__googleToken = (...a) => googleToken(...a);
async function googleContactsToken() {
    try {
        const t = JSON.parse(sessionStorage.getItem('hisab_gc_token') || 'null');
        if (t && t.exp > Date.now() + 60000) return t.token;
    } catch (e) { }
    const prov = new GoogleAuthProvider();
    prov.addScope(GOOGLE_CONTACTS_SCOPE);
    const result = currentUser
        ? await reauthenticateWithPopup(currentUser, (prov.setCustomParameters({ login_hint: currentUser.email || '' }), prov))
        : await signInWithPopup(auth, (prov.setCustomParameters({ prompt: 'select_account' }), prov));
    const cred = GoogleAuthProvider.credentialFromResult(result);
    const token = cred && cred.accessToken;
    if (!token) throw new Error('Google did not return access to contacts.');
    try { sessionStorage.setItem('hisab_gc_token', JSON.stringify({ token, exp: Date.now() + 50 * 60000 })); } catch (e) { }
    return token;
}
async function fetchGoogleContacts(token) {
    const out = []; let pageToken = '', guard = 0;
    do {
        const url = `https://people.googleapis.com/v1/people/me/connections?personFields=names,phoneNumbers&pageSize=1000&sortOrder=FIRST_NAME_ASCENDING${pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : ''}`;
        const r = await fetch(url, { headers: { Authorization: 'Bearer ' + token } });
        if (!r.ok) {
            let msg = ''; try { msg = (await r.json()).error.message || ''; } catch (e) { }
            const err = new Error(msg || ('HTTP ' + r.status)); err.status = r.status; throw err;
        }
        const j = await r.json();
        for (const p of j.connections || []) {
            const name = ((p.names || [])[0] || {}).displayName || '';
            const phones = (p.phoneNumbers || []).map(x => x.value).filter(Boolean);
            if (!name && !phones.length) continue;
            if (phones.length) phones.slice(0, 3).forEach(ph => out.push({ name: name || ph, phone: ph }));
            else out.push({ name, phone: '' });
        }
        pageToken = j.nextPageToken || '';
    } while (pageToken && ++guard < 20);
    return out;
}
async function loadGoogleContacts(interactive) {
    updateGoogleButton(true);
    setContactHint('Connecting to your Google contacts…');
    try {
        const token = await googleContactsToken();
        const list = await fetchGoogleContacts(token);
        googleContacts = { at: Date.now(), list };
        try { localStorage.setItem('hisab_google_contacts', JSON.stringify(googleContacts)); } catch (e) { }
        setContactHint(list.length ? `${list.length} Google contacts on this device. Search above.` : 'Your Google account has no saved contacts yet.');
        renderContactChooser();
    } catch (e) {
        console.warn('Google contacts failed:', e);
        sessionStorage.removeItem('hisab_gc_token');
        const m = String(e && e.message || '');
        if (e && e.code && /popup-closed|cancelled-popup/.test(e.code)) setContactHint('Google sign-in was closed. Tap Google contacts to try again.');
        else if (e && e.code === 'auth/popup-blocked') setContactHint('Your browser blocked the Google window. Allow pop-ups for this site, then tap Google contacts again.');
        else if (e && e.code === 'auth/user-mismatch') setContactHint('Choose the same Google account you use for Hisab.');
        else if (e && e.status === 403 && /People API|has not been used|disabled/i.test(m)) setContactHint(`Google contacts aren't switched on for Hisab yet. <a href="${PEOPLE_API_ENABLE_URL}" target="_blank" rel="noopener">Enable the People API</a> (one click, while signed in as the app's owner), wait a minute, then try again.`);
        else if (e && (e.status === 401 || e.status === 403)) setContactHint('Google didn\'t allow access to contacts. Tap Google contacts and tick "See and download your contacts".');
        else setContactHint("Couldn't load Google contacts: " + escapeHTML(m || 'check your connection'));
    } finally { updateGoogleButton(false); }
}
function openContactChooser(reason) {
    loadCachedGoogleContacts();
    const s = document.getElementById('contact-search'); s.value = document.getElementById('debt-desc').value || '';
    const pb = document.getElementById('contact-phone-btn'); if (pb) pb.style.display = contactPickerSupported() ? '' : 'none';
    const srcBox = document.querySelector('.contact-sources'); if (srcBox) srcBox.style.gridTemplateColumns = contactPickerSupported() ? '1fr 1fr' : '1fr';
    setContactHint(reason === 'empty'
        ? (googleContacts ? "Your phone's contact screen didn't send the contact back, so pick from your Google contacts below." : "Your phone's contact screen didn't send the contact back. Tap <b>Google contacts</b> — phone contacts saved to your Google account show up there.")
        : googleContacts ? `${googleContacts.list.length} Google contacts on this device.` : 'Tap <b>Google contacts</b> to search the contacts saved in your Google (Gmail) account.');
    updateGoogleButton(false);
    renderContactChooser();
    openModal('contact-modal');
    setTimeout(() => s.focus(), 60);
}
function renderContactChooser() {
    const box = document.getElementById('contact-results'); if (!box) return;
    const raw = document.getElementById('contact-search').value.trim();
    const q = normName(raw), qd = q.replace(/\D/g, '');
    ensurePeople();
    const saved = budgetData.people.map(p => ({ name: p.name, phone: p.phone || '' }));
    const savedNames = new Set(saved.map(c => normName(c.name)));
    const book = ((loadCachedGoogleContacts() || {}).list || []).filter(c => !savedNames.has(normName(c.name)));
    const match = c => !q || normName(c.name).includes(q) || (qd.length >= 3 && String(c.phone).replace(/\D/g, '').includes(qd));
    const a = saved.filter(match).slice(0, 30), b = book.filter(match).slice(0, 80);
    const item = c => `<button class="contact-item" onclick='chooseContact(${escapeHTML(JSON.stringify(c.name))}, ${escapeHTML(JSON.stringify(c.phone))})'><span class="ci-name">${escapeHTML(c.name)}</span><span class="ci-phone">${escapeHTML(c.phone || '')}</span></button>`;
    let html = '';
    if (a.length) html += `<div class="ci-head">Already in Hisab</div>` + a.map(item).join('');
    if (b.length) html += `<div class="ci-head">Google contacts</div>` + b.map(item).join('');
    if (raw && !a.some(c => normName(c.name) === q)) html += `<button class="contact-item new" onclick='chooseContact(${escapeHTML(JSON.stringify(raw))}, "")'><span class="ci-name">+ Use "${escapeHTML(raw)}"</span></button>`;
    box.innerHTML = html || `<div class="muted" style="padding:14px 4px; font-size:13px;">${q ? 'No matches.' : 'No contacts yet. Type a name above.'}</div>`;
}
function chooseContact(name, phone) {
    name = String(name || '').trim(); phone = String(phone || '').trim();
    const nameEl = document.getElementById('debt-desc'), phEl = document.getElementById('debt-phone');
    nameEl.value = name;
    if (phone) phEl.value = phone;
    else { phEl.value = ''; debtNameTyped(); }
    pickedContact = { name: nameEl.value, phone: phEl.value, at: Date.now() };
    closeModal('contact-modal');
    if (name) showToast(phone ? `${name} · ${phone}` : name, '👤');
    focusSoon('debt-amount');
}
// Returning from the phone's contact screen triggers a cloud sync; make sure the picked contact stays in the form.
function reapplyPickedContact() {
    if (!pickedContact || Date.now() - pickedContact.at > 15000) return;
    const m = document.getElementById('debt-modal'); if (!m || m.style.display !== 'flex') return;
    const nameEl = document.getElementById('debt-desc'), phEl = document.getElementById('debt-phone');
    if (!nameEl.value.trim() && pickedContact.name) nameEl.value = pickedContact.name;
    if (!phEl.value.trim() && pickedContact.phone) phEl.value = pickedContact.phone;
}
['focus', 'visibilitychange'].forEach(ev => window.addEventListener(ev, () => { reapplyPickedContact(); setTimeout(reapplyPickedContact, 800); setTimeout(reapplyPickedContact, 2500); }));

// ---------- Sub-tabs, snapshot and upcoming ----------
function setBudgetView(v) {
    if (!['overview', 'expenses', 'people', 'zakat'].includes(v)) v = 'overview';
    localStorage.setItem('hisab_budget_view', v);
    document.querySelectorAll('#budget-view-pills .filter-pill').forEach(b => b.classList.toggle('active', b.dataset.bview === v));
    document.querySelectorAll('.budget-view').forEach(s => s.classList.toggle('active', s.dataset.bview === v));
    if (v === 'overview' && typeof expenseCategoryChart !== 'undefined' && expenseCategoryChart) { try { expenseCategoryChart.resize(); } catch (e) { } }
    if (v === 'zakat' && budgetViewInit) renderZakat();
}
function shiftExpenseMonth(d) { expenseMonthOffset = Math.min(0, expenseMonthOffset + d); renderBudget(); }
function openZakatInBudget() { switchTab('budget'); setBudgetView('zakat'); }

function renderBudgetSnapshot() {
    const el = document.getElementById('budget-snapshot'); if (!el) return;
    const t = debtTotals();
    const z = zakatCalc();
    const tile = (label, value, color, view, sub) => `<button class="snap-tile" onclick="setBudgetView('${view}')"><div class="l">${label}</div><div class="v" style="color:${color}">${value}</div>${sub ? `<div class="s">${sub}</div>` : ''}</button>`;
    el.innerHTML = [
        tile('Owed to you', inr(t.lent), 'var(--green)', 'people'),
        tile('You owe', inr(t.borrowed), 'var(--rose)', 'people'),
        tile('Wealth', z.hasAssets ? inr(z.net) : '—', 'var(--indigo)', 'zakat', z.hasAssets ? (z.aboveNisab === false ? 'below nisab' : 'above nisab') : 'set up zakat'),
        tile('Zakat due', z.hasAssets ? inr(Math.max(0, z.outstanding)) : '—', 'var(--brand)', 'zakat', z.hasAssets ? (z.next ? 'next ' + z.next.hijri.replace(/ \d{4}$/, '') : (z.outstanding < 0 ? 'paid ahead' : '')) : ''),
    ].join('');
}
function renderBudgetUpcoming() {
    const el = document.getElementById('budget-upcoming'); if (!el) return;
    const ctx = Core.ctxFromLocalDate(new Date());
    const items = [];
    for (const d of budgetData.debts || []) {
        const st = Core.debtStatus(d, ctx);
        if (st.active && st.daysLeft <= 7) items.push({ days: st.daysLeft, html: `<b>${escapeHTML(d.desc)}</b> — ${d.type === 'lent' ? 'owes you' : 'you owe'} ${inr(st.pending)} · ${Core.dueLabel(st.daysLeft)}`, view: 'people' });
    }
    for (const b of budgetData.bills || []) {
        try { const bs = Core.billStatus(b, ctx); if (bs.inWindow) items.push({ days: bs.daysLeft, html: `<b>${escapeHTML(b.name)}</b> — ${inr(b.amount)} · ${Core.dueLabel(bs.daysLeft)}`, view: 'expenses' }); } catch (e) { }
    }
    for (const r of expectedIncomes()) items.push({ days: -0.5, html: `<b>${escapeHTML(r.name)}</b> — expected ₹${Number(r.amount).toLocaleString('en-IN')} <button class="btn-sm" onclick="event.stopPropagation(); openIncomeModal({ recId: '${r.id}' })" style="margin:0 0 0 6px; padding:4px 10px; min-height:0;">Log</button>`, view: 'expenses' });
    const ze = zakatEngine();
    if (ze && ze.outstanding > 0.5) items.push({ days: -1, html: `<b>Zakat due</b> — ₹${Math.round(ze.outstanding).toLocaleString('en-IN')}`, view: 'zakat' });
    else if (ze && ze.upcoming[0] && Core.daysBetweenKeys(toDateKey(Date.now()), ze.upcoming[0].key) <= 30) items.push({ days: Core.daysBetweenKeys(toDateKey(Date.now()), ze.upcoming[0].key), html: `<b>Zakat</b> — about ₹${Math.round(ze.upcoming[0].zakat).toLocaleString('en-IN')} on ${ze.upcoming[0].hijri}`, view: 'zakat' });
    items.sort((a, b) => a.days - b.days);
    el.innerHTML = items.length ? `<div class="card"><div class="card-head"><h3>Coming up</h3></div>${items.slice(0, 6).map(i => `<div class="up-row" onclick="setBudgetView('${i.view}')">${i.html}</div>`).join('')}</div>` : '';
}

// ==========================================
// HIJRI HELPERS (UI) — every money entry is stamped with its Hijri date
// ==========================================
function hijriAdj() {
    const z = budgetData.zakat || {};
    Core.setHijriMonthStarts(z.monthStarts); // months you set by moon sighting
    return Number(z.hijriAdj) || 0;
}
function hijriOfMs(ms) { return Core.hijriKey(toDateKey(ms), hijriAdj()); }
function hijriText(ms) { return Core.hijriLabel(toDateKey(ms), hijriAdj(), true); }
// Small line under a date input showing its Hijri date.
function hijriHint(inputId, hintId) {
    const v = document.getElementById(inputId)?.value || toDateKey(Date.now());
    const el = document.getElementById(hintId); if (el) el.innerText = Core.hijriLabel(v, hijriAdj());
}
// Date picker with Gregorian and Hijri fields kept in sync. Either can be typed.
function hijriPickerHTML(prefix, key, label) {
    key = key || toDateKey(Date.now());
    const h = Core.hijriParts(key, hijriAdj());
    const yNow = Core.hijriParts(toDateKey(Date.now()), hijriAdj()).y;
    const days = Array.from({ length: 30 }, (_, i) => `<option value="${i + 1}" ${h.d === i + 1 ? 'selected' : ''}>${i + 1}</option>`).join('');
    const months = Core.HIJRI_MONTHS.map((m, i) => `<option value="${i + 1}" ${h.m === i + 1 ? 'selected' : ''}>${m}</option>`).join('');
    const years = Array.from({ length: 8 }, (_, i) => yNow - 6 + i).map(y => `<option value="${y}" ${h.y === y ? 'selected' : ''}>${y}</option>`).join('');
    return `<label class="field-label" for="${prefix}-g">${label || 'Date'}</label>
        <div class="hijri-picker">
            <input type="date" id="${prefix}-g" value="${key}" onchange="hpFromGreg('${prefix}')">
            <div class="hp-h"><span class="hp-l">Hijri</span><select id="${prefix}-hd" onchange="hpFromHijri('${prefix}')" aria-label="Hijri day">${days}</select><select id="${prefix}-hm" onchange="hpFromHijri('${prefix}')" aria-label="Hijri month">${months}</select><select id="${prefix}-hy" onchange="hpFromHijri('${prefix}')" aria-label="Hijri year">${years}</select></div>
        </div>`;
}
function hpFromGreg(prefix) {
    const k = document.getElementById(prefix + '-g').value; if (!k) return;
    const h = Core.hijriParts(k, hijriAdj());
    document.getElementById(prefix + '-hd').value = h.d; document.getElementById(prefix + '-hm').value = h.m;
    const ys = document.getElementById(prefix + '-hy');
    if (![...ys.options].some(o => Number(o.value) === h.y)) ys.insertAdjacentHTML('beforeend', `<option value="${h.y}">${h.y}</option>`);
    ys.value = h.y;
}
function hpFromHijri(prefix) {
    const k = Core.gregFromHijri(Number(document.getElementById(prefix + '-hy').value), Number(document.getElementById(prefix + '-hm').value), Number(document.getElementById(prefix + '-hd').value), hijriAdj());
    document.getElementById(prefix + '-g').value = k;
    hpFromGreg(prefix);   // snaps a 30th that doesn't exist
}
function hpValue(prefix) { return document.getElementById(prefix + '-g')?.value || toDateKey(Date.now()); }
function keyToMs(k) { return new Date(k + 'T12:00:00').getTime(); }

// ==========================================
// ACCOUNTS (cash in hand, bank accounts) — used by income, expenses, debts, zakat
// ==========================================
function zAccounts() { return ((budgetData.zakat || {}).accounts || []); }
function defaultAccountId() { const z = budgetData.zakat || {}; const a = zAccounts(); return (a.find(x => x.id === z.defaultAccount) || a[0] || {}).id || ''; }
// Which account money came from / went into. Always shown; the last option adds a new account
// (cash in hand, a bank account…) without leaving the form you're in.
let pendingAcctSelect = null;
const ACCT_ICON = { cash: '💵', bank: '🏦', wallet: '📱', other: '💼' };
function fillAccountSelect(selectId, wrapId, chosen) {
    const sel = document.getElementById(selectId), wrap = document.getElementById(wrapId);
    const accts = zAccounts();
    if (wrap) wrap.style.display = '';
    if (!sel) return;
    sel.innerHTML = (accts.length ? '' : `<option value="">Not set yet</option>`)
        + accts.map(a => `<option value="${a.id}">${ACCT_ICON[a.type] || '🏦'} ${escapeHTML(a.name)}</option>`).join('')
        + `<option value="__new">＋ Add account…</option>`;
    const want = chosen && accts.some(a => a.id === chosen) ? chosen : defaultAccountId();
    sel.value = want || '';
    sel.onchange = () => {
        if (sel.value !== '__new') return;
        pendingAcctSelect = { selectId, wrapId };
        sel.value = defaultAccountId() || '';
        openAccountModal();
    };
}
function chosenAccount(selectId) { const v = document.getElementById(selectId)?.value; return (v && v !== '__new') ? v : (defaultAccountId() || ''); }

// ==========================================
// INCOME
// ==========================================
const INCOME_SOURCES = { salary: '💼 Salary', business: '🏪 Business', freelance: '🧑‍💻 Freelance / side work', rent: '🏠 Rent received', profit: '📈 Profit / dividend', gift: '🎁 Gift', other: '💰 Other' };
let txFilter = 'all';

function openExpenseModal(id) {
    const e = id ? (budgetData.expenses || []).find(x => String(x.id) === String(id)) : null;
    document.getElementById('expense-edit-id').value = e ? e.id : '';
    document.getElementById('expense-modal-title').innerText = e ? 'Edit expense' : 'Add expense';
    document.getElementById('expense-delete-btn').style.display = e ? '' : 'none';
    document.getElementById('expense-desc').value = e ? (e.desc || '') : '';
    document.getElementById('expense-amount').value = e ? e.amount : '';
    if (e) document.getElementById('expense-category').value = BILL_CATS[e.category] ? e.category : 'other';
    document.getElementById('expense-date').value = toDateKey(e ? e.date : Date.now());
    hijriHint('expense-date', 'expense-hijri');
    fillAccountSelect('expense-account', 'expense-acct-wrap', e && e.accountId);
    openModal('expense-modal');
    if (!e) focusSoon('expense-desc');
}
function openIncomeModal(opts = {}) {
    if (!Array.isArray(budgetData.income)) budgetData.income = [];
    const src = document.getElementById('income-source');
    src.innerHTML = Object.entries(INCOME_SOURCES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
    const ed = opts.editId ? budgetData.income.find(x => String(x.id) === String(opts.editId)) : null;
    const r = !ed && opts.recId ? (budgetData.incomeRecurring || []).find(x => x.id === opts.recId) : null;
    document.getElementById('income-edit-id').value = ed ? ed.id : '';
    document.getElementById('income-delete-btn').style.display = ed ? '' : 'none';
    document.getElementById('income-rec-id').value = r ? r.id : '';
    document.getElementById('income-amount').value = ed ? ed.amount : r ? r.amount : '';
    src.value = ed ? (INCOME_SOURCES[ed.source] ? ed.source : 'other') : r ? r.source : 'salary';
    document.getElementById('income-desc').value = ed ? (ed.desc || '') : r ? r.name : '';
    document.getElementById('income-date-picker').innerHTML = hijriPickerHTML('inc', toDateKey(ed ? ed.date : Date.now()), 'Date received');
    fillAccountSelect('income-account', 'income-acct-wrap', ed ? ed.accountId : r && r.accountId);
    document.getElementById('income-repeat').checked = !!opts.recurring;
    document.getElementById('income-repeat-row').style.display = r || ed ? 'none' : '';
    document.getElementById('income-modal-title').innerText = ed ? 'Edit income' : r ? `Log ${r.name}` : (opts.recurring ? 'Add monthly income' : 'Add income');
    openModal('income-modal');
    focusSoon('income-amount');
}
function saveIncome() {
    if (!Array.isArray(budgetData.income)) budgetData.income = [];
    const amount = parseFloat(document.getElementById('income-amount').value);
    if (!(amount > 0)) return alert('Enter an amount greater than 0.');
    const source = document.getElementById('income-source').value || 'other';
    const desc = document.getElementById('income-desc').value.trim() || INCOME_SOURCES[source].replace(/^\S+\s/, '');
    const key = hpValue('inc');
    const date = keyToMs(key);
    const accountId = chosenAccount('income-account');
    const editId = document.getElementById('income-edit-id').value;
    const ed = editId ? budgetData.income.find(x => String(x.id) === String(editId)) : null;
    if (ed) {
        Object.assign(ed, { desc, source, amount, date, hijri: Core.hijriKey(key, hijriAdj()), accountId });
        const lg = activityHistory.find(h => String(h.id) === String(ed.id) + 'l');
        if (lg) { lg.title = 'Income: ' + desc; lg.amount = amount; lg.timestamp = date; lg.updatedAt = freshStamp(); }
        document.getElementById('income-edit-id').value = '';
        closeModal('income-modal'); saveData(); renderBudget();
        showToast('Income updated', '✏️');
        return;
    }
    const id = 'in' + Date.now().toString(36);
    const recId = document.getElementById('income-rec-id').value;
    const rec = { id, desc, source, amount, date, hijri: Core.hijriKey(key, hijriAdj()), accountId };
    if (recId) rec.recurringId = recId;
    budgetData.income.push(rec);
    if (recId) { const r = (budgetData.incomeRecurring || []).find(x => x.id === recId); if (r) { (r.received || (r.received = {}))[key.slice(0, 7)] = id; r.amount = amount; } }
    if (!recId && document.getElementById('income-repeat').checked) {
        if (!Array.isArray(budgetData.incomeRecurring)) budgetData.incomeRecurring = [];
        budgetData.incomeRecurring.push({ id: 'ir' + Date.now().toString(36), name: desc, source, amount, day: Number(key.slice(8)), accountId, received: { [key.slice(0, 7)]: id } });
    }
    const log = { id: id + 'l', taskId: 'income-' + id, category: 'budget', timestamp: date, title: 'Income: ' + desc, actionType: 'income', amount };
    activityHistory.push(log); syncToGoogleSheets(log);
    closeModal('income-modal'); saveData(); renderBudget();
    showToast(`₹${amount.toLocaleString('en-IN')} income logged`, '💰');
}
function deleteIncome(id) {
    showConfirmSheet('Delete this income entry?', { title: 'Delete income', icon: '🗑️', okText: 'Delete', danger: true }).then(ok => {
        if (!ok) return;
        removeIncome(id);
        closeModal('income-modal');
        saveData(); renderBudget();
    });
}
function removeIncome(id) {
    budgetData.income = (budgetData.income || []).filter(i => String(i.id) !== String(id));
    for (const r of budgetData.incomeRecurring || []) for (const [m, v] of Object.entries(r.received || {})) if (v === id) delete r.received[m];
    markDeleted(id + 'l');
    activityHistory = activityHistory.filter(h => h.id !== id + 'l');
}
function deleteRecurringIncome(id) {
    showConfirmSheet('Stop expecting this income every month? Entries already logged stay.', { title: 'Remove monthly income', icon: '🗑️', okText: 'Remove', danger: true }).then(ok => {
        if (!ok) return;
        budgetData.incomeRecurring = (budgetData.incomeRecurring || []).filter(r => r.id !== id);
        saveData(); renderBudget();
    });
}
// Monthly incomes whose day has come this month but aren't logged yet.
function expectedIncomes() {
    const today = toDateKey(Date.now()); const ym = today.slice(0, 7); const day = Number(today.slice(8));
    return (budgetData.incomeRecurring || []).filter(r => !(r.received || {})[ym] && day >= Math.min(Number(r.day) || 1, 28));
}

function setTxFilter(f) {
    txFilter = f;
    document.querySelectorAll('#tx-filter-pills .filter-pill').forEach(b => b.classList.toggle('active', b.dataset.tf === f));
    renderTransactions();
}
// Every money movement (expenses, income, lend/borrow, repayments, zakat) as rows that open their editor.
function moneyRows(inYm) {
    const rows = [];
    for (const e of budgetData.expenses || []) if (inYm(e.date)) rows.push({ k: 'out', sign: -1, desc: e.desc, sub: (BILL_CATS[e.category || 'other'] || 'Other') + (e.billId ? ' · recurring bill' : ''), amount: Number(e.amount) || 0, date: e.date, open: `openExpenseModal('${e.id}')` });
    for (const i of budgetData.income || []) if (inYm(i.date)) rows.push({ k: 'in', sign: 1, desc: i.desc, sub: INCOME_SOURCES[i.source || 'other'] || 'Income', amount: Number(i.amount) || 0, date: i.date, open: `openIncomeModal({ editId: '${i.id}' })` });
    let lentM = 0, borrowedM = 0, backIn = 0, backOut = 0, zakatM = 0;
    for (const d of budgetData.debts || []) {
        const who = d.desc || 'Someone';
        if (inYm(d.date)) {
            if (d.type === 'lent') lentM += Number(d.amount) || 0; else borrowedM += Number(d.amount) || 0;
            const forTxt = d.forName ? (d.type === 'lent' ? ` (${d.forName}'s money)` : ` for ${d.forName}`) : '';
            rows.push({ k: 'people', kind: d.type, sign: d.type === 'lent' ? -1 : 1, desc: (d.type === 'lent' ? `Lent to ${who}` : `Borrowed from ${who}`) + forTxt, sub: (d.forName ? 'not your money · not in zakat · ' : '') + (d.fromDebtId ? (() => { const s2 = (budgetData.debts || []).find(x => String(x.id) === String(d.fromDebtId)); return s2 ? `from ${s2.desc}'s loan · ` : ''; })() : '') + (d.note ? d.note + ' · ' : '') + (Math.max(0, d.amount - (d.repaid || 0)) > 0 ? `${inr(d.amount - (d.repaid || 0))} pending` : 'settled'), amount: Number(d.amount) || 0, date: d.date, open: `openDebtModal(null, null, '${d.id}')` });
        }
        (d.payments || []).forEach((pay, idx) => {
            if (!inYm(pay.date)) return;
            if (d.type === 'lent') backIn += Number(pay.amount) || 0; else backOut += Number(pay.amount) || 0;
            rows.push({ k: 'people', kind: 'repay', sign: d.type === 'lent' ? 1 : -1, desc: d.type === 'lent' ? `${who} paid you back` : `You paid ${who} back`, sub: 'Repayment', amount: Number(pay.amount) || 0, date: pay.date, open: `openRepayEdit('${d.id}', ${idx})` });
        });
    }
    const zp = (budgetData.zakat && Array.isArray(budgetData.zakat.payments)) ? budgetData.zakat.payments : [];
    for (const p of zp) if (inYm(p.date)) { zakatM += Number(p.amount) || 0; rows.push({ k: 'zakat', sign: -1, desc: 'Zakat paid' + (p.to ? ` · ${p.to}` : ''), sub: p.kind === 'advance' ? 'Paid in advance' : 'Zakat', amount: Number(p.amount) || 0, date: p.date, open: `openZakatPay(null, '${p.id}')` }); }
    return { rows, lentM, borrowedM, backIn, backOut, zakatM };
}
function txRowHTML(r) {
    const dd = new Date(r.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
    return `<button class="tx-row ${r.k} ${r.kind || ''}" onclick="${escapeHTML(r.open)}">
        <span class="tx-ico">${r.k === 'in' ? '↓' : r.k === 'out' ? '↑' : r.k === 'zakat' ? '🕌' : r.kind === 'repay' ? '↩' : '🤝'}</span>
        <span class="tx-main"><span class="tx-desc">${escapeHTML(r.desc)}</span><span class="tx-sub">${dd} · ${escapeHTML(hijriText(r.date))} · ${escapeHTML(r.sub)}</span></span>
        <span class="tx-amt">${r.sign > 0 ? '+' : '−'}₹${r.amount.toLocaleString('en-IN')}</span>
        <svg class="icon icon-sm tx-edit" aria-hidden="true"><use href="#i-pen"/></svg>
    </button>`;
}
function renderTransactions() {
    const list = document.getElementById('expense-list-container'); if (!list) return;
    const now = new Date();
    const sel = new Date(now.getFullYear(), now.getMonth() + expenseMonthOffset, 1);
    const ym = `${sel.getFullYear()}-${String(sel.getMonth() + 1).padStart(2, '0')}`;
    const lbl = document.getElementById('expense-month-label');
    if (lbl) lbl.innerText = sel.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    const q = (document.getElementById('expense-search')?.value || '').trim().toLowerCase();
    const inYm = ms => toDateKey(ms).slice(0, 7) === ym;
    const { rows, lentM, borrowedM, backIn, backOut, zakatM } = moneyRows(inYm);
    const dd = ms => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
    const mm = Core.monthMoney(budgetData, ym, toDateKey);
    const sumEl = document.getElementById('tx-sum');
    if (sumEl) sumEl.innerHTML = `<div><span class="l">Income</span><span class="v pos">₹${mm.income.toLocaleString('en-IN')}</span></div><div><span class="l">Spent</span><span class="v neg">₹${mm.spent.toLocaleString('en-IN')}</span></div><div><span class="l">Saved</span><span class="v ${mm.saved < 0 ? 'neg' : ''}">₹${mm.saved.toLocaleString('en-IN')}</span></div>`;
    const other = document.getElementById('tx-other-line');
    if (other) {
        const bits = [];
        if (lentM) bits.push(`lent ${inr(lentM)}`); if (borrowedM) bits.push(`borrowed ${inr(borrowedM)}`);
        if (backIn) bits.push(`got back ${inr(backIn)}`); if (backOut) bits.push(`paid back ${inr(backOut)}`);
        if (zakatM) bits.push(`zakat ${inr(zakatM)}`);
        other.innerHTML = bits.length ? `Also this month: ${bits.join(' · ')}. <span class="muted">Lending, borrowing and zakat aren't counted as spending.</span>` : '';
    }
    const tot = document.getElementById('expense-month-total');
    if (tot) tot.innerText = mm.rate != null ? `${mm.rate}% of income saved` : '';
    const shown = rows.filter(r => (txFilter === 'all' || r.k === txFilter) && (!q || String(r.desc || '').toLowerCase().includes(q) || String(r.sub).toLowerCase().includes(q))).sort((a, b) => b.date - a.date);
    if (!shown.length) { list.innerHTML = `<p style="color:var(--muted); text-align:center;">${q ? 'Nothing matches your search.' : 'Nothing logged for this month.'}</p>`; }
    else list.innerHTML = shown.map(txRowHTML).join('');
    const ri = document.getElementById('recurring-income-list');
    if (ri) {
        const recs = budgetData.incomeRecurring || [];
        const cur = toDateKey(Date.now()).slice(0, 7);
        ri.innerHTML = recs.length ? recs.map(r => `<div class="bill-row"><div style="flex:1; min-width:0;"><div style="font-weight:650;">${escapeHTML(r.name)}</div><div class="muted" style="font-size:12.5px;">₹${Number(r.amount).toLocaleString('en-IN')} · around day ${r.day} · ${(r.received || {})[cur] ? '<span style="color:var(--green)">received this month</span>' : 'not logged this month'}</div></div>${(r.received || {})[cur] ? '' : `<button class="btn-sm" onclick="openIncomeModal({ recId: '${r.id}' })" style="margin:0;">Log</button>`}<button class="btn-icon" onclick="deleteRecurringIncome('${r.id}')" aria-label="Remove">🗑️</button></div>`).join('')
            : '<div class="muted" style="font-size:13px; padding:10px 0;">Add your salary or any income that comes every month — Hisab will remind you to log it.</div>';
    }
}
function renderBudgetRecent() {
    const el = document.getElementById('budget-recent'); if (!el) return;
    const rows = moneyRows(() => true).rows.sort((a, b) => b.date - a.date).slice(0, 6);
    el.innerHTML = rows.length
        ? `<div class="card-head"><h3>Recent</h3><button class="btn-sm btn-ghost" onclick="setBudgetView('expenses')">See all</button></div>${rows.map(txRowHTML).join('')}<div class="field-hint" style="margin-top:2px;">Tap any entry to change or delete it.</div>`
        : `<div class="card-head"><h3>Recent</h3></div><div class="muted" style="font-size:13px;">Nothing logged yet. Use <b>+ Expense</b>, <b>+ Income</b> or <b>Lend / borrow</b> above.</div>`;
}
function toggleLimitForm() {
    const f = document.getElementById('budget-limit-form'); if (!f) return;
    const open = f.style.display === 'none';
    f.style.display = open ? '' : 'none'; f.dataset.open = open ? '1' : '';
    if (open) { const i = document.getElementById('budget-set-limit'); i.value = budgetData.limit || ''; i.focus(); }
}
function renderMonthMoneyLine() {
    const el = document.getElementById('month-money-line'); if (!el) return;
    const mm = Core.monthMoney(budgetData, toDateKey(Date.now()).slice(0, 7), toDateKey);
    el.innerHTML = mm.income > 0
        ? `<span>Income <b class="pos">₹${mm.income.toLocaleString('en-IN')}</b></span><span>Saved <b class="${mm.saved < 0 ? 'neg' : 'pos'}">₹${mm.saved.toLocaleString('en-IN')}</b>${mm.rate != null ? ` (${mm.rate}%)` : ''}</span>`
        : `<span class="muted">Log your income to see what you really save. <a href="#" onclick="openIncomeModal(); return false;">Add income</a></span>`;
}

// ==========================================
// MONTHLY REPORT — money, Deen and tasks for one month
// ==========================================
let reportMonthOffset = 0;
function reportShift(d) { reportMonthOffset = Math.min(0, reportMonthOffset + d); renderMonthlyReport(); }
function openMonthlyReport(offset) { reportMonthOffset = Math.min(0, Number(offset) || 0); renderMonthlyReport(); openModal('monthly-report-modal'); }
function ymOffset(off) { const n = new Date(); const d = new Date(n.getFullYear(), n.getMonth() + off, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }
function renderMonthlyReport() {
    const ym = ymOffset(reportMonthOffset), prevYm = ymOffset(reportMonthOffset - 1);
    const [y, m] = ym.split('-').map(Number);
    const first = `${ym}-01`, last = toDateKey(new Date(y, m, 0).getTime() + 43200000);
    const isCurrent = reportMonthOffset === 0;
    const endKey = isCurrent ? toDateKey(Date.now()) : last;
    document.getElementById('mr-title').innerText = new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    const h1 = Core.hijriParts(first, hijriAdj()), h2 = Core.hijriParts(endKey, hijriAdj());
    document.getElementById('mr-sub').innerText = `${Core.HIJRI_MONTHS[h1.m - 1]}${h1.m !== h2.m ? ' – ' + Core.HIJRI_MONTHS[h2.m - 1] : ''} ${h2.y}${isCurrent ? ' · so far' : ''}`;
    document.getElementById('mr-next').disabled = isCurrent;

    const mm = Core.monthMoney(budgetData, ym, toDateKey), pm = Core.monthMoney(budgetData, prevYm, toDateKey);
    const r = n => '₹' + Math.round(n).toLocaleString('en-IN');
    const delta = (a, b, lowerIsGood) => { if (!b) return ''; const pct = Math.round((a - b) / b * 100); if (!pct) return '<span class="mr-d">same as last month</span>'; const good = lowerIsGood ? pct < 0 : pct > 0; return `<span class="mr-d ${good ? 'pos' : 'neg'}">${pct > 0 ? '▲' : '▼'} ${Math.abs(pct)}% vs last month</span>`; };
    const catRows = Object.entries(mm.byCat).sort((a, b) => b[1] - a[1]).slice(0, 6);
    const maxCat = catRows.length ? catRows[0][1] : 1;
    const srcRows = Object.entries(mm.bySrc).sort((a, b) => b[1] - a[1]);

    // Deen
    const dmap = dailyDeenMap();
    let hizb = 0, swalath = 0, dhikr = 0, on = 0, late = 0, missed = 0, juz = 0, tasksDone = 0;
    const activeDays = new Set();
    for (let k = first; k <= endKey; k = Core.addDaysKey(k, 1)) {
        const d = dmap[k]; if (d) { hizb += d.hizb; swalath += d.swalath; dhikr += d.dhikr; }
        const pr = (extraData.prayerLog || {})[k] || {};
        for (const v of Object.values(pr)) { if (v === 'on') on++; else if (v === 'late') late++; else if (v === 'missed') missed++; }
    }
    for (const h of activityHistory) {
        if (!h || toDateKey(h.timestamp).slice(0, 7) !== ym) continue;
        if (/^completed juz/i.test(h.title || '')) juz++;
        if (h.actionType === 'complete' && h.category !== 'deen' && h.category !== 'budget') { tasksDone++; activeDays.add(toDateKey(h.timestamp)); }
    }
    const prayed = on + late, logged = on + late + missed;

    // Zakat position at month end
    const ze = zakatEngine();
    const pt = ze ? ze.series.filter(s => s.key <= endKey && s.key >= first) : [];
    const endPt = pt[pt.length - 1];
    const belowDays = pt.filter(s => !s.above).length;

    document.getElementById('mr-body').innerHTML = `
        <div class="mr-sec">Money</div>
        <div class="mr-grid">
            <div class="stat-box"><div class="l">Income</div><div class="v pos">${r(mm.income)}</div>${delta(mm.income, pm.income)}</div>
            <div class="stat-box"><div class="l">Spent</div><div class="v neg">${r(mm.spent)}</div>${delta(mm.spent, pm.spent, true)}</div>
            <div class="stat-box"><div class="l">Saved</div><div class="v ${mm.saved < 0 ? 'neg' : ''}">${r(mm.saved)}</div><span class="mr-d">${mm.rate != null ? mm.rate + '% of income' : 'log income to see your rate'}</span></div>
        </div>
        ${budgetData.limit ? `<div class="mr-line">${mm.spent > budgetData.limit ? `Over your ₹${Number(budgetData.limit).toLocaleString('en-IN')} limit by ${r(mm.spent - budgetData.limit)}.` : `${r(budgetData.limit - mm.spent)} under your ₹${Number(budgetData.limit).toLocaleString('en-IN')} limit.`}</div>` : ''}
        ${catRows.length ? `<div class="mr-sub">Where it went</div>${catRows.map(([c, v]) => `<div class="mr-bar"><span class="n">${escapeHTML(BILL_CATS[c] || c)}</span><span class="b"><i style="width:${Math.max(3, v / maxCat * 100)}%"></i></span><span class="a">${r(v)}</span></div>`).join('')}` : ''}
        ${mm.top.length ? `<div class="mr-sub">Biggest expenses</div>${mm.top.map(t => `<div class="mr-line">${escapeHTML(t.desc)} — <b>${r(t.amount)}</b></div>`).join('')}` : ''}
        ${srcRows.length ? `<div class="mr-sub">Income by source</div>${srcRows.map(([k, v]) => `<div class="mr-line">${INCOME_SOURCES[k] || k} — <b>${r(v)}</b></div>`).join('')}` : ''}
        ${(mm.lent || mm.borrowed || mm.gotBack || mm.paidBack) ? `<div class="mr-sub">Loans</div><div class="mr-line">${[mm.lent && `Lent ${r(mm.lent)}`, mm.gotBack && `got back ${r(mm.gotBack)}`, mm.borrowed && `borrowed ${r(mm.borrowed)}`, mm.paidBack && `paid back ${r(mm.paidBack)}`].filter(Boolean).join(' · ')}</div>` : ''}
        ${ze ? `<div class="mr-sub">Zakat</div><div class="mr-line">${endPt ? `Wealth at ${isCurrent ? 'today' : 'month end'}: <b>${r(endPt.wealth)}</b>${endPt.nisab ? ` — nisab ${r(endPt.nisab)}` : ''}. ` : ''}${belowDays ? `<span class="neg">Below nisab on ${belowDays} day${belowDays > 1 ? 's' : ''}.</span> ` : (pt.length ? 'Above nisab every day. ' : '')}${mm.zakat ? `Paid ${r(mm.zakat)}.` : ''}</div>` : ''}

        <div class="mr-sec">Deen</div>
        <div class="mr-grid">
            <div class="stat-box"><div class="l">Hizb</div><div class="v">${fmtNum1(hizb)}</div></div>
            <div class="stat-box"><div class="l">Swalath</div><div class="v">${Math.round(swalath).toLocaleString('en-IN')}</div></div>
            <div class="stat-box"><div class="l">Dhikr</div><div class="v">${Math.round(dhikr).toLocaleString('en-IN')}</div></div>
        </div>
        <div class="mr-line">${logged ? `Prayers logged: ${prayed} prayed (${on} on time, ${late} late), ${missed} missed — ${Math.round(prayed / logged * 100)}%.` : 'No prayers logged this month.'}${juz ? ` ${juz} Juz completed.` : ''}</div>

        <div class="mr-sec">Tasks</div>
        <div class="mr-line">${tasksDone ? `${tasksDone} completions across ${activeDays.size} day${activeDays.size === 1 ? '' : 's'}.` : 'No tasks completed this month.'}</div>`;
}

// ==========================================
// ZAKAT — Shafi'i hawl on the Hijri calendar
// Every amount gets its own Hijri year from the day it came in (or the date you
// say you've held it since). Wealth is checked against 595 g of silver at each
// day's price; a day below nisab restarts every year. Logic lives in lib/core.js.
// ==========================================
const ZAKAT_CATS = {
    gold:       { label: 'Gold',                         icon: '🟡', ph: 'Jewellery, coins', metal: true },
    silver:     { label: 'Silver',                       icon: '⚪', ph: 'Silver items', metal: true },
    stock_in:   { label: 'Indian stocks',                icon: '📈', ph: 'Zerodha, Groww' },
    stock_us:   { label: 'US stocks',                    icon: '🇺🇸', ph: 'Vested, INDmoney', usd: true },
    mf:         { label: 'Mutual funds / ETFs',          icon: '📊', ph: 'SIP, index fund' },
    crypto:     { label: 'Crypto',                       icon: '🪙', ph: 'Bitcoin, USDT' },
    realestate: { label: 'Property held for sale',       icon: '🏠', ph: 'Plot bought to resell', hint: 'Only property bought to resell counts. Your home and rented-out property are not zakatable; saved rent counts as money.' },
    trade:      { label: 'Business stock / trade goods', icon: '📦', ph: 'Shop inventory', hint: "Count trade goods at today's selling value. Profit keeps the year of the money you started with." },
    receivable: { label: 'Money owed to you (other)',    icon: '🤝', ph: 'Not already in People', hint: 'Loans in People are counted automatically — only add others here.' },
    other:      { label: 'Other',                        icon: '💼', ph: 'PF, chit fund, deposit' },
};
let zakatEngineCache = null, zakatEngineSig = '';
let priceFetchRunning = false;

function zakatData() {
    let z = budgetData.zakat;
    const today = toDateKey(Date.now());
    if (!z || typeof z !== 'object') z = budgetData.zakat = {};
    if (z.version !== 2) {
        // Migrate the earlier calculators.
        const old = z, inputs = deenData.zakatInputs || {};
        const nz = { version: 2, accounts: [], openings: [], adjust: [], assets: [], payments: Array.isArray(old.payments) ? old.payments : [], prices: {}, overrides: {}, premiumPct: 10, hijriAdj: Number(old.hijriAdj) || 0, monthStarts: old.monthStarts || {}, nisabGrams: 595 };
        const acct = (name, type) => { const a = { id: 'ac' + Math.random().toString(36).slice(2, 8), name, type }; nz.accounts.push(a); return a; };
        for (const a of old.assets || []) {
            if (a.cat === 'liability') continue;
            if (a.cat === 'cash' || a.cat === 'bank') {
                const ac = acct(a.name || (a.cat === 'cash' ? 'Cash in hand' : 'Bank'), a.cat);
                const amt = a.cur === 'USD' ? (Number(a.amount) || 0) * (Number((old.rates || {}).usd) || 0) : Number(a.amount) || 0;
                if (amt > 0) nz.openings.push({ id: 'op' + Math.random().toString(36).slice(2, 8), accountId: ac.id, amount: amt, heldSince: today });
            } else nz.assets.push({ ...a, heldSince: today });
        }
        if (!old.assets && (Number(inputs.cash) > 0 || Number(inputs.gold) > 0 || Number(inputs.invest) > 0)) {
            if (Number(inputs.cash) > 0) { const ac = acct('Cash', 'cash'); nz.openings.push({ id: 'op1', accountId: ac.id, amount: Number(inputs.cash), heldSince: today }); }
            if (Number(inputs.gold) > 0) nz.assets.push({ id: 'zg', cat: 'gold', name: 'Gold', mode: 'value', amount: Number(inputs.gold), cur: 'INR', heldSince: today });
            if (Number(inputs.invest) > 0) nz.assets.push({ id: 'zi', cat: 'other', name: 'Investments', mode: 'value', amount: Number(inputs.invest), cur: 'INR', heldSince: today });
        }
        if (old.rates && (old.rates.silver || old.rates.gold)) nz.overrides[today] = { ...(old.rates.silver ? { s: Number(old.rates.silver) } : {}), ...(old.rates.gold ? { g: Number(old.rates.gold) } : {}) };
        if (nz.accounts.length || nz.assets.length) nz.startKey = today;
        if (nz.accounts.length) nz.defaultAccount = nz.accounts[0].id;
        z = budgetData.zakat = nz;
    }
    for (const k of ['accounts', 'openings', 'adjust', 'assets', 'payments']) if (!Array.isArray(z[k])) z[k] = [];
    if (!z.prices) z.prices = {}; if (!z.overrides) z.overrides = {};
    if (z.premiumPct == null) z.premiumPct = 10;
    if (!z.nisabGrams) z.nisabGrams = 595;
    return z;
}

const zakatEngineByMode = {};
// mode: 'single' (one date, newer money paid early) or 'strict' (each amount on its own Hijri year);
// without a mode, the one you chose for reminders.
function zakatEngine(mode) {
    const z = zakatData();
    if (!z.startKey) return null;
    if (mode && mode !== (z.mode === 'strict' ? 'strict' : 'single')) {
        const other = mode;
        zakatEngine(); // brings the shared signature up to date
        const c = zakatEngineByMode[other];
        if (c && c.sig === zakatEngineSig) return c.e;
        const e = Core.hawlEngine({ ...Core.zakatInputsFromBudget(budgetData, toDateKey), mode: other }, toDateKey(Date.now()));
        zakatEngineByMode[other] = { sig: zakatEngineSig, e };
        return e;
    }
    const today = toDateKey(Date.now());
    const row = x => `${x.id}:${x.amount}:${x.date}:${x.accountId || ''}`;
    const sig = today + '|' + z.startKey + '|' + z.mode + '|' + JSON.stringify([z.openings, z.adjust, z.assets, z.payments, z.premiumPct, z.hijriAdj, z.monthStarts, z.nisabGrams, z.overrides, Object.keys(z.prices).length, budgetData.debts]) + (budgetData.income || []).map(row).join() + '|' + (budgetData.expenses || []).map(row).join();
    if (sig === zakatEngineSig && zakatEngineCache) return zakatEngineCache;
    zakatEngineSig = sig;
    zakatEngineCache = Core.hawlEngine(Core.zakatInputsFromBudget(budgetData, toDateKey), today);
    return zakatEngineCache;
}
// Older name used by the Overview tiles.
function zakatCalc() {
    const e = zakatEngine();
    if (!e) return { hasAssets: false };
    return { hasAssets: true, net: e.wealth, due: e.totalDue, paid: e.paid, aboveNisab: e.above, outstanding: e.outstanding, next: e.upcoming[0] };
}

// ---------- Daily silver & gold prices ----------
// Free daily feed (international spot in ₹), one small file per day with silver, gold and USD.
async function fetchPriceDay(key) {
    const urls = key === 'latest'
        ? ['https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/xag.min.json', 'https://latest.currency-api.pages.dev/v1/currencies/xag.min.json']
        : [`https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${key}/v1/currencies/xag.min.json`, `https://${key}.currency-api.pages.dev/v1/currencies/xag.min.json`];
    for (const u of urls) {
        try {
            const r = await fetch(u); if (!r.ok) continue;
            const j = await r.json(); const x = j && j.xag; if (!x || !x.inr) continue;
            const oz = 31.1034768;
            return { date: j.date, s: Math.round(x.inr / oz * 100) / 100, g: x.xau ? Math.round(x.inr / x.xau / oz * 100) / 100 : 0, u: x.usd ? Math.round(x.inr / x.usd * 100) / 100 : 0 };
        } catch (e) { /* try the mirror */ }
    }
    return null;
}
async function ensurePrices(force) {
    const z = zakatData();
    if (!z.startKey || priceFetchRunning) return;
    const last = Number(localStorage.getItem('hisab_price_fetch')) || 0;
    if (!force && Date.now() - last < 6 * 3600000) return;
    const today = toDateKey(Date.now());
    let from = z.startKey;
    for (const a of z.assets) if (a.heldSince && a.heldSince < from) from = a.heldSince;
    for (const o of z.openings) if (o.heldSince && o.heldSince < from) from = o.heldSince;
    const floor = Core.addDaysKey(today, -400); if (from < floor) from = floor;
    const need = [];
    for (let k = from; k < today; k = Core.addDaysKey(k, 1)) if (!z.prices[k]) need.push(k);
    priceFetchRunning = true;
    localStorage.setItem('hisab_price_fetch', String(Date.now()));
    const status = document.getElementById('zakat-price-status');
    let done = 0, got = 0;
    try {
        const latest = await fetchPriceDay('latest');
        if (latest && latest.date) { z.prices[latest.date] = { s: latest.s, g: latest.g, u: latest.u }; got++; }
        const queue = need.slice();
        const worker = async () => {
            while (queue.length) {
                const k = queue.shift();
                const p = await fetchPriceDay(k);
                if (p) { z.prices[k] = { s: p.s, g: p.g, u: p.u }; got++; }
                done++;
                if (status && done % 10 === 0) status.innerText = `Loading daily silver prices… ${done}/${need.length}`;
            }
        };
        await Promise.all(Array.from({ length: Math.min(6, need.length || 1) }, worker));
    } finally { priceFetchRunning = false; }
    if (status) status.innerText = '';
    if (got) { saveData(); renderBudget(); }
    else if (!Object.keys(z.prices).length) showToast("Couldn't load silver prices — check your connection or enter today's rate", '⚠️');
}

// ---------- Rendering ----------
function inrD(n) { return '₹' + (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 }); }
function hl(key, short) { return Core.hijriLabel(key, hijriAdj(), short); }
function gl(key) { return new Date(key + 'T12:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); }

function accountBalances() {
    const z = zakatData(); const start = z.startKey; const def = defaultAccountId();
    const bal = {}; for (const a of z.accounts) bal[a.id] = 0;
    if (!start) return bal;
    const addTo = (id, v) => { const k = bal[id] != null ? id : def; if (k) bal[k] = (bal[k] || 0) + v; };
    for (const o of z.openings) addTo(o.accountId, Number(o.amount) || 0);
    for (const c of z.adjust) if (c.key >= start) addTo(c.accountId, Number(c.amount) || 0);
    for (const i of budgetData.income || []) if (toDateKey(i.date) >= start) addTo(i.accountId, Number(i.amount) || 0);
    for (const e of budgetData.expenses || []) if (toDateKey(e.date) >= start) addTo(e.accountId, -(Number(e.amount) || 0));
    for (const p of z.payments) if (toDateKey(p.date) >= start) addTo(p.accountId, -(Number(p.amount) || 0));
    for (const d of budgetData.debts || []) {
        if (d.forName) continue; // someone else's money: never in your accounts
        const sign = d.type === 'lent' ? -1 : 1;
        if (toDateKey(d.date) >= start) addTo(d.accountId, sign * (Number(d.amount) || 0));
        const pays = Array.isArray(d.payments) && d.payments.length ? d.payments : (Number(d.repaid) > 0 ? [{ date: d.date, amount: Number(d.repaid) }] : []);
        for (const p of pays) if (toDateKey(p.date) >= start) addTo(p.accountId || d.accountId, -sign * (Number(p.amount) || 0));
    }
    return bal;
}

function forOthersNote() {
    const open = (budgetData.debts || []).filter(d => d.forName && d.amount - (d.repaid || 0) > 0);
    if (!open.length) return '';
    const b = open.filter(d => d.type === 'borrowed').reduce((a, d) => a + d.amount - (d.repaid || 0), 0);
    const l = open.filter(d => d.type === 'lent').reduce((a, d) => a + d.amount - (d.repaid || 0), 0);
    const bits = [];
    if (b) bits.push(`${inrD(b)} you borrowed for others`);
    if (l) bits.push(`${inrD(l)} of other people's money you lent out`);
    return `<div class="zk-note">Not counted as your wealth: ${bits.join(' and ')}. It never became yours, so it doesn't affect your nisab or zakat years.</div>`;
}
function renderZakat() {
    const z = zakatData();
    const host = document.getElementById('zakat-main'); if (!host) { renderDeenZakatSummary(); return; }
    if (!z.startKey) {
        host.innerHTML = `<div class="card zk-setup">
            <h3 style="margin:0 0 6px;">Start your zakat year</h3>
            <p class="muted" style="font-size:13.5px; margin:0 0 12px;">Add the money you have now — cash in hand and each bank account — and since when you've held it. From then on Hisab dates every income, expense and loan by the Hijri calendar, checks your wealth against 595 g of silver every day, and tells you the zakat due when each amount completes a Hijri year (Shafi'i).</p>
            <button onclick="openAccountModal()">Add cash or bank account</button>
        </div>`;
        renderDeenZakatSummary();
        return;
    }
    ensurePrices();
    const e = zakatEngine();
    const bal = accountBalances();
    const adj = hijriAdj();
    const today = toDateKey(Date.now());
    const nextUp = e.upcoming[0];
    const margin = e.nisab != null ? e.wealth - e.nisab : null;
    const hero = `<div class="card zk-hero">
        <div class="zk-today">Today · ${hl(today)}</div>
        ${e.outstanding > 0.5
            ? `<div class="zk-due due"><div><div class="l">Zakat due now</div><div class="big-figure">${inrD(e.outstanding)}</div></div><button onclick="openZakatPay()">Record payment</button></div>`
            : `<div class="zk-due"><div><div class="l">${e.outstanding < -0.5 ? `Paid ${inrD(-e.outstanding)} in advance` : 'Nothing due right now'}</div><div style="font-weight:650; margin-top:2px;">${nextUp ? `Next: ${nextUp.hijri} (${gl(nextUp.key)}) — about ${inrD(Math.round(nextUp.zakat))}${e.outstanding < -0.5 ? ` · ${inrD(Math.max(0, nextUp.zakat + e.outstanding))} left after your advance` : ''}` : 'No amount is on its way to a full year yet.'}</div></div>${e.above ? `<button class="btn-secondary" onclick="openZakatPay('advance')">Pay in advance</button>` : ''}</div>`}
        ${zakatBothWays(e)}
        ${e.outstanding > 0.5 && nextUp ? `<div class="zk-note">After that: ${nextUp.hijri} (${gl(nextUp.key)}) — about ${inrD(Math.round(nextUp.zakat))}.</div>` : ''}
        <div class="zk-grid">
            <div><div class="l">Your wealth</div><div class="v">${inrD(Math.round(e.wealth))}</div></div>
            <div><div class="l">Nisab (595 g silver)</div><div class="v">${e.nisab != null ? inrD(e.nisab) : '—'}</div></div>
            <div><div class="l">Status</div><div class="v ${e.above ? 'pos' : 'neg'}">${e.nisab == null ? 'no price' : e.above ? 'Above' : 'Below'}</div></div>
        </div>
        ${e.nisab != null ? `<div class="zk-note">Silver today ₹${(Math.round(e.silverToday * 100) / 100).toLocaleString('en-IN')}/g${z.overrides[today] && z.overrides[today].s ? ' (your rate)' : ` (international + ${z.premiumPct}%)`}. ${margin >= 0 ? `You're ${inrD(Math.round(margin))} above nisab.` : `You need ${inrD(Math.round(-margin))} more to reach nisab.`}</div>` : '<div class="zk-note warn">Silver prices are still loading. Without them every day is treated as above nisab.</div>'}
        ${e.minMargin && e.minMargin.margin >= 0 && e.series.length > 30 ? `<div class="zk-note">Lowest point since ${gl(e.fromKey)}: ${inrD(Math.round(e.minMargin.margin))} above nisab on ${hl(e.minMargin.key)}.</div>` : ''}
        ${e.breaks.length ? `<div class="zk-note warn">Dropped below nisab on ${e.breaks.slice(-3).map(b => hl(b.key)).join(', ')} — every zakat year restarted the next day you were back above it.</div>` : ''}
        <div class="zk-price-status muted" id="zakat-price-status"></div>
    </div>`;

    const chart = `<div class="card"><div class="card-head"><h3>Wealth vs nisab</h3><span class="muted" style="font-size:12px;">since ${hl(e.fromKey, true)}</span></div><div style="height:190px;"><canvas id="zakatWealthChart"></canvas></div></div>`;

    const dueRows = [...e.dues].reverse().slice(0, 12).map(d => `<div class="zk-pay"><div><b>${inrD(d.zakat)}</b> on ${inrD(d.base)} · ${escapeHTML(d.label)}${d.early ? ` <span class="muted">(${inrD(d.early)} paid early)</span>` : ''}<div class="muted" style="font-size:12px;">Year completed ${d.hijri} (${gl(d.key)})</div></div></div>`).join('');
    const paidRows = [...z.payments].sort((a, b) => b.date - a.date).slice(0, 12).map(p => `<div class="zk-pay"><div><b>${inrD(p.amount)}</b>${p.kind === 'advance' ? ' <span class="badge">advance</span>' : ''}${p.to ? ' · ' + escapeHTML(p.to) : ''}<div class="muted" style="font-size:12px;">${p.kind === 'advance' && p.forKey ? `for ${hl(p.forKey, true)} · ` : ''}${hijriText(p.date)} · ${new Date(p.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</div></div><button class="btn-icon" onclick="openZakatPay(null, '${p.id}')" aria-label="Edit payment">✏️</button></div>`).join('');
    const dueCard = `<div class="card"><div class="card-head"><h3>Zakat due and paid</h3><button class="btn-sm btn-soft" onclick="openZakatPay()"><svg class="icon icon-sm"><use href="#i-plus"/></svg>Payment</button></div>
        <div class="zk-sumline"><span>Due so far <b>${inrD(e.totalDue)}</b></span><span>Paid <b>${inrD(e.paid)}</b></span><span>Left <b>${inrD(Math.max(0, e.outstanding))}</b></span></div>
        ${forOthersNote()}
        ${e.onReceivable > 0.5 ? `<div class="zk-note">About ${inrD(e.onReceivable)} of this is on money people owe you. In the Shafi'i school you may wait until you receive it, then pay for every year it was owed.</div>` : ''}
        ${dueRows ? `<div class="zk-sub">When each amount completed its year</div>${dueRows}` : '<div class="muted" style="font-size:13px; margin-top:8px;">No amount has completed a Hijri year since you started tracking.</div>'}
        ${paidRows ? `<div class="zk-sub">Payments</div>${paidRows}` : ''}
    </div>`;

    const upCard = `<div class="card"><div class="card-head"><h3>Coming up</h3></div>${e.upcoming.length ? e.upcoming.slice(0, 6).map(u => `<div class="zk-pay"><div><b>${u.hijri}</b> <span class="muted">(${gl(u.key)})</span><div class="muted" style="font-size:12px;">${u.parts.slice(0, 3).map(p => `${escapeHTML(p.label)} ${inrD(p.amount)}`).join(' · ')}${u.parts.length > 3 ? ` +${u.parts.length - 3} more` : ''}</div></div><div class="zk-amt">≈ ${inrD(Math.round(u.zakat))}</div></div>`).join('') + '<div class="field-hint">Estimates use today\'s amounts. They\'re only due if your wealth stays above nisab every day until then.</div>' : '<div class="muted" style="font-size:13px;">Nothing yet.</div>'}</div>`;

    const acctCard = `<div class="card"><div class="card-head"><h3>Cash and bank</h3><button class="btn-sm" onclick="openAccountModal()"><svg class="icon icon-sm"><use href="#i-plus"/></svg>Account</button></div>
        ${z.accounts.map(a => `<div class="zk-acct"><div class="n"><b>${escapeHTML(a.name)}</b>${a.id === defaultAccountId() && z.accounts.length > 1 ? ' <span class="badge">default</span>' : ''}<div class="muted" style="font-size:12px;">${a.type === 'cash' ? 'Cash' : 'Bank'}</div></div><div class="a">${inrD(Math.round(bal[a.id] || 0))}</div><button class="btn-sm btn-soft" onclick="openCorrection('${a.id}')" style="margin:0;">Update</button><button class="btn-icon" onclick="openAccountModal('${a.id}')" aria-label="Edit account">✏️</button></div>`).join('')}
        <div class="field-hint">Balances follow the income, expenses and loans you log here. When your real balance is different, tap Update — Hisab records the difference.</div></div>`;

    const assetRows = z.assets.map(a => {
        const c = ZAKAT_CATS[a.cat] || ZAKAT_CATS.other;
        const P = Core.makePriceLookup(z.prices, z.overrides, z.premiumPct);
        const v = a.mode === 'grams' ? (a.cat === 'gold' ? (Number(a.grams) || 0) * ((Number(a.karat) || 24) / 24) * P.gold(today) : (Number(a.grams) || 0) * P.silver(today)) : (a.cur === 'USD' ? (Number(a.amount) || 0) * P.usd(today) : Number(a.amount) || 0);
        const detail = a.mode === 'grams' ? `${a.grams} g${a.cat === 'gold' ? ' · ' + (a.karat || 24) + 'K' : ''}` : a.cur === 'USD' ? `$${(Number(a.amount) || 0).toLocaleString()}` : '';
        return `<button class="zk-item" onclick="openAssetModal('${a.id}')"><span class="n">${c.icon} ${escapeHTML(a.name || c.label)}<span class="d">${detail ? detail + ' · ' : ''}held since ${hl(a.heldSince, true)}</span></span><span class="a">${v ? inrD(Math.round(v)) : 'needs price'}</span></button>`;
    }).join('');
    const assetCard = `<div class="card"><div class="card-head"><h3>Gold, silver and investments</h3><button class="btn-sm" onclick="openAssetModal()"><svg class="icon icon-sm"><use href="#i-plus"/></svg>Add</button></div>
        ${assetRows || '<div class="muted" style="font-size:13px;">Add gold and silver by weight (valued at each day\'s price), shares, mutual funds, crypto and trade goods — each with the Hijri date you got it.</div>'}</div>`;

    const lent = (budgetData.debts || []).filter(d => d.type === 'lent').reduce((s, d) => s + Math.max(0, d.amount - (d.repaid || 0)), 0);
    const borrowed = (budgetData.debts || []).filter(d => d.type === 'borrowed').reduce((s, d) => s + Math.max(0, d.amount - (d.repaid || 0)), 0);
    const loansCard = `<div class="card"><div class="card-head"><h3>Loans (Shafi'i)</h3></div>
        <div class="zk-pay"><div>Owed to you <div class="muted" style="font-size:12px;">Counts as your wealth; it keeps the year of the money you lent.</div></div><div class="zk-amt pos">${inrD(lent)}</div></div>
        <div class="zk-pay"><div>You owe <div class="muted" style="font-size:12px;">Not subtracted. Borrowed money still in your hands counts as your wealth.</div></div><div class="zk-amt neg">${inrD(borrowed)}</div></div></div>`;

    const method = `<div class="card"><div class="card-head"><h3>How zakat is worked out</h3></div>
        <div class="field-hint" style="margin-top:0;">Both ways are shown at the top and share the same payments. Pick the one Hisab uses for "Zakat due now", reminders and the Overview.</div>
        <label class="zk-mode"><input type="radio" name="zk-mode" ${e.mode === 'single' ? 'checked' : ''} onchange="setZakatSetting('mode', 'single')"><span><b>One zakat date for all your wealth</b> <span class="badge">recommended</span><small>When your oldest money completes its Hijri year, pay 2.5% of everything you hold that day. Newer money is paid early, which is valid in the Shafi'i school once you hold the nisab. Every income and expense changes the amount straight away.</small></span></label>
        <label class="zk-mode"><input type="radio" name="zk-mode" ${e.mode === 'strict' ? 'checked' : ''} onchange="setZakatSetting('mode', 'strict')"><span><b>Each amount on its own Hijri year</b><small>Strict Shafi'i: new income becomes due one Hijri year after you receive it, so you pay several smaller amounts on different dates.</small></span></label>
    </div>`;
    const settings = `<div class="card"><div class="card-head"><h3>Calendar and silver price</h3></div>
        <div class="zk-set-grid">
            <div><label class="field-label" for="zs-adj">Hijri date</label><select id="zs-adj" onchange="setZakatSetting('hijriAdj', Number(this.value))">${[-2, -1, 0, 1, 2].map(v => `<option value="${v}" ${adj === v ? 'selected' : ''}>${v === 0 ? 'Umm al-Qura (standard)' : (v > 0 ? '+' : '') + v + ' day' + (Math.abs(v) > 1 ? 's' : '')}</option>`).join('')}</select><div class="field-hint">Today: ${hl(today)}</div></div>
            <div><label class="field-label" for="zs-prem">Indian premium %</label><input type="number" id="zs-prem" inputmode="decimal" value="${z.premiumPct}" onchange="setZakatSetting('premiumPct', Math.max(0, parseFloat(this.value) || 0))"></div>
            <div><label class="field-label" for="zs-today">Today's silver ₹/g</label><input type="number" id="zs-today" inputmode="decimal" placeholder="${e.silverToday ? Math.round(e.silverToday * 100) / 100 : ''}" value="${(z.overrides[today] || {}).s || ''}" onchange="setTodaySilver(this.value)"></div>
        </div>
        <div class="field-hint">Silver is fetched every day (international price in ₹) and the premium is added to match Indian rates. Type today's local rate to use it instead. If your masjid's Hijri date is a day different from Umm al-Qura, adjust it here — every zakat date moves with it.</div>
        <div style="display:flex; gap:8px; margin-top:10px; flex-wrap:wrap;"><button class="btn-sm btn-secondary" onclick="ensurePrices(true)" style="margin:0;">Refresh prices</button><button class="btn-sm btn-ghost" onclick="resetZakatStart()" style="margin:0;">Change start date</button></div>
        <div class="field-hint">Tracking since ${hl(z.startKey)} (${gl(z.startKey)}). Nisab: 595 g silver.</div></div>`;

    host.innerHTML = hero + chart + dueCard + upCard + zakatCheckCard() + acctCard + assetCard + loansCard + method + settings;
    drawZakatChart(e);
    renderDeenZakatSummary();
}

let zakatWealthChart = null;
function drawZakatChart(e) {
    const cv = document.getElementById('zakatWealthChart'); if (!cv || typeof Chart === 'undefined') return;
    const s = e.series.slice(-400);
    const step = Math.max(1, Math.ceil(s.length / 120));
    const pts = s.filter((_, i) => i % step === 0 || i === s.length - 1);
    if (zakatWealthChart) zakatWealthChart.destroy();
    zakatWealthChart = new Chart(cv.getContext('2d'), {
        type: 'line',
        data: { labels: pts.map(p => hl(p.key, true)), datasets: [
            { label: 'Wealth', data: pts.map(p => p.wealth), borderColor: cssVar('--brand'), backgroundColor: 'transparent', borderWidth: 2, pointRadius: 0, tension: .2 },
            { label: 'Nisab', data: pts.map(p => p.nisab), borderColor: cssVar('--amber'), borderDash: [5, 4], backgroundColor: 'transparent', borderWidth: 1.5, pointRadius: 0 },
        ] },
        options: { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { labels: { color: cssVar('--muted'), boxWidth: 12, font: { size: 11 } } }, tooltip: { callbacks: { label: c => `${c.dataset.label}: ₹${Math.round(c.parsed.y).toLocaleString('en-IN')}` } } },
            scales: { x: { ticks: { color: cssVar('--muted'), maxTicksLimit: 5, font: { size: 10 } }, grid: { display: false } }, y: { ticks: { color: cssVar('--muted'), font: { size: 10 }, callback: v => '₹' + (v >= 100000 ? (v / 100000).toFixed(1) + 'L' : Math.round(v / 1000) + 'k') }, grid: { color: cssVar('--border') } } } }
    });
}

function renderDeenZakatSummary() {
    const el = document.getElementById('deen-zakat-summary'); if (!el) return;
    const e = zakatEngine();
    if (!e) { el.innerHTML = `<div class="muted" style="font-size:13px;">Track your zakat year on the Hijri calendar: add your cash and bank balances, and Hisab checks them against 595 g of silver every day.</div>`; return; }
    const n = e.upcoming[0];
    el.innerHTML = `<div class="grid-3"><div class="stat-box"><div class="l">Due now</div><div class="v" style="font-size:16px; color:var(--brand)">${inrD(Math.max(0, Math.round(e.outstanding)))}</div></div><div class="stat-box"><div class="l">Wealth</div><div class="v" style="font-size:16px;">${inrD(Math.round(e.wealth))}</div></div><div class="stat-box"><div class="l">Nisab</div><div class="v" style="font-size:16px; color:${e.above ? 'var(--green)' : 'var(--rose)'}">${e.nisab != null ? (e.above ? 'Above' : 'Below') : '—'}</div></div></div>${n ? `<div class="muted" style="font-size:12.5px; margin-top:8px;">Next zakat: ${n.hijri} — about ${inrD(n.zakat)}</div>` : ''}`;
}

// ---------- Settings ----------
function setZakatSetting(k, v) { zakatData()[k] = v; saveData(); renderBudget(); }
function setTodaySilver(v) {
    const z = zakatData(); const t = toDateKey(Date.now()); const n = parseFloat(v);
    if (n > 0) z.overrides[t] = { ...(z.overrides[t] || {}), s: n }; else if (z.overrides[t]) delete z.overrides[t].s;
    saveData(); renderBudget();
}
function resetZakatStart() {
    const z = zakatData();
    const v = prompt(`Tracking starts on ${z.startKey}. Enter a new start date (YYYY-MM-DD). Income, expenses and loans from that day on will count.`, z.startKey);
    if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return;
    z.startKey = v; localStorage.removeItem('hisab_price_fetch'); saveData(); renderBudget();
}

// ---------- Accounts and opening balances ----------
function openAccountModal(id) {
    const z = zakatData();
    const a = id ? z.accounts.find(x => x.id === id) : null;
    const opens = a ? z.openings.filter(o => o.accountId === a.id) : [];
    document.getElementById('acct-id').value = a ? a.id : '';
    document.getElementById('acct-name').value = a ? a.name : '';
    document.getElementById('acct-type').value = a ? a.type : 'bank';
    document.getElementById('acct-modal-title').innerText = a ? 'Edit account' : 'Add cash or bank account';
    document.getElementById('acct-default').checked = a ? a.id === defaultAccountId() : !z.accounts.length;
    document.getElementById('acct-open-wrap').style.display = a ? 'none' : '';
    document.getElementById('acct-amount').value = '';
    document.getElementById('acct-held').innerHTML = hijriPickerHTML('ach', toDateKey(Date.now()), 'Held since (when this money came to you)');
    document.getElementById('acct-opens').innerHTML = a && opens.length ? `<div class="zk-sub">Starting amounts</div>` + opens.map(o => `<div class="zk-pay"><div>${inrD(o.amount)}<div class="muted" style="font-size:12px;">held since ${hl(o.heldSince)}</div></div><button class="btn-icon" onclick="deleteOpening('${o.id}')" aria-label="Delete">🗑️</button></div>`).join('') + `<button class="btn-sm btn-soft" onclick="addOpeningPart('${a.id}')" style="margin-top:6px;">+ Add an amount held since a different date</button>` : '';
    document.getElementById('acct-delete').style.display = a ? '' : 'none';
    openModal('acct-modal');
}
function saveAccount() {
    const z = zakatData();
    const id = document.getElementById('acct-id').value;
    const name = document.getElementById('acct-name').value.trim();
    const type = document.getElementById('acct-type').value;
    if (!name) return alert('Give the account a name, e.g. "SBI savings" or "Cash in hand".');
    let a = id && z.accounts.find(x => x.id === id);
    if (a) { a.name = name; a.type = type; }
    else {
        const amount = parseFloat(document.getElementById('acct-amount').value) || 0;
        const held = hpValue('ach');
        a = { id: 'ac' + Date.now().toString(36), name, type };
        z.accounts.push(a);
        if (!z.startKey) z.startKey = toDateKey(Date.now());
        if (amount > 0) z.openings.push({ id: 'op' + Date.now().toString(36), accountId: a.id, amount, heldSince: held, hijri: Core.hijriKey(held, hijriAdj()) });
    }
    if (document.getElementById('acct-default').checked || z.accounts.length === 1) z.defaultAccount = a.id;
    closeModal('acct-modal'); saveData(); renderBudget();
    if (pendingAcctSelect && !id) { fillAccountSelect(pendingAcctSelect.selectId, pendingAcctSelect.wrapId, a.id); showToast(`${a.name} added`, '🏦'); }
    pendingAcctSelect = null;
}
function addOpeningPart(accountId) {
    closeModal('acct-modal');
    document.getElementById('corr-acct').value = accountId;
    document.getElementById('corr-mode').value = 'part';
    document.getElementById('corr-title').innerText = 'Add an amount you already had';
    document.getElementById('corr-sub').innerText = 'For money in this account that came to you on a different date — it gets its own Hijri year.';
    document.getElementById('corr-label').innerText = 'Amount (₹)';
    document.getElementById('corr-amount').value = '';
    document.getElementById('corr-held').innerHTML = hijriPickerHTML('corh', toDateKey(Date.now()), 'Held since');
    document.getElementById('corr-held').style.display = '';
    openModal('corr-modal');
}
function deleteOpening(id) {
    if (!confirm('Delete this starting amount?')) return;
    const z = zakatData(); z.openings = z.openings.filter(o => o.id !== id);
    closeModal('acct-modal'); saveData(); renderBudget();
}
function deleteAccount() {
    const z = zakatData(); const id = document.getElementById('acct-id').value;
    if (!confirm('Delete this account and its starting balance? Income and expenses logged to it move to your default account.')) return;
    z.accounts = z.accounts.filter(a => a.id !== id);
    z.openings = z.openings.filter(o => o.accountId !== id);
    z.adjust = z.adjust.filter(c => c.accountId !== id);
    if (z.defaultAccount === id) z.defaultAccount = (z.accounts[0] || {}).id;
    if (!z.accounts.length && !z.assets.length) delete z.startKey;
    closeModal('acct-modal'); saveData(); renderBudget();
}
// "Update balance": record the difference between the real balance and Hisab's.
function openCorrection(accountId) {
    const a = zakatData().accounts.find(x => x.id === accountId); if (!a) return;
    document.getElementById('corr-acct').value = accountId;
    document.getElementById('corr-mode').value = 'fix';
    document.getElementById('corr-title').innerText = `Update ${a.name}`;
    document.getElementById('corr-sub').innerText = `Hisab shows ${inrD(Math.round(accountBalances()[accountId] || 0))}. Enter what's actually there now.`;
    document.getElementById('corr-label').innerText = 'Actual balance (₹)';
    document.getElementById('corr-amount').value = '';
    document.getElementById('corr-held').innerHTML = hijriPickerHTML('corh', toDateKey(Date.now()), 'If it is more: held since');
    document.getElementById('corr-held').style.display = 'none';
    openModal('corr-modal');
}
function corrTyped() {
    if (document.getElementById('corr-mode').value !== 'fix') return;
    const id = document.getElementById('corr-acct').value;
    const v = parseFloat(document.getElementById('corr-amount').value);
    document.getElementById('corr-held').style.display = v > (accountBalances()[id] || 0) ? '' : 'none';
}
function saveCorrection() {
    const z = zakatData();
    const id = document.getElementById('corr-acct').value;
    const v = parseFloat(document.getElementById('corr-amount').value);
    if (isNaN(v) || v < 0) return alert('Enter an amount.');
    const today = toDateKey(Date.now());
    if (document.getElementById('corr-mode').value === 'part') {
        if (!(v > 0)) return alert('Enter an amount greater than 0.');
        const held = hpValue('corh');
        z.openings.push({ id: 'op' + Date.now().toString(36), accountId: id, amount: v, heldSince: held, hijri: Core.hijriKey(held, hijriAdj()) });
    } else {
        const diff = Math.round((v - (accountBalances()[id] || 0)) * 100) / 100;
        if (Math.abs(diff) < 0.5) { closeModal('corr-modal'); return showToast('Already matches', '✅'); }
        const held = diff > 0 ? hpValue('corh') : today;
        z.adjust.push({ id: 'aj' + Date.now().toString(36), accountId: id, key: today, amount: diff, heldSince: held, hijri: Core.hijriKey(today, hijriAdj()) });
        showToast(`${diff > 0 ? 'Added' : 'Removed'} ${inrD(Math.abs(diff))} to match`, '🏦');
    }
    closeModal('corr-modal'); saveData(); renderBudget();
}

// ---------- Assets ----------
function openAssetModal(id) {
    const z = zakatData();
    const a = id ? z.assets.find(x => x.id === id) : null;
    const sel = document.getElementById('asset-cat');
    sel.innerHTML = Object.entries(ZAKAT_CATS).map(([k, c]) => `<option value="${k}">${c.icon} ${c.label}</option>`).join('');
    sel.value = a ? a.cat : 'gold';
    document.getElementById('asset-id').value = a ? a.id : '';
    document.getElementById('asset-name').value = a ? (a.name || '') : '';
    document.getElementById('asset-modal-title').innerText = a ? 'Edit' : 'Add gold, silver or investment';
    document.getElementById('asset-delete-btn').style.display = a ? '' : 'none';
    document.getElementById('asset-held').innerHTML = hijriPickerHTML('ash', a ? a.heldSince : toDateKey(Date.now()), 'Held since (Hijri date you got it)');
    assetCatChanged(a);
    openModal('asset-modal');
}
function assetCatChanged(a) {
    if (!a || a.target) a = null;
    const cat = document.getElementById('asset-cat').value;
    const c = ZAKAT_CATS[cat] || ZAKAT_CATS.other;
    document.getElementById('asset-name').placeholder = c.ph || 'Name';
    document.getElementById('asset-hint').innerText = c.hint || '';
    const f = document.getElementById('asset-fields');
    if (c.metal) {
        const mode = a ? (a.mode || 'value') : 'grams';
        f.innerHTML = `<div class="seg-toggle" id="asset-mode-seg"><button type="button" data-v="grams" class="${mode === 'grams' ? 'active' : ''}" onclick="setAssetMode('grams')">By weight</button><button type="button" data-v="value" class="${mode === 'value' ? 'active' : ''}" onclick="setAssetMode('value')">By value (₹)</button></div>
            <input type="hidden" id="asset-mode" value="${mode}">
            <div id="asset-grams-row" class="field-row" style="${mode === 'grams' ? '' : 'display:none;'}">
                <div><label class="field-label" for="asset-grams">Weight (g)</label><input type="number" id="asset-grams" inputmode="decimal" value="${a && a.grams ? a.grams : ''}"></div>
                ${cat === 'gold' ? `<div><label class="field-label" for="asset-karat">Purity</label><select id="asset-karat">${[24, 22, 21, 18, 14].map(k => `<option value="${k}" ${Number(a && a.karat || 22) === k ? 'selected' : ''}>${k}K</option>`).join('')}</select></div>` : ''}
            </div>
            <div id="asset-value-row" style="${mode === 'value' ? '' : 'display:none;'}"><label class="field-label" for="asset-amount">Value (₹)</label><input type="number" id="asset-amount" inputmode="decimal" value="${a && a.mode !== 'grams' ? (a.amount || '') : ''}"></div>
            <div class="field-hint">By weight, it's valued at each day's ${cat} price.</div>`;
    } else {
        const cur = a ? (a.cur || 'INR') : (c.usd ? 'USD' : 'INR');
        f.innerHTML = `<div class="field-row">
            <div style="flex:2;"><label class="field-label" for="asset-amount">Current value</label><input type="number" id="asset-amount" inputmode="decimal" value="${a ? (a.amount || '') : ''}"></div>
            <div><label class="field-label" for="asset-cur">Currency</label><select id="asset-cur"><option value="INR" ${cur === 'INR' ? 'selected' : ''}>₹ INR</option><option value="USD" ${cur === 'USD' ? 'selected' : ''}>$ USD</option></select></div>
        </div><div class="field-hint">Update the value whenever it changes; zakat uses the value on the day it falls due.</div>`;
    }
}
function setAssetMode(m) {
    document.getElementById('asset-mode').value = m;
    document.querySelectorAll('#asset-mode-seg button').forEach(b => b.classList.toggle('active', b.dataset.v === m));
    document.getElementById('asset-grams-row').style.display = m === 'grams' ? '' : 'none';
    document.getElementById('asset-value-row').style.display = m === 'value' ? '' : 'none';
}
function saveAsset() {
    const z = zakatData();
    const id = document.getElementById('asset-id').value;
    const cat = document.getElementById('asset-cat').value;
    const c = ZAKAT_CATS[cat] || ZAKAT_CATS.other;
    const name = document.getElementById('asset-name').value.trim() || c.label;
    const held = hpValue('ash');
    const rec = { id: id || 'z' + Date.now().toString(36), cat, name, heldSince: held, hijri: Core.hijriKey(held, hijriAdj()), updatedAt: Date.now() };
    if (c.metal && document.getElementById('asset-mode').value === 'grams') {
        rec.mode = 'grams'; rec.grams = parseFloat(document.getElementById('asset-grams').value) || 0;
        if (cat === 'gold') rec.karat = parseInt(document.getElementById('asset-karat').value, 10) || 22;
        if (!(rec.grams > 0)) return alert('Enter the weight in grams.');
    } else {
        rec.mode = 'value'; rec.amount = parseFloat(document.getElementById('asset-amount').value) || 0;
        rec.cur = c.metal ? 'INR' : (document.getElementById('asset-cur')?.value || 'INR');
        if (!(rec.amount > 0)) return alert('Enter an amount greater than 0.');
    }
    const i = z.assets.findIndex(x => x.id === rec.id);
    if (i >= 0) z.assets[i] = rec; else z.assets.push(rec);
    if (!z.startKey) z.startKey = toDateKey(Date.now());
    closeModal('asset-modal'); saveData(); renderBudget();
}
function deleteAsset() {
    const z = zakatData(); const id = document.getElementById('asset-id').value;
    if (!confirm('Delete this item? If you sold it, log the money you received as income instead.')) return;
    z.assets = z.assets.filter(x => x.id !== id);
    closeModal('asset-modal'); saveData(); renderBudget();
}

// ---------- Payments ----------
function openZakatPay(mode, editId) {
    const ed = editId ? zakatData().payments.find(p => String(p.id) === String(editId)) : null;
    document.getElementById('zpay-edit-id').value = ed ? ed.id : '';
    document.getElementById('zpay-title').innerText = ed ? 'Edit zakat payment' : 'Record zakat paid';
    document.getElementById('zpay-delete-btn').style.display = ed ? '' : 'none';
    const e = zakatEngine();
    const due = e ? Math.max(0, e.outstanding) : 0;
    const next = e && e.upcoming[0];
    const forSel = document.getElementById('zpay-for');
    forSel.innerHTML = (due > 0.5 ? `<option value="due">Zakat already due (${inrD(Math.round(due))})</option>` : '')
        + (next ? `<option value="advance">In advance — for ${next.hijri} (about ${inrD(Math.max(0, next.zakat + Math.min(0, e.outstanding)))})</option>` : '')
        + `<option value="other">Other / not sure</option>`;
    forSel.value = mode === 'advance' && next ? 'advance' : (due > 0.5 ? 'due' : (next ? 'advance' : 'other'));
    zpayForChanged();
    document.getElementById('zpay-amount').value = forSel.value === 'due' ? Math.round(due) : (forSel.value === 'advance' && next ? Math.round(Math.max(0, next.zakat + Math.min(0, e.outstanding))) : '');
    document.getElementById('zpay-to').value = '';
    document.getElementById('zpay-date').value = toDateKey(Date.now());
    hijriHint('zpay-date', 'zpay-hijri');
    fillAccountSelect('zpay-account', 'zpay-acct-wrap', ed && ed.accountId);
    if (ed) {
        if (![...forSel.options].some(o => o.value === (ed.kind || 'other'))) forSel.insertAdjacentHTML('beforeend', `<option value="${escapeHTML(ed.kind || 'other')}">${ed.kind === 'advance' ? 'In advance' : ed.kind === 'due' ? 'Zakat that was due' : 'Other / not sure'}</option>`);
        forSel.value = ed.kind || 'other'; zpayForChanged();
        document.getElementById('zpay-amount').value = ed.amount;
        document.getElementById('zpay-to').value = ed.to || '';
        document.getElementById('zpay-date').value = toDateKey(ed.date);
        hijriHint('zpay-date', 'zpay-hijri');
    }
    openModal('zakat-pay-modal');
}
function saveZakatPay() {
    const amt = parseFloat(document.getElementById('zpay-amount').value);
    if (!(amt > 0)) return alert('Enter an amount greater than 0.');
    const dv = document.getElementById('zpay-date').value;
    const date = dv ? keyToMs(dv) : Date.now();
    const to = document.getElementById('zpay-to').value.trim();
    const kind = document.getElementById('zpay-for').value;
    const e = zakatEngine(); const next = e && e.upcoming[0];
    const editId = document.getElementById('zpay-edit-id').value;
    const ed = editId ? zakatData().payments.find(x => String(x.id) === String(editId)) : null;
    if (ed) {
        Object.assign(ed, { amount: amt, date, to, kind, accountId: chosenAccount('zpay-account'), hijri: hijriOfMs(date) });
        if (kind !== 'advance') delete ed.forKey; else if (!ed.forKey && next) ed.forKey = next.key;
        const lg = activityHistory.find(h => String(h.id) === String(ed.id));
        if (lg) { lg.amount = amt; lg.timestamp = date; lg.title = 'Zakat paid' + (to ? ` (${to})` : ''); lg.updatedAt = freshStamp(); }
        document.getElementById('zpay-edit-id').value = '';
        closeModal('zakat-pay-modal'); saveData(); renderBudget();
        showToast('Zakat payment updated', '✏️');
        return;
    }
    const p = { id: 'zp' + Date.now().toString(36), amount: amt, date, to, kind, accountId: chosenAccount('zpay-account'), hijri: hijriOfMs(date) };
    if (kind === 'advance' && next) p.forKey = next.key;
    zakatData().payments.push(p);
    const log = { id: p.id, taskId: 'zakat', category: 'budget', timestamp: date, title: 'Zakat paid' + (to ? ` (${to})` : ''), actionType: 'zakat_paid', amount: amt };
    activityHistory.push(log); syncToGoogleSheets(log);
    closeModal('zakat-pay-modal'); saveData(); renderBudget();
    showToast(`Zakat ${inrD(amt)} recorded${kind === 'advance' ? ' in advance' : ''}`, '🕌');
}
function deleteZakatPay(id) {
    if (!confirm('Delete this payment?')) return;
    const z = zakatData(); z.payments = z.payments.filter(p => String(p.id) !== String(id));
    closeModal('zakat-pay-modal');
    markDeleted(id);
    activityHistory = activityHistory.filter(h => h.id !== id);
    saveData(); renderBudget();
}

function zpayForChanged() {
    const v = document.getElementById('zpay-for').value;
    document.getElementById('zpay-adv-hint').style.display = v === 'advance' ? '' : 'none';
}

let budgetViewInit = false;
function renderBudget() {
    if (!budgetViewInit) { budgetViewInit = true; setBudgetView(localStorage.getItem('hisab_budget_view') || 'overview'); }
    const now = new Date(); const currentMonth = now.getMonth(); const currentYear = now.getFullYear();
    const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    
    const monthTitleEl = document.getElementById('budget-month-title');
    if (monthTitleEl) monthTitleEl.innerText = monthNames[currentMonth] + " " + currentYear;
    const limitDisplayEl = document.getElementById('budget-limit-display');
    if (limitDisplayEl) limitDisplayEl.innerText = budgetData.limit.toLocaleString();
    
    let monthlyTotal = 0;
    budgetData.expenses.forEach(exp => { const d = new Date(exp.date); if (d.getMonth() === currentMonth && d.getFullYear() === currentYear) monthlyTotal += Number(exp.amount) || 0; });
    renderTransactions();
    renderBudgetRecent();
    const limWrap = document.getElementById('budget-limit-form'), limLine = document.getElementById('budget-limit-line');
    if (limWrap && limLine) {
        const has = Number(budgetData.limit) > 0;
        limLine.style.display = has ? '' : 'none';
        if (!limWrap.dataset.open) limWrap.style.display = has ? 'none' : '';
    }

    // Category Chart & Breakdown
    const catCanvas = document.getElementById('expenseCategoryChart');
    if (catCanvas) {
        const catConfig = {
            food: { label: '🍔 Food', color: '#ef5350' },
            transport: { label: '🚗 Transport', color: '#42a5f5' },
            shopping: { label: '🛍️ Shopping', color: '#ab47bc' },
            bills: { label: '💡 Bills', color: '#ffa726' },
            health: { label: '💊 Health', color: '#66bb6a' },
            education: { label: '📚 Education', color: '#26c6da' },
            entertainment: { label: '🎮 Entertainment', color: '#8d6e63' },
            other: { label: '📦 Other', color: '#78909c' }
        };
        const catTotals = {};
        budgetData.expenses.filter(e => { const d = new Date(e.date); return d.getMonth() === currentMonth && d.getFullYear() === currentYear; }).forEach(e => {
            const cat = e.category || 'other';
            catTotals[cat] = (catTotals[cat] || 0) + e.amount;
        });
        const labels = [], data = [], colors = [];
        Object.entries(catTotals).forEach(([cat, amt]) => {
            labels.push(catConfig[cat]?.label || cat);
            data.push(amt);
            colors.push(catConfig[cat]?.color || '#888');
        });
        const ctx2 = catCanvas.getContext('2d');
        if (expenseCategoryChart) expenseCategoryChart.destroy();
        if (typeof Chart !== 'undefined' && data.length > 0) {
            expenseCategoryChart = new Chart(ctx2, { type: 'doughnut', data: { labels, datasets: [{ data, backgroundColor: colors, borderWidth: 0 }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { color: cssVar('--muted'), font: { size: 10 } }, position: 'right' } } } });
        }
        renderCategoryBreakdown(catConfig);
    }
    renderBills();

    const spentEl = document.getElementById('budget-spent');
    if (spentEl) spentEl.innerText = monthlyTotal.toLocaleString();
    const fillEl = document.getElementById('budget-progress-fill');
    const remainingText = document.getElementById('budget-remaining-text');
    
    if (fillEl && remainingText) {
        if (budgetData.limit > 0) {
            let percentage = (monthlyTotal / budgetData.limit) * 100;
            let fillWidth = Math.min(percentage, 100);
            fillEl.style.width = fillWidth + '%';
            if (percentage >= 100) {
                fillEl.style.background = 'var(--danger)';
                remainingText.innerText = `Over budget by ₹${(monthlyTotal - budgetData.limit).toLocaleString()}`;
                remainingText.style.color = 'var(--danger)';
            } else if (percentage >= 80) {
                fillEl.style.background = 'var(--warning)';
                remainingText.innerText = `₹${(budgetData.limit - monthlyTotal).toLocaleString()} Remaining`;
                remainingText.style.color = 'var(--warning)';
            } else {
                fillEl.style.background = 'var(--budget)';
                remainingText.innerText = `₹${(budgetData.limit - monthlyTotal).toLocaleString()} Remaining`;
                remainingText.style.color = '#888';
            }
        } else {
            fillEl.style.width = '0%'; remainingText.innerText = 'Limit not set';
        }
    }

    renderPeople();
    renderMonthMoneyLine();
    renderBudgetSnapshot();
    renderBudgetUpcoming();
    renderZakat();
}

// ==========================================
// BACKLOG (WATCH/READ LATER) & SCRAPER LOGIC
// ==========================================
async function autoFetchThumbnail() {
    const link = document.getElementById('backlog-link').value.trim();
    const title = document.getElementById('backlog-title').value.trim();
    const type = document.getElementById('backlog-type').value;
    const imgInput = document.getElementById('backlog-image-url');

    if (!link && !title) return alert("Please enter a title or link first!");
    imgInput.placeholder = "⏳ Fetching high-res cover image...";

    if (link && (link.includes('youtube.com') || link.includes('youtu.be'))) {
        const vidIdMatch = link.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([\w-]{11})/);
        if (vidIdMatch && vidIdMatch[1]) {
            const vidId = vidIdMatch[1];
            const maxResUrl = `https://img.youtube.com/vi/${vidId}/maxresdefault.jpg`;
            const testImg = new Image();
            testImg.src = maxResUrl;
            testImg.onload = function() {
                if (this.width > 120) { imgInput.value = maxResUrl; } 
                else { imgInput.value = `https://img.youtube.com/vi/${vidId}/hqdefault.jpg`; }
            };
            testImg.onerror = function() { imgInput.value = `https://img.youtube.com/vi/${vidId}/hqdefault.jpg`; };
            return;
        }
    }

    if (link) {
        try {
            const res = await fetch(`https://api.microlink.io?url=${encodeURIComponent(link)}`);
            const data = await res.json();
            if (data.status === 'success' && data.data && data.data.image && data.data.image.url) {
                imgInput.value = data.data.image.url;
                return;
            }
        } catch(e) { console.error("Link metadata fetch error", e); }
    }

    if (type === 'book' || title) {
        try {
            const query = encodeURIComponent(title || link);
            const res = await fetch(`https://www.googleapis.com/books/v1/volumes?q=${query}&maxResults=1`);
            const data = await res.json();
            if (data.items && data.items[0].volumeInfo && data.items[0].volumeInfo.imageLinks) {
                let imageLinks = data.items[0].volumeInfo.imageLinks;
                let thumb = imageLinks.extraLarge || imageLinks.large || imageLinks.medium || imageLinks.thumbnail || imageLinks.smallThumbnail;
                if (thumb) {
                    thumb = thumb.replace('http://', 'https://').replace('&zoom=1', '&zoom=2').replace('&edge=curl', '');
                    imgInput.value = thumb;
                    return;
                }
            }
        } catch(e) { console.error("Book fetch error", e); }
    }

    if (link) {
        try {
            let domain = new URL(link).hostname;
            imgInput.value = `https://logo.clearbit.com/${domain}`;
        } catch(e) {
            alert("Could not fetch a high-res thumbnail automatically. Please paste an image link directly!");
        }
    } else {
        alert("Could not find a cover photo automatically. Please paste an image URL directly.");
    }
    imgInput.placeholder = "Cover Image URL (Auto-filled or paste here)";
}

function addBacklogItem() {
    const id = document.getElementById('backlog-id').value;
    const title = document.getElementById('backlog-title').value.trim();
    const link = document.getElementById('backlog-link').value.trim();
    const imageUrl = document.getElementById('backlog-image-url').value.trim();
    const type = document.getElementById('backlog-type').value;
    const notes = document.getElementById('backlog-notes').value.trim();

    if (!title) return alert("Please provide a title or name for the item.");

    if (id) {
        const item = backlogData.find(b => b.id === id);
        if (item) {
            item.title = title;
            item.link = link;
            item.imageUrl = imageUrl;
            item.type = type;
            item.notes = notes;
        }
    } else {
        backlogData.push({
            id: Date.now().toString(),
            title, link, imageUrl, type, notes,
            addedAt: Date.now(),
            completed: false
        });
        
        let newLog = { id: Date.now().toString(), taskId: 'backlog-'+Date.now(), category: 'backlog', taskType: type, timestamp: Date.now(), title: title, actionType: 'add_backlog', amount: 1 };
        activityHistory.push(newLog); syncToGoogleSheets(newLog);
    }

    cancelEditBacklogItem();
    closeModal('backlog-modal');
    saveData(); renderBacklog();
}

function editBacklogItem(id) {
    const item = backlogData.find(b => b.id === id);
    if (!item) return;
    document.getElementById('backlog-form-title').innerText = '✏️ Edit Backlog Item';
    document.getElementById('backlog-id').value = item.id;
    document.getElementById('backlog-title').value = item.title || '';
    document.getElementById('backlog-link').value = item.link || '';
    document.getElementById('backlog-image-url').value = item.imageUrl || '';
    document.getElementById('backlog-type').value = item.type || 'video';
    document.getElementById('backlog-notes').value = item.notes || '';

    document.getElementById('btn-save-backlog').innerText = 'Save Changes';
    document.getElementById('btn-cancel-edit-backlog').style.display = 'block';
    openModal('backlog-modal');
}

function cancelEditBacklogItem() {
    document.getElementById('backlog-form-title').innerText = '📌 Add to Library';
    document.getElementById('backlog-id').value = '';
    document.getElementById('backlog-title').value = '';
    document.getElementById('backlog-link').value = '';
    document.getElementById('backlog-image-url').value = '';
    document.getElementById('backlog-type').value = 'video';
    document.getElementById('backlog-notes').value = '';
    document.getElementById('btn-save-backlog').innerHTML = 'Save to Library';
    document.getElementById('btn-cancel-edit-backlog').style.display = 'none';
}

function toggleBacklogStatus(id) {
    const item = backlogData.find(b => b.id === id);
    if (item) {
        item.completed = !item.completed;
        
        let newLog = { id: Date.now().toString(), taskId: item.id, category: 'backlog', timestamp: Date.now(), title: `${item.completed ? 'Completed' : 'Reopened'} Library Item: ` + item.title, actionType: item.completed ? 'complete' : 'reopen', amount: 1 };
        activityHistory.push(newLog); syncToGoogleSheets(newLog);
        
        saveData(); renderBacklog();
        if (document.getElementById('tab-dashboard')?.classList.contains('active')) updateDashboard();
        if (item.completed) sealBurst('gain');
    }
}

function deleteBacklogItem(id) {
    showConfirmSheet("Remove this item from your library?", { title: 'Remove item', icon: '🗑️', okText: 'Remove', danger: true }).then(ok => {
        if (!ok) return;
        markDeleted(id);
        backlogData = backlogData.filter(b => b.id !== id);
        saveData(); renderBacklog();
    });
}

function renderBacklog() {
    const safeUrl = u => /^https?:\/\//i.test(u || '') ? escapeHTML(u) : '';
    const container = document.getElementById('backlog-list-container'); if (!container) return; container.innerHTML = '';
    const filterView = document.getElementById('backlog-filter') ? document.getElementById('backlog-filter').value : 'all';
    
    let filteredData = backlogData;
    if (filterView === 'pending') filteredData = backlogData.filter(b => !b.completed);
    if (filterView === 'completed') filteredData = backlogData.filter(b => b.completed);

    if (filteredData.length === 0) { container.innerHTML = '<p style="color:var(--muted); text-align:center;">Library is empty for this view.</p>'; return; }

    filteredData.sort((a, b) => {
        if (a.completed === b.completed) return b.addedAt - a.addedAt;
        return a.completed ? 1 : -1;
    });

    const typeIcons = { 'video': '📺', 'article': '📰', 'book': '📚', 'other': '🔖' };

    filteredData.forEach(item => {
        const div = document.createElement('div'); div.className = 'task-item'; div.style.borderLeftColor = 'var(--backlog)'; if (item.completed) div.style.opacity = '0.5';

        let imageHtml = item.imageUrl ? `<img src="${safeUrl(item.imageUrl)}" style="width:100%; max-height:220px; object-fit:cover; border-radius:8px; margin-bottom:10px; background:var(--surface-2);" onerror="this.style.display='none'">` : '';
        let linkHtml = item.link ? `<a href="${safeUrl(item.link)}" rel="noopener" target="_blank" style="color:var(--backlog); font-size:0.85rem; text-decoration:none; display:block; margin-bottom:5px;">🔗 Open Link</a>` : '';
        let notesHtml = item.notes ? `<div style="font-size:0.85rem; color:var(--muted); margin-bottom:8px; background:var(--surface-2); padding:8px; border-radius:5px;">${escapeHTML(item.notes)}</div>` : '';
        let statusBadge = item.completed ? `<span class="badge done-badge">✅ Finished</span>` : '';

        div.innerHTML = `
            ${imageHtml}
            <div class="task-header" style="margin-bottom:10px;">
                <div style="flex:1;">
                    <div style="font-size:0.8rem; color:var(--muted); margin-bottom:3px;">${typeIcons[item.type] || '🔖'} ${escapeHTML((item.type || 'other').toUpperCase())}</div>
                    <div class="task-title" style="${item.completed ? 'text-decoration:line-through;' : ''}">${escapeHTML(item.title)}</div>
                    ${statusBadge}
                </div>
                <div class="task-controls">
                    <button class="btn-icon" onclick="editBacklogItem('${item.id}')">✏️</button>
                    <button class="btn-icon" onclick="deleteBacklogItem('${item.id}')">🗑️</button>
                </div>
            </div>
            ${linkHtml}
            ${notesHtml}
            <button onclick="toggleBacklogStatus('${item.id}')" style="background:${item.completed ? 'var(--surface-3)' : 'var(--backlog)'}; color:${item.completed ? 'var(--text)' : '#fff'}; width:100%; margin:0; padding:8px;">
                ${item.completed ? 'Undo (Mark as Pending)' : 'Mark as Done'}
            </button>
        `;
        container.appendChild(div);
    });
}

// ==========================================
// BACKGROUND REMINDER ENGINE
// ==========================================
setInterval(runReminderEngine, 30000);
setTimeout(runReminderEngine, 4000);

function runReminderEngine() {
    const now = new Date();
    const ctx = Core.ctxFromLocalDate(now);
    const todayKey = ctx.todayKey;
    const nowMin = ctx.minuteOfDay;
    const canNotify = ("Notification" in window && Notification.permission === "granted");
    // When background push is active, the server sends reminders — avoid duplicates.
    const serverHandles = localStorage.getItem('hisab_push_active') === '1';

    if (canNotify && !serverHandles) {
        const timings = getTodayPrayerTimings();
        let changed = false;
        tasks.forEach(t => {
            if ((t.currentTarget ?? 1) <= 0) return;
            const st = getTaskStatus(t, now);
            if (st.isDone || !st.isDueToday) return;

            // Snoozed reminders
            if (t.snoozedUntil) {
                if (Date.now() < t.snoozedUntil) return;
                if (t.snoozeFired !== t.snoozedUntil) {
                    notifyTask(t, st, '(snoozed)');
                    t.snoozeFired = t.snoozedUntil; changed = true;
                    return;
                }
            }
            const rMin = Core.reminderMinute(t, timings);
            if (rMin == null) return;
            // 5-minute window so a throttled background tab doesn't skip reminders
            if (nowMin < rMin || nowMin >= rMin + 5) return;
            const notifiedKey = `${todayKey} ${Core.minToHm(rMin)}`;
            if (t.lastNotified === notifiedKey) return;
            notifyTask(t, st);
            t.lastNotified = notifiedKey; changed = true;
        });

        // Recurring bills: remind at 09:00 inside each bill's reminder window
        if (nowMin >= 9 * 60) {
            (budgetData.bills || []).forEach(b => {
                const bs = Core.billStatus(b, ctx);
                if (!bs.inWindow) return;
                const k = `hisab_bill_notif_${b.id}_${todayKey}`;
                if (localStorage.getItem(k)) return;
                sendAppNotification(`💳 ${b.name} — ₹${Number(b.amount).toLocaleString()}`, { body: Core.dueLabel(bs.daysLeft), tag: 'bill-' + b.id, data: { kind: 'bill', billId: b.id }, actions: [{ action: 'billpaid', title: 'Mark paid' }] });
                localStorage.setItem(k, '1');
            });
        }

        runExtraReminders(ctx, nowMin, todayKey);

        // Morning & night summaries
        for (const kind of ['morning', 'night']) {
            const on = getSetting(kind === 'morning' ? 'morningOn' : 'eveningOn', '1') !== '0';
            const atMin = Core.hmToMin(getSetting(kind === 'morning' ? 'morningTime' : 'eveningTime', kind === 'morning' ? '07:00' : '21:00'));
            if (!on || atMin == null || nowMin < atMin || nowMin >= atMin + 5) continue;
            const k = `hisab_${kind === 'morning' ? 'am' : 'eod'}_notif_${todayKey}`;
            if (localStorage.getItem(k)) continue;
            const sm = buildDaySummary(kind);
            sendAppNotification(sm.title, { body: sm.body, tag: kind === 'morning' ? 'morning-summary' : 'eod-summary', requireInteraction: false, data: { kind: 'summary' } });
            localStorage.setItem(k, '1');
        }

        // Sunday weekly report at 20:00
        if (ctx.dow === 0 && nowMin >= 20 * 60 && nowMin < 20 * 60 + 5 && !localStorage.getItem('hisab_wr_notif_' + todayKey)) {
            const r = getWeeklyReport(0);
            sendAppNotification('📊 Your week in Hisab', { body: `${r.rate != null ? r.rate + '% of daily tasks done' : r.completed + ' tasks done'} · ₹${r.spent.toLocaleString()} spent${r.best ? ` · Best: ${r.best.title}` : ''}`, tag: 'weekly-report', data: { kind: 'report' } });
            localStorage.setItem('hisab_wr_notif_' + todayKey, '1');
        }
        if (changed) saveDataLocallyOnly();
    }
    if (processAutomaticPenalties()) { saveData(); render(); }
}

function notifyTask(t, st, suffix = '') {
    const left = Math.max(0, st.target - st.doneAmt);
    const anchor = t.prayerAnchor ? Core.describeAnchor(t.prayerAnchor) : '';
    const body = [st.dueLabel, st.target > 1 ? `${fmtNum(left)} left ${st.periodLabel}` : '', anchor, suffix].filter(Boolean).join(' · ') || 'Time to do this';
    sendAppNotification('⏰ ' + t.title, {
        body, tag: 'task-' + t.id, requireInteraction: true,
        data: { kind: 'task', taskId: t.id },
        actions: [{ action: 'done', title: '✓ Done' }, { action: 'snooze10', title: 'Snooze 10m' }, { action: 'snooze60', title: '1 hour' }]
    });
}


// ==========================================
// CORE APP ROUTING & UI
// ==========================================

// ==========================================
// POMODORO TIMER ENGINE
// ==========================================
let pomodoroTaskId = null;
let pomodoroInterval = null;
let pomodoroSecondsLeft = 25 * 60;
let pomodoroRunning = false;
let pomodoroPhase = 'work';
const POMODORO_WORK = 25 * 60;
const POMODORO_BREAK = 5 * 60;
let pomodoroSessionsToday = parseInt(localStorage.getItem(`hisab_pomo_${toDateKey(Date.now())}`) || '0');


// ==========================================
// 1-TAP GOOGLE CALENDAR ALARM SYNC ENGINE
// ==========================================
function addToGoogleCalendar(taskId) {
    const task = tasks.find(t => t.id === taskId);
    if (!task) return;
    triggerHaptic(15);

    const now = new Date();
    let hours = 9, minutes = 0;
    if (task.reminderTime && task.reminderTime.includes(':')) {
        const parts = task.reminderTime.split(':').map(Number);
        if (!isNaN(parts[0])) hours = parts[0];
        if (!isNaN(parts[1])) minutes = parts[1];
    }

    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes, 0);
    const end = new Date(start.getTime() + 30 * 60000); // 30 min duration

    const pad = (n) => String(n).padStart(2, '0');
    const formatCalDate = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;

    let rrule = 'RRULE:FREQ=DAILY';
    if (task.activeDays && task.activeDays.length > 0) {
        const dayMap = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
        const days = task.activeDays.map(d => dayMap[d]).join(',');
        rrule = `RRULE:FREQ=WEEKLY;BYDAY=${days}`;
    } else if (task.type === 'weekly') {
        rrule = 'RRULE:FREQ=WEEKLY';
    } else if (task.type === 'monthly') {
        rrule = 'RRULE:FREQ=MONTHLY';
    } else if (task.type === 'once') {
        rrule = '';
    }

    const title = encodeURIComponent(`Hisab: ${task.title}`);
    const details = encodeURIComponent(`Daily Target: ${task.baseTarget} / ${task.type}\n\nAuto-synced from Hisab Life Tracker.\nOpen App: ${window.location.href}`);
    const dates = `${formatCalDate(start)}/${formatCalDate(end)}`;

    let url = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&details=${details}&dates=${dates}`;
    if (rrule) url += `&recur=${encodeURIComponent(rrule)}`;

    window.open(url, '_blank');
}

function openPomodoroTimer(taskId) {
    const task = taskId ? tasks.find(t => t.id === taskId) : (tasks.find(t => t.type === 'daily' && t.currentTarget > 0) || tasks[0]);
    pomodoroTaskId = task ? task.id : null;
    const widget = document.getElementById('pomodoro-widget');
    const nameEl = document.getElementById('pomodoro-task-name');
    if (widget) widget.classList.add('visible');
    if (nameEl) nameEl.innerText = task ? task.title : 'Deep Focus Session';
    updatePomodoroDisplay();
    const countEl = document.getElementById('pomodoro-count');
    if (countEl) countEl.innerText = pomodoroSessionsToday;
}

function closePomodoroTimer() {
    clearInterval(pomodoroInterval);
    pomodoroRunning = false;
    pomodoroTaskId = null;
    pomodoroSecondsLeft = POMODORO_WORK;
    pomodoroPhase = 'work';
    const widget = document.getElementById('pomodoro-widget');
    if (widget) widget.classList.remove('visible');
    updatePomodoroDisplay();
}

function togglePomodoroTimer() {
    if (pomodoroRunning) {
        clearInterval(pomodoroInterval);
        pomodoroRunning = false;
        const btn = document.getElementById('pomodoro-start-btn');
        if (btn) btn.innerText = '▶ Resume';
    } else {
        pomodoroRunning = true;
        const btn = document.getElementById('pomodoro-start-btn');
        if (btn) btn.innerText = '⏸ Pause';
        pomodoroInterval = setInterval(() => {
            pomodoroSecondsLeft--;
            updatePomodoroDisplay();
            if (pomodoroSecondsLeft <= 0) {
                clearInterval(pomodoroInterval);
                pomodoroRunning = false;
                if (pomodoroPhase === 'work') {
                    pomodoroSessionsToday++;
                    localStorage.setItem(`hisab_pomo_${toDateKey(Date.now())}`, pomodoroSessionsToday.toString());
                    const countEl = document.getElementById('pomodoro-count');
                    if (countEl) countEl.innerText = pomodoroSessionsToday;
                    addFocusMinutes(pomodoroTaskId, POMODORO_WORK / 60);
                    if (pomodoroTaskId) logProgress(pomodoroTaskId);
                    if ("Notification" in window && Notification.permission === "granted") {
                        new Notification("🍅 Pomodoro Complete!", { body: "Great work! Time for a 5-minute break.", icon: "icons/icon-192.png" });
                    }
                    sealBurst('gain');
                    pomodoroPhase = 'break';
                    pomodoroSecondsLeft = POMODORO_BREAK;
                    const phaseEl = document.getElementById('pomodoro-phase-label');
                    if (phaseEl) phaseEl.innerText = 'Break Time ☕';
                    const startBtn = document.getElementById('pomodoro-start-btn');
                    if (startBtn) startBtn.innerText = '▶ Start Break';
                    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
                } else {
                    pomodoroPhase = 'work';
                    pomodoroSecondsLeft = POMODORO_WORK;
                    const phaseEl = document.getElementById('pomodoro-phase-label');
                    if (phaseEl) phaseEl.innerText = 'Work Session';
                    const startBtn = document.getElementById('pomodoro-start-btn');
                    if (startBtn) startBtn.innerText = '▶ Start';
                }
                updatePomodoroDisplay();
            }
        }, 1000);
    }
}

function resetPomodoroTimer() {
    clearInterval(pomodoroInterval);
    pomodoroRunning = false;
    pomodoroPhase = 'work';
    pomodoroSecondsLeft = POMODORO_WORK;
    const btn = document.getElementById('pomodoro-start-btn');
    if (btn) btn.innerText = '▶ Start';
    const phaseEl = document.getElementById('pomodoro-phase-label');
    if (phaseEl) phaseEl.innerText = 'Work Session';
    updatePomodoroDisplay();
}

function updatePomodoroDisplay() {
    const mins = Math.floor(pomodoroSecondsLeft / 60).toString().padStart(2, '0');
    const secs = (pomodoroSecondsLeft % 60).toString().padStart(2, '0');
    const timeEl = document.getElementById('pomodoro-time');
    if (timeEl) {
        timeEl.innerText = `${mins}:${secs}`;
        timeEl.style.color = pomodoroPhase === 'break' ? 'var(--success)' : 'var(--text-main)';
    }
}

// ==========================================
// DAILY JOURNAL ENGINE
// ==========================================
let currentJournalDateKey = toDateKey(Date.now());
let journalAutoSaveTimeout = null;

function renderJournal() {
    const textarea = document.getElementById('journal-textarea');
    const dateDisplay = document.getElementById('journal-current-date');
    const charCount = document.getElementById('journal-char-count');
    const nextBtn = document.getElementById('journal-next-btn');
    const todayKey = toDateKey(Date.now());

    if (dateDisplay) {
        const [y, m, d] = currentJournalDateKey.split('-').map(Number);
        const dateObj = new Date(y, m - 1, d);
        dateDisplay.innerText = dateObj.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    }
    if (nextBtn) {
        nextBtn.disabled = currentJournalDateKey >= todayKey;
        nextBtn.style.opacity = currentJournalDateKey >= todayKey ? '0.3' : '1';
    }
    const entry = journalData[currentJournalDateKey] || '';
    if (textarea) {
        textarea.value = entry;
        textarea.readOnly = currentJournalDateKey > todayKey;
    }
    if (charCount) charCount.innerText = `${entry.length} chars`;

    const recentList = document.getElementById('journal-recent-list');
    if (recentList) {
        const entries = Object.entries(journalData)
            .filter(([k, v]) => v && v.trim() && k !== currentJournalDateKey)
            .sort((a, b) => b[0].localeCompare(a[0]))
            .slice(0, 5);
        if (entries.length === 0) {
            recentList.innerHTML = '<p style="color:var(--text-muted); text-align:center; font-size:0.85rem; padding:16px;">No other journal entries yet. Start writing today!</p>';
        } else {
            recentList.innerHTML = entries.map(([dk, text]) => {
                const [y, m, d] = dk.split('-').map(Number);
                const dateLabel = new Date(y, m-1, d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
                const preview = text.length > 120 ? text.slice(0, 120) + '...' : text;
                return `
                    <div class="journal-entry-card" onclick="openJournalDate('${dk}')" style="cursor:pointer;">
                        <div style="font-size:0.75rem; color:var(--text-muted); margin-bottom:6px; font-weight:600;">${dateLabel}</div>
                        <div style="font-size:0.85rem; color:var(--text-main); line-height:1.5;">${preview}</div>
                    </div>
                `;
            }).join('');
        }
    }
}

function openJournalDate(dk) { currentJournalDateKey = dk; renderJournal(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
window.openJournalDate = openJournalDate;

function journalNavigateDay(direction) {
    const [y, m, d] = currentJournalDateKey.split('-').map(Number);
    const dateObj = new Date(y, m - 1, d + direction);
    const newKey = toDateKey(dateObj);
    if (newKey > toDateKey(Date.now())) return;
    currentJournalDateKey = newKey;
    renderJournal();
}

function journalAutoSave() {
    const textarea = document.getElementById('journal-textarea');
    const statusEl = document.getElementById('journal-save-status');
    const charCount = document.getElementById('journal-char-count');
    if (!textarea) return;
    if (charCount) charCount.innerText = `${textarea.value.length} chars`;
    if (statusEl) statusEl.innerText = 'Saving…';
    clearTimeout(journalAutoSaveTimeout);
    journalAutoSaveTimeout = setTimeout(() => {
        journalData[currentJournalDateKey] = textarea.value;
        if (!textarea.value.trim()) delete journalData[currentJournalDateKey];
        saveData();
        if (document.getElementById('tab-dashboard')?.classList.contains('active')) updateDashboard();
        if (statusEl) statusEl.innerText = '✅ Saved';
        setTimeout(() => { if (statusEl) statusEl.innerText = 'Auto-saved'; }, 2000);
    }, 800);
}

// ==========================================
// SHARE PROGRESS CARD ENGINE
// ==========================================
function openShareModal() {
    openModal('share-modal');
    setTimeout(generateShareCard, 100);
}

function generateShareCard() {
    const canvas = document.getElementById('share-canvas-preview');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    const theme = document.body.getAttribute('data-theme') || 'obsidian';
    const bgColor = theme === 'ramadan' ? '#0e0a04' : '#0b0e11';
    const accentColor = theme === 'ramadan' ? '#f5c518' : '#bb86fc';
    const successColor = theme === 'ramadan' ? '#c8a951' : '#00e5a3';

    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = accentColor;
    ctx.font = 'bold 24px Inter, system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('HISAB', W / 2, 46);

    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.font = '12px Inter, system-ui';
    ctx.fillText('Life Tracker · Progress Card', W / 2, 66);

    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.font = '11px monospace';
    ctx.fillText(new Date().toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'short', day: 'numeric' }), W / 2, 86);

    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(30, 98);
    ctx.lineTo(W - 30, 98);
    ctx.stroke();

    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay()).getTime();
    const dailyDone = activityHistory.filter(h => h.actionType === 'complete' && h.timestamp >= startOfDay).length;
    const weeklyDone = activityHistory.filter(h => h.actionType === 'complete' && h.timestamp >= startOfWeek).length;
    const totalDailyTasks = tasks.filter(t => t.type === 'daily').length;

    const statsData = [
        { label: '✅ Done Today', value: `${dailyDone}/${totalDailyTasks}`, color: accentColor },
        { label: '📅 This Week', value: weeklyDone.toString(), color: successColor },
        { label: '🏆 Bonus Points', value: bonusPoints.toLocaleString(), color: '#f5c518' },
        { label: '⚖️ Charity Paid', value: `₹${charityData.paid.toLocaleString()}`, color: successColor },
        { label: '📿 Swalath', value: (deenData.swalathStats?.total || 0).toLocaleString(), color: '#80cbc4' },
        { label: '📖 Hizb Read', value: (deenData.quranStats?.totalHizb || 0).toString(), color: accentColor }
    ];

    const cardW = (W - 60) / 2;
    const cardH = 72;
    const startY = 112;
    statsData.forEach((stat, i) => {
        const col = i % 2;
        const row = Math.floor(i / 2);
        const x = 25 + col * (cardW + 10);
        const y = startY + row * (cardH + 8);

        ctx.fillStyle = 'rgba(255,255,255,0.04)';
        ctx.beginPath();
        ctx.roundRect(x, y, cardW, cardH, 12);
        ctx.fill();

        ctx.fillStyle = stat.color;
        ctx.font = 'bold 18px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(stat.value, x + cardW / 2, y + 36);

        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.font = '10px Inter, system-ui';
        ctx.fillText(stat.label, x + cardW / 2, y + 54);
    });

    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.font = '10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('hisab.app · ' + new Date().toLocaleDateString(), W / 2, H - 18);
}

function downloadShareCard() {
    const canvas = document.getElementById('share-canvas-preview');
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `hisab-progress-${toDateKey(Date.now())}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
}

// ==========================================
// WEEKLY GOAL REVIEW ENGINE
// ==========================================
function getWeekKey() {
    const now = new Date();
    const startOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
    return toDateKey(startOfWeek);
}

function saveWeeklyGoal() {
    const val = document.getElementById('weekly-goal-input')?.value.trim();
    if (val) weeklyGoalData[getWeekKey()] = val; else delete weeklyGoalData[getWeekKey()];
    saveData();
    closeModal('weekly-report-modal');
    updateWeeklyGoalBanner();
    if (val) showToast('Weekly focus set', '🎯');
}

function updateWeeklyGoalBanner() {
    const banner = document.getElementById('weekly-goal-banner');
    const bannerText = document.getElementById('weekly-goal-banner-text');
    const goal = weeklyGoalData[getWeekKey()];
    if (banner && bannerText) {
        if (goal) {
            bannerText.innerText = goal;
            banner.style.display = 'block';
        } else {
            banner.style.display = 'none';
        }
    }
}

function checkWeeklyGoalPrompt() {
    const now = new Date();
    const isMonday = now.getDay() === 1;
    const weekKey = getWeekKey();
    const shownKey = `hisab_weekly_modal_${weekKey}`;
    if (isMonday && !weeklyGoalData[weekKey] && !localStorage.getItem(shownKey)) {
        localStorage.setItem(shownKey, '1');
        const lastWeekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7).getTime();
        const lastWeekEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        const missedLast = activityHistory.filter(h => h.actionType === 'missed' && h.timestamp >= lastWeekStart && h.timestamp < lastWeekEnd);
        const summaryEl = document.getElementById('weekly-goal-missed-summary');
        if (summaryEl) {
            summaryEl.innerHTML = missedLast.length > 0
                ? `⚠️ You missed <strong>${missedLast.length} task(s)</strong> last week. Set your focus for this week:`
                : `✅ Great job last week! Set your focus for this week:`;
        }
        setTimeout(() => openModal('weekly-goal-modal'), 1200);
    }
    updateWeeklyGoalBanner();
}

// ==========================================
// NOTIFICATIONS & NAV BADGES
// ==========================================
function openNotifSettings() {
    const timeInput = document.getElementById('evening-notif-time');
    if (timeInput) timeInput.value = getSetting('eveningTime', '21:00');
    const amInput = document.getElementById('morning-notif-time');
    if (amInput) amInput.value = getSetting('morningTime', '07:00');
    const amOn = document.getElementById('morning-notif-on'), pmOn = document.getElementById('evening-notif-on');
    if (amOn) amOn.checked = getSetting('morningOn', '1') !== '0';
    if (pmOn) pmOn.checked = getSetting('eveningOn', '1') !== '0';
    syncSummaryRows();
    renderHijriSettings();
    refreshNotifButtons();
    renderAppLockSettings(); updateBackupStatusLine();
    const lbl = document.getElementById('theme-mode-label');
    if (lbl) lbl.textContent = { light: 'Light', dark: 'Dark', system: 'Auto (follows device)' }[localStorage.getItem('hisab_theme_mode') || 'system'];
    openModal('notif-settings-modal');
}

function buildDaySummary(kind) {
    return Core.daySummary(kind, { tasks, history: activityHistory, extra: extraData, budget: budgetData, reader: readerData }, Core.ctxFromLocalDate(new Date()), ms => toDateKey(Number(ms) || 0));
}
function syncSummaryRows() {
    [['morning-notif-on', 'morning-notif-time'], ['evening-notif-on', 'evening-notif-time']].forEach(([c, t]) => {
        const cb = document.getElementById(c), ti = document.getElementById(t);
        if (cb && ti) ti.disabled = !cb.checked;
    });
}
function saveDaySummarySettings() {
    const amOn = document.getElementById('morning-notif-on')?.checked !== false;
    const pmOn = document.getElementById('evening-notif-on')?.checked !== false;
    const am = document.getElementById('morning-notif-time')?.value || '07:00';
    const pm = document.getElementById('evening-notif-time')?.value || '21:00';
    for (const [k, v] of Object.entries({ morningOn: amOn ? '1' : '0', eveningOn: pmOn ? '1' : '0', morningTime: am, eveningTime: pm })) localStorage.setItem(SETTING_KEYS[k], v);
    setSetting('eveningTime', pm); // stamps + saves + syncs to the cloud, so the server uses the new times
    const parts = [amOn ? `morning ${am}` : '', pmOn ? `night ${pm}` : ''].filter(Boolean);
    showToast(parts.length ? `Summaries: ${parts.join(' · ')}` : 'Daily summaries turned off', parts.length ? '🔔' : '🔕');
}
function previewDaySummary(kind) {
    const sm = buildDaySummary(kind);
    if ("Notification" in window && Notification.permission === 'granted') {
        sendAppNotification(sm.title, { body: sm.body, tag: kind + '-summary-preview', requireInteraction: false, data: { kind: 'summary' } });
        showToast('Sent a preview notification', '🔔');
    } else {
        showConfirmSheet(escapeHTML(sm.body).replace(/\n/g, '<br>'), { title: sm.title, okText: 'OK', icon: kind === 'morning' ? '☀️' : '🌙' });
    }
}

// ---------- Hijri months by moon sighting (Settings → Hijri calendar) ----------
function hijriStore() {
    if (!budgetData.zakat || typeof budgetData.zakat !== 'object') budgetData.zakat = {};
    if (!budgetData.zakat.monthStarts || typeof budgetData.zakat.monthStarts !== 'object') budgetData.zakat.monthStarts = {};
    return budgetData.zakat.monthStarts;
}
function niceDay(key, withYear) {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}) });
}
function hijriMonthName(y, m) { return `${Core.HIJRI_MONTHS[m - 1]} ${y}`; }
function afterHijriChange(msg) {
    zakatEngineSig = ''; Core.setHijriMonthStarts({ ...hijriStore() });
    saveData(); render();
    if (document.getElementById('tab-budget')?.classList.contains('active')) renderBudget();
    renderHijriSettings();
    if (msg) showToast(msg, '🌙');
}
function setHijriMonthStartFor(y, m, key) {
    const store = hijriStore();
    const id = Core.hijriMonthId(y, m);
    const prev = store[id];
    delete store[id]; Core.setHijriMonthStarts({ ...store });
    const err = Core.checkHijriMonthStart(y, m, key);
    if (err) {
        if (prev) store[id] = prev;
        Core.setHijriMonthStarts({ ...store });
        showToast(err.replace(/\d{4}-\d{2}-\d{2}/g, k => niceDay(k, true)), '⚠️');
        return false;
    }
    store[id] = key;
    afterHijriChange(`1 ${hijriMonthName(y, m)} = ${niceDay(key, true)}`);
    return true;
}
function hijriMoonSighted() {
    const t = Core.hijriParts(toDateKey(Date.now()), hijriAdj());
    const n = Core.hijriNextMonth(t.y, t.m);
    setHijriMonthStartFor(n.y, n.m, Core.addDaysKey(toDateKey(Date.now()), 1));
}
function hijriNotSighted() {
    const t = Core.hijriParts(toDateKey(Date.now()), hijriAdj());
    const n = Core.hijriNextMonth(t.y, t.m);
    setHijriMonthStartFor(n.y, n.m, Core.addDaysKey(Core.hijriMonthStart(t.y, t.m, hijriAdj()), 30));
}
// "Today is the Nth": move the current month's 1st by a day, for a local sighting that differs from the calendar.
function hijriShiftToday(delta) {
    const today = toDateKey(Date.now());
    const t = Core.hijriParts(today, hijriAdj());
    const start = Core.hijriMonthStart(t.y, t.m, hijriAdj());
    const newStart = Core.addDaysKey(start, -delta);
    if (newStart > Core.addDaysKey(today, 1)) { showToast('That would put today before the month began', '⚠️'); return; }
    if (newStart < Core.addDaysKey(today, -29)) { showToast('A month has at most 30 days', '⚠️'); return; }
    setHijriMonthStartFor(t.y, t.m, newStart);
}
function openHijriFromToday() {
    openNotifSettings();
    setTimeout(() => {
        const el = document.getElementById('hijri-settings');
        if (el) { el.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); el.querySelector('.hj-fix button')?.focus({ preventScroll: true }); }
    }, 120);
}
function saveHijriMonthStart() {
    const sel = document.getElementById('hj-month')?.value || '';
    const key = document.getElementById('hj-date')?.value || '';
    if (!sel || !key) { showToast('Pick the month and the date of its 1st', '⚠️'); return; }
    const [y, m] = sel.split('-').map(Number);
    setHijriMonthStartFor(y, m, key);
}
function clearHijriMonthStart(id) {
    const store = hijriStore();
    if (!store[id]) return;
    const [y, m] = id.split('-').map(Number);
    delete store[id];
    afterHijriChange(`${hijriMonthName(y, m)} back to the calculated date`);
}
function hjMonthPicked() {
    const sel = document.getElementById('hj-month')?.value; const inp = document.getElementById('hj-date');
    if (!sel || !inp) return;
    const [y, m] = sel.split('-').map(Number);
    inp.value = Core.hijriMonthStart(y, m, hijriAdj());
}
function renderHijriSettings() {
    const el = document.getElementById('hijri-settings'); if (!el) return;
    const adj = hijriAdj(), todayKey = toDateKey(Date.now());
    const t = Core.hijriParts(todayKey, adj);
    const n = Core.hijriNextMonth(t.y, t.m);
    const store = hijriStore();
    const curStart = Core.hijriMonthStart(t.y, t.m, adj);
    const curSighted = !!store[Core.hijriMonthId(t.y, t.m)];
    const nextSet = store[Core.hijriMonthId(n.y, n.m)];
    const months = [];
    let mo = Core.hijriPrevMonth(t.y, t.m);
    for (let i = 0; i < 4; i++) { months.push(mo); mo = Core.hijriNextMonth(mo.y, mo.m); }
    const sel = { y: t.y, m: t.m };
    const opts = months.map(x => `<option value="${Core.hijriMonthId(x.y, x.m)}" ${x.y === sel.y && x.m === sel.m ? 'selected' : ''}>${hijriMonthName(x.y, x.m)}</option>`).join('');
    const set = Object.entries(store).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 8);
    const list = set.map(([id, k]) => {
        const [y, m] = id.split('-').map(Number);
        return `<div class="hj-row"><span><b>${escapeHTML(hijriMonthName(y, m))}</b> began ${escapeHTML(niceDay(k, true))}</span><button class="btn-icon" style="width:30px;height:30px;min-height:30px;" onclick="clearHijriMonthStart('${id}')" aria-label="Use calculated date for ${escapeHTML(hijriMonthName(y, m))}"><svg class="icon icon-sm"><use href="#i-x"/></svg></button></div>`;
    }).join('');
    const endNear = t.d >= 28 && !nextSet;
    el.innerHTML = `
        <div style="font-weight:650; font-size:14px;">Hijri calendar</div>
        <div class="muted" style="font-size:12.5px; margin-bottom:10px;">Arabic months start when the hilal is sighted. Set the 1st of a month here and every Hijri date in Hisab follows it — dates, reports and zakat years. Months you don't set use the calculated calendar.</div>
        <div class="hj-today"><div><div class="hj-big">${t.d} ${escapeHTML(Core.HIJRI_MONTHS[t.m - 1])} ${t.y}</div><div class="muted" style="font-size:12.5px;">Today · ${escapeHTML(Core.HIJRI_MONTHS[t.m - 1])} began ${escapeHTML(niceDay(curStart))} (${curSighted ? 'sighted' : 'calculated'})</div></div>
            <div class="hj-fix" role="group" aria-label="Correct today's Hijri date"><button class="btn-icon" onclick="hijriShiftToday(-1)" aria-label="Today is one day earlier">−1</button><button class="btn-icon" onclick="hijriShiftToday(1)" aria-label="Today is one day later">+1</button></div></div>
        <div class="field-hint" style="margin:-4px 0 10px;">Different where you are? Use −1 or +1 to match your local sighting, even days after the month began.</div>
        ${nextSet ? `<div class="field-hint" style="margin:8px 0 10px;">${escapeHTML(hijriMonthName(n.y, n.m))} begins ${escapeHTML(niceDay(nextSet))} (set).</div>` : `
        <div class="hj-quick ${endNear ? 'hj-near' : ''}">
            <div class="muted" style="font-size:12.5px; margin-bottom:6px;">${endNear ? 'End of the month — what did the moon committee announce?' : 'At the end of the month:'}</div>
            <button class="btn-secondary" onclick="hijriMoonSighted()" style="margin:0 0 6px;">🌙 Moon sighted — tomorrow is 1 ${escapeHTML(Core.HIJRI_MONTHS[n.m - 1])}</button>
            <button class="btn-secondary" onclick="hijriNotSighted()" style="margin:0;">☁️ Not sighted — ${escapeHTML(Core.HIJRI_MONTHS[t.m - 1])} completes 30 days</button>
        </div>`}
        <details class="hj-manual"><summary>Set any month manually</summary>
            <div class="field-row" style="margin-top:8px;">
                <div><label class="field-label" for="hj-month">Month</label><select id="hj-month" onchange="hjMonthPicked()">${opts}</select></div>
                <div><label class="field-label" for="hj-date">Its 1st was on</label><input type="date" id="hj-date" value="${curStart}"></div>
            </div>
            <button onclick="saveHijriMonthStart()" style="margin:4px 0 0;">Save</button>
        </details>
        ${list ? `<div class="zk-sub" style="margin-top:12px;">Set by sighting</div>${list}` : ''}`;
}
function saveEveningNotifTime() { saveDaySummarySettings(); }

function updateNavBadges() {
    const sevenDaysAgo = Date.now() - 7 * 86400000;
    const hasMissed = activityHistory.some(h => h.actionType === 'missed' && h.timestamp >= sevenDaysAgo && h.category === 'tasks');
    const tasksNavEl = document.getElementById('nav-tasks');
    if (tasksNavEl) {
        let dot = tasksNavEl.querySelector('.nav-badge-dot');
        if (dot) dot.style.display = hasMissed ? 'block' : 'none';
    }
    if (budgetData.limit > 0) {
        const now = new Date();
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
        const monthlyTotal = budgetData.expenses.filter(e => e.date >= monthStart).reduce((s, e) => s + e.amount, 0);
        const budgetNavEl = document.getElementById('nav-budget');
        if (budgetNavEl) {
            let dot = budgetNavEl.querySelector('.nav-badge-dot');
            if (dot) {
                dot.style.background = 'var(--warning)';
                dot.style.display = monthlyTotal > budgetData.limit * 0.8 ? 'block' : 'none';
            }
        }
    }
    const dashNavEl = document.getElementById('nav-dashboard');
    if (dashNavEl) {
        let dot = dashNavEl.querySelector('.nav-badge-dot');
        if (dot) {
            dot.style.background = 'var(--charity)';
            dot.style.display = (charityData.pending > 0) ? 'block' : 'none';
        }
    }
}


// ==========================================
// MOBILE HAPTIC & PWA INSTALL ENGINE
// ==========================================
let deferredPrompt = null;

window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    const installBtn = document.getElementById('btn-install-pwa');
    if (installBtn) installBtn.style.display = 'inline-flex';
});

window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    const installBtn = document.getElementById('btn-install-pwa');
    if (installBtn) installBtn.style.display = 'none';
});


// ==========================================
// ALARM CHIME & RELIABLE NOTIFICATION ENGINE
// ==========================================
function playAlarmChime() {
    try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const now = ctx.currentTime;

        // Play a gentle 3-tone melodic chime (C5 -> E5 -> G5)
        const notes = [523.25, 659.25, 783.99, 1046.50];
        notes.forEach((freq, idx) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, now + idx * 0.16);
            gain.gain.setValueAtTime(0.3, now + idx * 0.16);
            gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.16 + 0.45);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now + idx * 0.16);
            osc.stop(now + idx * 0.16 + 0.5);
        });
    } catch (e) {
        console.warn("Alarm audio chime:", e);
    }
}

async function sendAppNotification(title, options = {}) {
    playAlarmChime();
    if (navigator.vibrate) {
        try { navigator.vibrate([200, 100, 200, 100, 400]); } catch (e) {}
    }
    const defaultOptions = {
        icon: 'icons/icon-192.png',
        badge: 'icons/icon-96.png',
        vibrate: [200, 100, 200, 100, 400],
        requireInteraction: true,
        ...options
    };
    if ('serviceWorker' in navigator) {
        try {
            const reg = await navigator.serviceWorker.ready;
            if (reg && reg.showNotification) {
                return reg.showNotification(title, defaultOptions);
            }
        } catch (e) {
            console.warn("SW showNotification error:", e);
        }
    }
    if ("Notification" in window && Notification.permission === "granted") {
        new Notification(title, defaultOptions);
    }
}

function promptPWAInstall() {
    if (deferredPrompt) {
        deferredPrompt.prompt();
        deferredPrompt.userChoice.then((choiceResult) => {
            if (choiceResult.outcome === 'accepted') {
                const installBtn = document.getElementById('btn-install-pwa');
                if (installBtn) installBtn.style.display = 'none';
            }
            deferredPrompt = null;
        });
    } else {
        alert("To install this app on your phone:\n• On Chrome: Tap the 3 dots (⋮) > Add to Home screen / Install app.\n• On Safari: Tap Share (📤) > Add to Home Screen.");
    }
}

function triggerHaptic(ms = 12) {
    if (navigator.vibrate) {
        try { navigator.vibrate(ms); } catch (e) {}
    }
}

function switchTab(tabName, element, fromPopState = false) {
    // Editorials now live inside Read.
    let readView = null;
    // Habits now live inside Tasks (Habits pill).
    if (tabName === 'bad-habits') { tabName = 'tasks'; setTimeout(() => setTaskFilter('habits'), 0); }
    if (tabName === 'editorials') { tabName = 'read'; readView = 'editorials'; localStorage.setItem('hisab_read_view', 'editorials'); }
    const targetTab = document.getElementById(`tab-${tabName}`);
    if (!targetTab) return;

    // 1. ALWAYS close the drawer and quick action sheet immediately on tab navigation
    closeNavDrawer();
    closeQuickActionSheet();

    triggerHaptic(10);
    if (tabName !== 'compact') localStorage.setItem('hisab_active_tab', tabName);

    // 2. Manage history stack so mobile back gestures work reliably
    if (window.history && window.history.pushState && !fromPopState) {
        if (window.location.hash !== '#' + tabName) {
            history.pushState({ tab: tabName }, '', '#' + tabName);
        }
    }

    document.querySelectorAll('.tab-content').forEach(tab => tab.classList.remove('active')); 
    document.querySelectorAll('.nav-hub-item').forEach(item => item.classList.remove('active'));
    const hubItem = document.getElementById(`nav-hub-${tabName}`);
    if (hubItem) hubItem.classList.add('active');

    document.querySelectorAll('.nav-item').forEach(nav => {
        nav.classList.remove('active', 'active-bad', 'active-deen', 'active-budget', 'active-backlog');
    });

    targetTab.classList.add('active');
    const navEl = element || document.getElementById(`nav-${tabName}`);
    
    if (tabName === 'deen') { if (navEl) navEl.classList.add('active-deen'); renderDeen(); } 
    else if (tabName === 'bad-habits') { if (navEl) navEl.classList.add('active-bad'); renderHabits(); }
    else if (tabName === 'budget') { if (navEl) navEl.classList.add('active-budget'); renderBudget(); }
    else if (tabName === 'backlog') { if (navEl) navEl.classList.add('active-backlog'); renderBacklog(); }
    else if (tabName === 'read') { if (navEl) navEl.classList.add('active'); if (readView && readViewInit) setReadView(readView); else renderRead(); }
    else if (tabName === 'play') { if (navEl) navEl.classList.add('active'); renderPlay(); }
    else { if (navEl) navEl.classList.add('active'); }
    
    // Update active highlight in the drawer
    document.querySelectorAll('.drawer-item').forEach(item => item.classList.remove('active'));
    const drawerItem = document.getElementById(`drawer-nav-${tabName}`);
    if (drawerItem) drawerItem.classList.add('active');

    const ac = document.getElementById('auth-container');
    if (ac && ac.dataset.ready) ac.style.display = tabName === 'dashboard' ? 'flex' : 'none';
    const lp = document.getElementById('login-prompt');
    if (lp && !currentUser) lp.style.display = tabName === 'dashboard' ? 'flex' : 'none';
    if (tabName === 'tasks') renderTasks();
    if (tabName === 'compact') renderCompact();
    if (tabName === 'dashboard') { updateDashboard(); renderBackupNudge(); }
    if (tabName === 'journal') { currentJournalDateKey = toDateKey(Date.now()); renderJournal(); }

    if (typeof window.scrollTo === 'function') window.scrollTo({ top: 0, behavior: 'smooth' });
}
window.switchTab = switchTab;
window.fullSwitchTab = switchTab;

// ==========================================
// EDITORIALS (The Hindu editorial/op-ed + Madhyamam) — headlines, short RSS intros and links only.
// Data comes from /api/editorials (fetched server-side each morning, cached in Firestore by date).
// Feeds and summary-site links live in lib/editorials-config.js.
// ==========================================
let edDate = null;
let edIsAdmin = false;
const ED_CACHE_PREFIX = 'hisab_ed_';

function edToday() { return edDateKey(Date.now()); }
function edShiftKey(key, days) {
    const d = new Date(key + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
}
function edFmtTime(iso, withDate = true) {
    if (!iso) return '';
    const opts = withDate ? { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' } : { hour: 'numeric', minute: '2-digit' };
    try { return new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', ...opts }).format(new Date(iso)); } catch (e) { return ''; }
}
function edFmtDay(key) {
    try { return new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(key + 'T00:00:00Z')); } catch (e) { return key; }
}
async function edAuthHeaders() {
    try { return currentUser ? { Authorization: 'Bearer ' + await currentUser.getIdToken() } : {}; } catch (e) { return {}; }
}
// For the separate tab scripts (kitab.js): sign-in headers without reaching into this module.
window.hisabAuthHeaders = async (force = false) => {
    try { return currentUser ? { Authorization: 'Bearer ' + await currentUser.getIdToken(!!force) } : {}; } catch (e) { return {}; }
};
window.hisabSignedIn = () => !!currentUser;
function edSaveCache(data) {
    try {
        localStorage.setItem(ED_CACHE_PREFIX + data.date, JSON.stringify(data));
        const keys = Object.keys(localStorage).filter(k => k.startsWith(ED_CACHE_PREFIX)).sort();
        keys.slice(0, Math.max(0, keys.length - 7)).forEach(k => localStorage.removeItem(k)); // keep the last 7 days on this device
    } catch (e) { }
}
function edReadCache(date) {
    try { return JSON.parse(localStorage.getItem(ED_CACHE_PREFIX + date) || 'null'); } catch (e) { return null; }
}

function renderEditorials() { loadEditorials(edDate || edToday()); }

async function loadEditorials(date) {
    const today = edToday();
    date = (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) ? (date > today ? today : date) : today;
    edDate = date;
    const input = document.getElementById('ed-date');
    if (input) { input.max = today; input.value = date; }
    const next = document.getElementById('ed-next-day'); if (next) next.disabled = date >= today;
    const todayBtn = document.getElementById('ed-today-btn'); if (todayBtn) todayBtn.classList.toggle('active', date === today);

    const cached = edReadCache(date);
    if (cached) drawEditorials(cached, { stale: true });
    else drawEditorials(null, { loading: true });

    try {
        const r = await fetch(`/api/editorials?date=${date}`, { headers: await edAuthHeaders() });
        const j = await r.json();
        if (!j.ok) throw new Error(j.error || 'Could not load');
        if (edDate !== date) return; // user moved on
        edSaveCache(j);
        drawEditorials(j);
    } catch (e) {
        if (edDate !== date) return;
        drawEditorials(cached, { error: navigator.onLine ? (e.message || 'Could not load') : "You're offline" });
    }
}

function shiftEditorialsDate(days) { loadEditorials(edShiftKey(edDate || edToday(), days)); }

async function refreshEditorials() {
    const btn = document.getElementById('ed-refresh-btn');
    if (btn) { btn.disabled = true; btn.classList.add('is-loading'); }
    try {
        const r = await fetch('/api/editorials', { method: 'POST', headers: await edAuthHeaders() });
        const j = await r.json();
        if (!j.ok) throw new Error(j.error || 'Refresh failed');
        const failed = Object.entries(j.sources || {}).filter(([, v]) => !v.ok);
        showToast(failed.length ? `Updated, but ${failed.length} feed(s) failed — kept the last saved copy` : 'Editorials updated', failed.length ? '⚠️' : '📰');
        await loadEditorials(edDate || edToday());
    } catch (e) {
        showToast(e.message || 'Refresh failed', '⚠️');
    } finally {
        if (btn) { btn.disabled = false; btn.classList.remove('is-loading'); }
    }
}

function drawEditorials(data, { loading = false, stale = false, error = '' } = {}) {
    const box = document.getElementById('ed-sections');
    const statusEl = document.getElementById('ed-status');
    if (!box) return;
    if (data && typeof data.isAdmin === 'boolean') edIsAdmin = data.isAdmin;
    const rb = document.getElementById('ed-refresh-btn'); if (rb) rb.style.display = edIsAdmin ? '' : 'none';

    const date = edDate;
    const bits = [edFmtDay(date)];
    if (loading) bits.push('Loading…');
    else if (data && data.lastRun) bits.push('Last updated: ' + edFmtTime(data.lastRun));
    if (error) bits.push(error + (data ? ' — showing the saved copy' : ''));
    else if (stale) bits.push('Checking for updates…');
    if (statusEl) statusEl.textContent = bits.join(' · ');

    const items = (data && data.items) || {};
    const status = (data && data.status) || {};
    const anyItems = EDITORIAL_SOURCES.some(s => (items[s.id] || []).length);
    let html = '';
    if (data && !anyItems && (EDITORIAL_SOURCES.some(s => (s.rss || []).length || s.listPage))) {
        const latest = data.latestDate && data.latestDate !== date
            ? ` <button class="btn-secondary" style="margin:8px auto 0;" onclick="loadEditorials('${escapeHTML(data.latestDate)}')">Show ${escapeHTML(edFmtDay(data.latestDate))}</button>` : '';
        html += `<div class="empty-state" style="margin-bottom:16px;"><svg class="icon"><use href="#i-news"/></svg><div>${date === edToday() ? "No editorials for today yet. The Hindu usually posts them around midnight." : 'Nothing was saved for this date.'}</div>${latest}</div>`;
    }

    for (const src of EDITORIAL_SOURCES) {
        const list = items[src.id] || [];
        // Weekly sections (e.g. the Sunday profile) only show on their own day, unless items were saved.
        if ((src.onlyDays || []).length && !list.length && !src.onlyDays.includes(new Date((date || edToday()) + 'T00:00:00Z').getUTCDay())) continue;
        const st = status[src.id] || {};
        const hasFeed = (src.rss || []).length > 0 || !!src.listPage;
        const lang = src.lang ? ` lang="${escapeHTML(src.lang)}"` : '';
        const siteLink = `<a class="ed-site-link" href="${escapeHTML(src.pageLink)}" target="_blank" rel="noopener noreferrer">${escapeHTML(src.pageLinkLabel || 'Open on site')} ↗</a>`;
        let body = '';
        if (!hasFeed) {
            body = `<a class="ed-btn ed-btn-primary ed-open-site" href="${escapeHTML(src.pageLink)}" target="_blank" rel="noopener noreferrer"${lang}>${escapeHTML(src.pageLinkLabel || 'Open editorial page')} ↗</a>`;
        } else if (!list.length) {
            body = `<div class="muted ed-none">${loading ? 'Loading…' : 'No items for this date.'}</div>`;
        } else {
            body = '<ul class="ed-list">' + list.map(it => edItemHTML(it, src, lang)).join('') + '</ul>';
        }
        const warn = hasFeed && st.lastError
            ? `<div class="ed-warn">Couldn't update this feed${st.lastSuccess ? ` — last updated: ${escapeHTML(edFmtTime(st.lastSuccess))}` : ''}</div>` : '';
        html += `<div class="card ed-card"><div class="card-head"><h3>${escapeHTML(src.name)}${list.length ? ` <span class="ed-count">${list.length}</span>` : ''}</h3>${hasFeed ? siteLink : ''}</div>${warn}${body}</div>`;
    }
    box.innerHTML = html;
}

function edItemHTML(it, src, lang) {
    const when = it.pubDate ? edFmtTime(it.pubDate) : '';
    const summary = src.summaries && SUMMARY_LINKS.length ? `
        <details class="ed-summary">
            <summary class="ed-btn">Free Summary <svg class="icon icon-sm"><use href="#i-chevron-down"/></svg></summary>
            <div class="ed-menu" role="menu">${SUMMARY_LINKS.map(l => `<a role="menuitem" href="${escapeHTML(summaryUrl(l.url, edDate || edToday()))}" target="_blank" rel="noopener noreferrer">${escapeHTML(l.name)} ↗</a>`).join('')}<div class="ed-menu-note">Dated summaries usually appear by mid-morning.</div></div>
        </details>` : '';
    return `<li class="ed-item"${lang}>
        <a class="ed-title" href="${escapeHTML(it.link)}" target="_blank" rel="noopener noreferrer">${escapeHTML(it.title)}</a>
        ${it.intro ? `<p class="ed-intro">${escapeHTML(it.intro)}</p>` : ''}
        <div class="ed-meta">${when ? `<span class="ed-date">${escapeHTML(when)}</span>` : ''}
            <div class="ed-actions">
                ${src.reader && edIsAdmin
                    ? `<button type="button" class="ed-btn ed-btn-primary" onclick="openEdReader(this.dataset.link)" data-link="${escapeHTML(it.link)}">Read here</button><a class="ed-btn" href="${escapeHTML(it.link)}" target="_blank" rel="noopener noreferrer">Open on site ↗</a>`
                    : `<a class="ed-btn ed-btn-primary" href="${escapeHTML(it.link)}" target="_blank" rel="noopener noreferrer">Read Full Article ↗</a>`}${summary}
            </div>
        </div>
    </li>`;
}

// Only one Free Summary menu open at a time; tap outside closes it.
document.addEventListener('click', (e) => {
    document.querySelectorAll('details.ed-summary[open]').forEach(d => { if (!d.contains(e.target) || e.target.closest('.ed-menu a')) d.open = false; });
});
// "Read here": the full article in Hisab's reader. Fetched on request from the server; never saved.
let edReaderReq = 0;
async function openEdReader(link) {
    const el = document.getElementById('ed-reader'); if (!el || !link) return;
    const req = ++edReaderReq;
    const body = document.getElementById('ed-reader-body');
    document.getElementById('ed-reader-title').textContent = '';
    document.getElementById('ed-reader-meta').textContent = 'Loading…';
    const site = document.getElementById('ed-reader-site'); site.href = link;
    body.innerHTML = '<div class="wk-skel"></div><div class="wk-skel"></div>';
    el.hidden = false; document.body.classList.add('modal-open');
    document.getElementById('ed-reader-close')?.focus({ preventScroll: true });
    try {
        const r = await fetch('/api/editorials?read=' + encodeURIComponent(link), { headers: await edAuthHeaders() });
        const j = await r.json().catch(() => ({ ok: false, error: 'HTTP ' + r.status }));
        if (req !== edReaderReq) return;
        if (!j.ok) throw new Error(j.error || 'Couldn’t load the article');
        document.getElementById('ed-reader-title').textContent = j.title;
        document.getElementById('ed-reader-meta').textContent = [j.source, j.pubDate ? edFmtTime(j.pubDate) : ''].filter(Boolean).join(' · ');
        body.innerHTML = (j.paragraphs || []).map(p => `<p>${escapeHTML(p)}</p>`).join('');
        body.scrollTop = 0; el.querySelector('.ed-reader-scroll').scrollTop = 0;
    } catch (e) {
        if (req !== edReaderReq) return;
        document.getElementById('ed-reader-meta').textContent = '';
        body.innerHTML = `<div class="empty-state">${escapeHTML(e.message || 'Couldn’t load the article')}<br><a href="${escapeHTML(link)}" target="_blank" rel="noopener noreferrer">Open it on the site ↗</a></div>`;
    }
}
function closeEdReader() {
    const el = document.getElementById('ed-reader'); if (!el || el.hidden) return;
    edReaderReq++; el.hidden = true; document.body.classList.remove('modal-open');
}
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeEdReader(); });
window.openEdReader = openEdReader;
window.closeEdReader = closeEdReader;
window.loadEditorials = loadEditorials;
window.shiftEditorialsDate = shiftEditorialsDate;
window.refreshEditorials = refreshEditorials;

function refreshNotifButtons() {
    const btn = document.getElementById('btn-notifications');
    const push = document.getElementById('btn-enable-push');
    const supported = 'Notification' in window;
    const granted = supported && Notification.permission === 'granted';
    if (btn) btn.classList.toggle('enabled', granted);
    if (push) {
        push.disabled = !supported || Notification.permission === 'denied' || (granted && (localStorage.getItem('hisab_push_active') === '1' || !pushConfigured() || !currentUser));
        push.innerHTML = !supported ? 'Not supported on this browser'
            : granted ? (localStorage.getItem('hisab_push_active') === '1' ? `${svgIcon('check', 'icon icon-sm')}On · works when app is closed` : (pushConfigured() && currentUser ? `${svgIcon('bell', 'icon icon-sm')}Turn on background reminders` : `${svgIcon('check', 'icon icon-sm')}On · while Hisab is open`))
            : Notification.permission === 'denied' ? 'Blocked — allow in browser settings'
            : `${svgIcon('bell', 'icon icon-sm')}Enable notifications`;
    }
}
function initNotifications() { refreshNotifButtons(); }
function toggleNotifications() {
    if (!('Notification' in window)) return showToast('Notifications are not supported here', '⚠️');
    if (Notification.permission === 'granted') { refreshNotifButtons(); registerPushToken(false); return; }
    Notification.requestPermission().then(p => {
        refreshNotifButtons();
        if (p === 'granted') {
            showToast('Reminders enabled', '🔔');
            sendAppNotification('Hisab reminders are on', { body: 'You will be notified at each task\'s reminder time.' });
            registerPushToken(true);
        }
    });
}
let modalZ = 200;
function openModal(id) { const el = document.getElementById(id); if (!el) return; if (id !== 'confirm-sheet') el.style.zIndex = String(++modalZ); el.style.display = 'flex'; }
function closeModal(id) { const el = document.getElementById(id); if (el) el.style.display = 'none'; }

function render() { renderTasks(); renderHabits(); renderDeen(); renderBudget(); renderBacklog(); if (document.getElementById('tab-dashboard')?.classList.contains('active')) updateDashboard(); else renderTodayAgenda(); updateNavBadges(); renderDeenExtras(); renderSavingsGoal(); renderBackupNudge(); if (document.getElementById('tab-compact')?.classList.contains('active')) renderCompact(); }

// Exports
window.deductFromSurplus = deductFromSurplus; window.openModal = openModal; window.closeModal = closeModal;

// ==========================================
// TOAST NOTIFICATION HELPER
// ==========================================
function showToast(msg, icon = '✨', tone = '') {
    const toast = document.getElementById('app-toast');
    if (!toast) return;
    toast.dataset.tone = tone;
    toast.innerHTML = `<span>${icon}</span><span>${escapeHTML(msg)}</span>`;
    toast.style.transform = 'translateX(-50%) translateY(0)';
    clearTimeout(window._toastTimeout);
    window._toastTimeout = setTimeout(() => {
        toast.style.transform = 'translateX(-50%) translateY(-140px)';
    }, 3200);
}

// ==========================================
// OPTION 1: NATIVE WEB SHARE TARGET HANDLER
// ==========================================
function handleIncomingShare() {
    const urlParams = new URLSearchParams(window.location.search);
    const shareTitle = urlParams.get('share_title') || urlParams.get('title') || '';
    const shareText = urlParams.get('share_text') || urlParams.get('text') || '';
    const shareUrl = urlParams.get('share_url') || urlParams.get('url') || '';

    if (!shareTitle && !shareText && !shareUrl) return;

    let targetUrl = shareUrl;
    if (!targetUrl) {
        const urlMatch = shareText.match(/(https?:\/\/[^\s]+)/);
        if (urlMatch) targetUrl = urlMatch[1];
    }

    if (!targetUrl && !shareTitle && !shareText) return;

    // Check for YouTube video / shorts
    const ytMatch = targetUrl ? targetUrl.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=|shorts\/))([\w-]{11})/) : null;
    let cleanTitle = shareTitle || shareText || 'Shared Item';
    if (targetUrl) {
        cleanTitle = cleanTitle.replace(targetUrl, '').trim();
    }
    // Clean YouTube app share text wrapper
    cleanTitle = cleanTitle.replace(/^Watch\s*["“]?/i, '').replace(/["”]?\s*on\s*YouTube$/i, '').trim();
    if (!cleanTitle && ytMatch) cleanTitle = 'YouTube Video';

    let finalLink = targetUrl || '';
    let coverUrl = '';
    const vidId = ytMatch ? ytMatch[1] : null;

    if (vidId) {
        finalLink = `https://www.youtube.com/watch?v=${vidId}`;
        coverUrl = `https://img.youtube.com/vi/${vidId}/hqdefault.jpg`;
    }

    const newItem = {
        id: Date.now().toString(),
        title: cleanTitle || 'Shared Video',
        link: finalLink,
        imageUrl: coverUrl,
        type: ytMatch ? 'video' : 'article',
        notes: 'Saved via YouTube Share to Hisab',
        addedAt: Date.now(),
        completed: false
    };

    // Check duplicate by canonical link or video ID
    const exists = finalLink && backlogData.some(b => b.link === finalLink || (vidId && b.link && b.link.includes(vidId)));
    if (!exists) {
        backlogData.unshift(newItem);
        localStorage.setItem('hisab_backlog', JSON.stringify(backlogData));
        
        let newLog = { 
            id: Date.now().toString(), 
            taskId: 'backlog-' + Date.now(), 
            category: 'backlog', 
            taskType: newItem.type, 
            timestamp: Date.now(), 
            title: newItem.title, 
            actionType: 'add_backlog', 
            amount: 1 
        };
        activityHistory.push(newLog);
        syncToGoogleSheets(newLog);
        saveData();

        // If title is generic or missing, fetch real YouTube title in background
        if (vidId && (!cleanTitle || cleanTitle === 'YouTube Video')) {
            fetch(`https://noembed.com/embed?url=https://www.youtube.com/watch?v=${vidId}`)
                .then(r => r.json())
                .then(d => {
                    if (d && d.title) {
                        newItem.title = d.title;
                        const idx = backlogData.findIndex(b => b.id === newItem.id);
                        if (idx !== -1) {
                            backlogData[idx].title = d.title;
                            saveDataLocallyOnly();
                            renderBacklog();
                        }
                    }
                }).catch(() => {});
        }
    }

    // Switch to Saved tab immediately
    localStorage.setItem('hisab_active_tab', 'backlog');
    const backlogNav = document.getElementById('nav-backlog');
    switchTab('backlog', backlogNav);
    renderBacklog();
    triggerHaptic(50);

    // Re-assert Saved tab after initial cloud sync arrives to avoid being overwritten
    setTimeout(() => {
        const navEl = document.getElementById('nav-backlog');
        switchTab('backlog', navEl);
        renderBacklog();
    }, 600);

    setTimeout(() => {
        showToast(exists ? `Already in Library: "${cleanTitle}"` : `Saved to Library: "${cleanTitle}"`, exists ? 'ℹ️' : '🎬');
    }, 400);

    // Clean URL query params so browser reload doesn't re-trigger
    window.history.replaceState({}, document.title, window.location.pathname);
}

// ==========================================
// OPTION 2: YOUTUBE PLAYLIST SYNC ENGINE
// ==========================================
function openYouTubePlaylistModal() {
    const savedPlaylist = localStorage.getItem('hisab_yt_playlist') || '';
    const savedKey = localStorage.getItem('hisab_yt_api_key') || '';
    const input = document.getElementById('yt-playlist-input');
    const keyInput = document.getElementById('yt-api-key-input');
    if (input) input.value = savedPlaylist;
    if (keyInput) keyInput.value = savedKey;
    const status = document.getElementById('yt-sync-status');
    if (status) status.innerHTML = '';
    openModal('yt-playlist-modal');
}

function saveYouTubePlaylistConfig() {
    const input = document.getElementById('yt-playlist-input');
    const keyInput = document.getElementById('yt-api-key-input');
    if (!input) return;
    const val = input.value.trim();
    const keyVal = keyInput ? keyInput.value.trim() : '';
    setSetting('ytPlaylist', val);
    localStorage.setItem('hisab_yt_api_key', keyVal);
    const status = document.getElementById('yt-sync-status');
    if (status) status.innerHTML = `<span style="color:var(--success);">✅ Settings saved!</span>`;
    triggerHaptic(20);
}

async function syncYouTubePlaylist() {
    const input = document.getElementById('yt-playlist-input');
    const keyInput = document.getElementById('yt-api-key-input');
    let playlistVal = (input ? input.value.trim() : '') || localStorage.getItem('hisab_yt_playlist') || '';
    const apiKey = (keyInput ? keyInput.value.trim() : '') || localStorage.getItem('hisab_yt_api_key') || '';
    const status = document.getElementById('yt-sync-status');
    const syncBtn = document.getElementById('btn-sync-yt-now');

    if (!playlistVal) {
        openYouTubePlaylistModal();
        if (status) status.innerHTML = `<span style="color:var(--danger);">⚠️ Please enter your Playlist link or ID first!</span>`;
        return;
    }

    localStorage.setItem('hisab_yt_playlist', playlistVal);
    if (apiKey) localStorage.setItem('hisab_yt_api_key', apiKey);

    // Extract playlist ID if full URL passed
    let playlistId = playlistVal;
    const listMatch = playlistVal.match(/[?&]list=([^#&?]+)/);
    if (listMatch) playlistId = listMatch[1];

    if (syncBtn) {
        syncBtn.disabled = true;
        syncBtn.innerText = '⏳ Syncing...';
    }
    if (status) status.innerHTML = `<span style="color:var(--text-muted);">Fetching videos from YouTube...</span>`;

    try {
        let videos = [];

        // Strategy 1: Google API Key provided
        if (apiKey) {
            const apiUrl = `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&maxResults=50&playlistId=${encodeURIComponent(playlistId)}&key=${encodeURIComponent(apiKey)}`;
            const res = await fetch(apiUrl);
            if (!res.ok) throw new Error(`YouTube API error (${res.status})`);
            const data = await res.json();
            if (data.items) {
                videos = data.items.map(item => {
                    const snippet = item.snippet || {};
                    const vidId = snippet.resourceId ? snippet.resourceId.videoId : null;
                    return {
                        id: vidId,
                        title: snippet.title || 'YouTube Video',
                        link: vidId ? `https://www.youtube.com/watch?v=${vidId}` : '',
                        imageUrl: vidId ? `https://img.youtube.com/vi/${vidId}/hqdefault.jpg` : ''
                    };
                }).filter(v => v.id && v.link);
            }
        } else {
            // Strategy 2: Call Vercel serverless function /api/youtube-sync
            const apiEndpoint = `/api/youtube-sync?playlistId=${encodeURIComponent(playlistId)}`;
            const res = await fetch(apiEndpoint);
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.error || `Failed to fetch playlist (${res.status})`);
            }
            videos = data.videos || [];
        }

        if (!videos || videos.length === 0) {
            if (status) status.innerHTML = `<span style="color:var(--warning);">No videos found in this playlist. Ensure it's Public or Unlisted.</span>`;
            return;
        }

        // Merge new videos into backlogData without duplicates
        let addedCount = 0;
        videos.forEach(v => {
            const alreadyExists = backlogData.some(b => b.link === v.link || (b.title === v.title && b.type === 'video'));
            if (!alreadyExists) {
                backlogData.unshift({
                    id: Date.now().toString() + '_' + Math.random().toString(36).substr(2, 4),
                    title: v.title,
                    link: v.link,
                    imageUrl: v.imageUrl,
                    type: 'video',
                    notes: 'Synced from YouTube Playlist',
                    addedAt: Date.now(),
                    completed: false
                });
                addedCount++;
            }
        });

        if (addedCount > 0) {
            saveData();
            renderBacklog();
            triggerHaptic(40);
            showToast(`Added ${addedCount} new YouTube video(s)!`, '🎉');
            if (status) status.innerHTML = `<span style="color:var(--success); font-weight:700;">🎉 Added ${addedCount} new video(s)!</span>`;
            setTimeout(() => closeModal('yt-playlist-modal'), 1200);
        } else {
            showToast('Library is up to date! (No new videos)', '✅');
            if (status) status.innerHTML = `<span style="color:var(--success);">✅ Playlist is up to date! (No new videos)</span>`;
        }
    } catch (err) {
        console.error('Playlist sync failed:', err);
        if (status) status.innerHTML = `<span style="color:var(--danger);">❌ Error: ${err.message || 'Sync failed'}</span>`;
    } finally {
        if (syncBtn) {
            syncBtn.disabled = false;
            syncBtn.innerText = '🔄 Sync Now';
        }
    }
}

window.openNavDrawer = openNavDrawer;
window.closeNavDrawer = closeNavDrawer;
window.toggleAnalyticsView = toggleAnalyticsView;
window.showToast = showToast;
window.handleIncomingShare = handleIncomingShare;
window.openYouTubePlaylistModal = openYouTubePlaylistModal;
window.saveYouTubePlaylistConfig = saveYouTubePlaylistConfig;
window.syncYouTubePlaylist = syncYouTubePlaylist;
window.loginWithGoogle = loginWithGoogle; window.logout = logout; window.manualCloudSync = manualCloudSync; window.switchTab = switchTab;
window.fullSwitchTab = switchTab; 
window.saveTask = saveTask; window.editTask = editTask; window.cancelEdit = cancelEdit; window.deleteTask = deleteTask; window.logProgress = logProgress; window.markMissed = markMissed;
window.openTask30DayModal = openTask30DayModal; window.fulfillMissedTaskDay = fulfillMissedTaskDay; window.undoTaskDayLogs = undoTaskDayLogs; window.markTaskMissedOnDate = markTaskMissedOnDate;
window.openHabit30DayModal = openHabit30DayModal; window.logHabitOnDate = logHabitOnDate; window.undoHabitDayLog = undoHabitDayLog;
window.undoAction = undoAction; window.openHistory = openHistory; window.closeHistory = closeHistory; window.filterHistory = filterHistory;
window.exportDataBackup = exportDataBackup; window.importDataBackup = importDataBackup;
window.payDonation = payDonation; 
window.addGoodHabit = addGoodHabit; window.editGoodHabit = editGoodHabit; window.cancelEditGoodHabit = cancelEditGoodHabit; window.logGoodHabit = logGoodHabit; window.deleteGoodHabit = deleteGoodHabit; 
window.addBadHabit = addBadHabit; window.editBadHabit = editBadHabit; window.cancelEditBadHabit = cancelEditBadHabit; window.logBadHabit = logBadHabit; window.deleteBadHabit = deleteBadHabit;
window.logSwalathDirect = logSwalathDirect; window.logHizbDirect = logHizbDirect;
Object.assign(window, { resetSwalathCounter, resetHizbCounter, resetDhikrProgress });
window.addDhikr = addDhikr; window.logDhikr = logDhikr; window.deleteDhikr = deleteDhikr; window.addJuzIntention = addJuzIntention; window.completeJuz = completeJuz; window.editJuz = editJuz; window.deleteJuz = deleteJuz; window.updateQada = updateQada; window.calculateZakat = calculateZakat;
Object.assign(window, { debtSrcChanged, debtForOtherChanged, toggleLimitForm, setDeenView, quickDeen, openLogEdit, saveLogEdit, undoFromLogEdit, openRepayEdit, saveRepayEdit });
window.setBudgetLimit = setBudgetLimit; window.addExpense = addExpense; window.deleteExpense = deleteExpense; window.addDebt = addDebt; window.deleteDebt = deleteDebt; window.repayDebt = repayDebt; window.pickContact = pickContact;
Object.assign(window, { openDebtModal, setDebtType, debtNameTyped, openPersonPay, fillPersonPayFull, savePersonPay, openPersonEdit, savePersonEdit, remindPerson, setPeopleFilter, togglePerson, renderPeople, openContactChooser, renderContactChooser, chooseContact, pickPhoneContact, loadGoogleContacts, setBudgetView, shiftExpenseMonth, openZakatInBudget, openAssetModal, assetCatChanged, setAssetMode, saveAsset, deleteAsset, openZakatPay, saveZakatPay, deleteZakatPay, renderBudget, openExpenseModal, openIncomeModal, saveIncome, deleteIncome, deleteRecurringIncome, setTxFilter, renderTransactions, hijriHint, hpFromGreg, hpFromHijri, openAccountModal, saveAccount, addOpeningPart, deleteOpening, deleteAccount, openCorrection, corrTyped, saveCorrection, setZakatSetting, setTodaySilver, resetZakatStart, ensurePrices, zpayForChanged, openMonthlyReport, reportShift });
window.addBacklogItem = addBacklogItem; window.editBacklogItem = editBacklogItem; window.cancelEditBacklogItem = cancelEditBacklogItem; window.toggleBacklogStatus = toggleBacklogStatus; window.deleteBacklogItem = deleteBacklogItem; window.renderBacklog = renderBacklog; window.renderTasks = renderTasks; window.toggleNotifications = toggleNotifications; window.autoFetchThumbnail = autoFetchThumbnail;
window.showConfirmSheet = showConfirmSheet; window.closeConfirmSheet = closeConfirmSheet;
window.toggleTaskTag = toggleTaskTag; window.resetTagSelector = resetTagSelector; window.renderTaskTags = renderTaskTags;
window.toggleActiveDaysSelector = toggleActiveDaysSelector; window.getActiveDays = getActiveDays; window.setActiveDays = setActiveDays;
window.archiveTask = archiveTask; window.unarchiveTask = unarchiveTask; window.openArchive = openArchive;
window.computeHabitStreak = computeHabitStreak;
window.renderHeatmap = renderHeatmap; window.createProgressRing = createProgressRing;
window.loadPrayerTimes = loadPrayerTimes; window.renderPrayerTimes = renderPrayerTimes;
window.addToGoogleCalendar = addToGoogleCalendar;
window.openPomodoroTimer = openPomodoroTimer; window.closePomodoroTimer = closePomodoroTimer; window.togglePomodoroTimer = togglePomodoroTimer; window.resetPomodoroTimer = resetPomodoroTimer;
window.renderJournal = renderJournal; window.journalNavigateDay = journalNavigateDay; window.journalAutoSave = journalAutoSave;
window.openShareModal = openShareModal; window.generateShareCard = generateShareCard; window.downloadShareCard = downloadShareCard;
window.saveWeeklyGoal = saveWeeklyGoal; window.updateWeeklyGoalBanner = updateWeeklyGoalBanner; window.checkWeeklyGoalPrompt = checkWeeklyGoalPrompt;
window.openNotifSettings = openNotifSettings; window.saveEveningNotifTime = saveEveningNotifTime; window.saveDaySummarySettings = saveDaySummarySettings; window.openSwalathSheet = openSwalathSheet; window.swSheetGeneral = swSheetGeneral; window.swSheetDhikr = swSheetDhikr; window.swSheetOther = swSheetOther; window.hijriMoonSighted = hijriMoonSighted; window.hijriNotSighted = hijriNotSighted; window.hijriShiftToday = hijriShiftToday; window.openHijriFromToday = openHijriFromToday; window.saveHijriMonthStart = saveHijriMonthStart; window.clearHijriMonthStart = clearHijriMonthStart; window.hjMonthPicked = hjMonthPicked; window.previewDaySummary = previewDaySummary; window.syncSummaryRows = syncSummaryRows; window.updateNavBadges = updateNavBadges;
window.promptPWAInstall = promptPWAInstall;
window.triggerHaptic = triggerHaptic;
window.sendAppNotification = sendAppNotification;
window.playAlarmChime = playAlarmChime;

// =====================================================================
// v2.1 FEATURES: settings sync · prayer anchors · background push ·
// snooze · quick add · checklists · bills · category limits · weekly report
// (state below uses `var` so it is ready before the first render)
// =====================================================================

// ---------- Settings that follow you across devices ----------
var SETTING_KEYS = { themeMode: 'hisab_theme_mode', eveningTime: 'hisab_evening_notif_time', eveningOn: 'hisab_evening_notif_on', morningTime: 'hisab_morning_notif_time', morningOn: 'hisab_morning_notif_on', ytPlaylist: 'hisab_yt_playlist' };
function getSetting(name, fallback = '') { return localStorage.getItem(SETTING_KEYS[name]) || fallback; }
function setSetting(name, value) {
    localStorage.setItem(SETTING_KEYS[name], value);
    localStorage.setItem('hisab_settings_updated', String(Date.now()));
    saveData();
}
function collectSettings() {
    const out = { updatedAt: Number(localStorage.getItem('hisab_settings_updated') || 0) };
    for (const [k, ls] of Object.entries(SETTING_KEYS)) { const v = localStorage.getItem(ls); if (v) out[k] = v; }
    return out;
}
function applyCloudSettings(st) {
    if (!st || !st.updatedAt) return;
    const local = Number(localStorage.getItem('hisab_settings_updated') || 0);
    if (st.updatedAt <= local) return;
    for (const [k, ls] of Object.entries(SETTING_KEYS)) if (st[k]) localStorage.setItem(ls, st[k]);
    localStorage.setItem('hisab_settings_updated', String(st.updatedAt));
    if (st.themeMode && typeof window.applyThemeMode === 'function') window.applyThemeMode(st.themeMode);
}
function setThemeMode(mode) { window.applyThemeMode(mode); setSetting('themeMode', mode); }
window.setThemeMode = setThemeMode;
window.getSetting = getSetting;

// ---------- Prayer times (cached daily, refreshed silently from saved location) ----------
function getTodayPrayerTimings() {
    const c = JSON.parse(localStorage.getItem('hisab_prayer_times') || 'null');
    return (c && c.date === toDateKey(Date.now())) ? c.timings : null;
}
async function ensurePrayerTimes(force = false) {
    if (!force && getTodayPrayerTimings()) return getTodayPrayerTimings();
    const loc = deenData.location;
    if (!loc || loc.lat == null) return null;
    try {
        const d = new Date();
        const dd = `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
        const resp = await fetch(`https://api.aladhan.com/v1/timings/${dd}?latitude=${loc.lat}&longitude=${loc.lng}&method=${loc.method || 2}`);
        const data = await resp.json();
        if (data.code === 200) {
            prayerTimesData = data.data.timings;
            localStorage.setItem('hisab_prayer_times', JSON.stringify({ timings: prayerTimesData, date: toDateKey(Date.now()) }));
            if (document.getElementById('tab-deen')?.classList.contains('active')) renderPrayerTimes();
            return prayerTimesData;
        }
    } catch (e) { /* offline */ }
    return null;
}
window.ensurePrayerTimes = ensurePrayerTimes;

function effectiveReminderLabel(task) {
    if (task.prayerAnchor && task.prayerAnchor.prayer) {
        const m = Core.reminderMinute(task, getTodayPrayerTimings());
        return `${Core.describeAnchor(task.prayerAnchor)}${m != null ? ' · ' + Core.minToHm(m) : ''}`;
    }
    return task.reminderTime || '';
}

function onReminderPrayerChange() {
    const sel = document.getElementById('task-reminder-prayer');
    const time = document.getElementById('task-reminder-time');
    const off = document.getElementById('task-prayer-offset-wrap');
    const anchored = sel && sel.value;
    if (time) { time.disabled = !!anchored; time.style.opacity = anchored ? .5 : 1; }
    if (off) off.style.display = anchored ? 'block' : 'none';
    if (anchored && !deenData.location) {
        const hint = document.getElementById('task-prayer-hint');
        if (hint) hint.innerHTML = 'Set your location once in <b>Deen → Prayer times</b> so Hisab knows the times.';
    } else {
        const hint = document.getElementById('task-prayer-hint'); if (hint) hint.innerHTML = '';
    }
}
window.onReminderPrayerChange = onReminderPrayerChange;
function readPrayerAnchorFromForm() {
    const v = document.getElementById('task-reminder-prayer')?.value || '';
    if (!v) return null;
    const [dir, prayer] = v.split(':');
    const mins = Math.abs(parseInt(document.getElementById('task-prayer-offset')?.value || '0', 10) || 0);
    return { prayer, offset: dir === 'before' ? -mins : mins };
}
function writePrayerAnchorToForm(anchor) {
    const sel = document.getElementById('task-reminder-prayer');
    const off = document.getElementById('task-prayer-offset');
    if (sel) sel.value = anchor ? `${anchor.offset < 0 ? 'before' : 'after'}:${anchor.prayer}` : '';
    if (off) off.value = anchor ? Math.abs(anchor.offset || 0) : 10;
    onReminderPrayerChange();
}

// ---------- Background push (Firebase Cloud Messaging) ----------
function pushConfigured() { return !!(FCM_VAPID_KEY && firebaseConfig.messagingSenderId && firebaseConfig.appId); }
async function registerPushToken(silent = true) {
    if (!pushConfigured()) { if (!silent) showToast('Background push is not configured yet (see setup guide)', 'ℹ️'); return false; }
    if (!currentUser) { if (!silent) showToast('Sign in first to get reminders when the app is closed', '🔐'); return false; }
    if (!('Notification' in window) || Notification.permission !== 'granted') return false;
    try {
        const { getMessaging, getToken, isSupported } = await import("https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging.js");
        if (!(await isSupported())) { if (!silent) showToast('This browser does not support background push', '⚠️'); return false; }
        const reg = await navigator.serviceWorker.ready;
        const token = await getToken(getMessaging(app), { vapidKey: FCM_VAPID_KEY, serviceWorkerRegistration: reg });
        if (!token) return false;
        await setDoc(doc(db, 'pushTokens', currentUser.uid), {
            tokens: { [token.slice(-40)]: { token, ua: navigator.userAgent.slice(0, 120), updatedAt: Date.now() } },
            tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata',
            updatedAt: Date.now()
        }, { merge: true });
        localStorage.setItem('hisab_push_active', '1');
        refreshNotifButtons();
        if (!silent) showToast('Reminders will arrive even when Hisab is closed', '🔔');
        return true;
    } catch (e) {
        console.warn('Push registration failed', e);
        localStorage.removeItem('hisab_push_active');
        if (!silent) showToast('Could not enable background push: ' + (e.message || e), '⚠️');
        return false;
    }
}
window.registerPushToken = registerPushToken;

// ---------- Snooze & notification actions ----------
function snoozeTask(id, minutes) {
    const t = tasks.find(x => x.id === id); if (!t) return;
    let until;
    if (minutes === 'tomorrow') {
        const d = new Date(); d.setDate(d.getDate() + 1);
        const m = Core.reminderMinute(t, getTodayPrayerTimings()) ?? 9 * 60;
        d.setHours(Math.floor(m / 60), m % 60, 0, 0); until = d.getTime();
    } else until = Date.now() + Number(minutes) * 60000;
    t.snoozedUntil = until; t.snoozeFired = null;
    saveData(); render();
    showToast(`Snoozed until ${new Date(until).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}${minutes === 'tomorrow' ? ' tomorrow' : ''}`, '😴');
}
window.snoozeTask = snoozeTask;

function handleNotifAction(msg) {
    if (!msg) return;
    const { action, taskId, billId } = msg;
    if (taskId && action === 'done') { quickCompleteTask(taskId); switchTab('dashboard'); }
    else if (taskId && action === 'snooze10') snoozeTask(taskId, 10);
    else if (taskId && action === 'snooze60') snoozeTask(taskId, 60);
    else if (billId && action === 'billpaid') markBillPaid(billId);
    else if (msg.kind === 'report') openWeeklyReport(0);
    else if (msg.kind === 'mreport') { switchTab('budget'); openMonthlyReport(-1); }
    else if (msg.kind === 'zakat') { switchTab('budget'); setBudgetView('zakat'); }
    else if (msg.kind === 'debt') { switchTab('budget'); setBudgetView('people'); }
    else if (taskId) { switchTab('tasks'); setTimeout(() => toggleTaskSlider(taskId), 200); }
}
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.type === 'hisab-notif') handleNotifAction(e.data); });
}
(function handleLaunchAction() {
    const q = new URLSearchParams(location.search);
    if (!q.get('na')) return;
    const msg = { action: q.get('na'), taskId: q.get('task') || null, billId: q.get('bill') || null, kind: q.get('kind') || null };
    history.replaceState({ tab: 'dashboard' }, '', location.pathname + '#dashboard');
    setTimeout(() => handleNotifAction(msg), 900);
})();

// ---------- Home-screen shortcuts (long-press the Hisab icon) ----------
// manifest.json shortcuts open /?do=expense | swalath | task (Compact uses #compact).
function openSwalathSheet() {
    let m = document.getElementById('swalath-sheet');
    if (!m) {
        m = document.createElement('div');
        m.id = 'swalath-sheet'; m.className = 'modal-overlay';
        m.onclick = e => { if (e.target === m) closeModal('swalath-sheet'); };
        m.innerHTML = '<div class="modal-content" style="max-width:420px;"><div class="modal-head"><h2>Log Swalath</h2><button class="btn-icon" onclick="closeModal(\'swalath-sheet\')" aria-label="Close"><svg class="icon"><use href="#i-x"/></svg></button></div><div id="swalath-sheet-body"></div></div>';
        document.body.appendChild(m);
    }
    renderSwalathSheet();
    openModal('swalath-sheet');
}
function renderSwalathSheet() {
    const box = document.getElementById('swalath-sheet-body'); if (!box) return;
    const todayKey = toDateKey(Date.now());
    const done = (dailyDeenMap()[todayKey] || {}).swalath || 0;
    const goal = Number(((extraData || {}).goals || {}).swalath) || 0;
    const chips = (fn) => [100, 313, 1000].map(n => `<button class="btn-sm btn-soft" onclick="${fn}(${n})">+${n}</button>`).join('');
    const commits = (deenData.dhikr || []).map((d, i) => ({ d, i })).filter(x => x.d && !x.d.completed && SWALATH_RE.test(x.d.name || ''));
    box.innerHTML = `
        <div class="sw-today"><b>${done.toLocaleString('en-IN')}</b>${goal ? ` / ${goal.toLocaleString('en-IN')}` : ''} today${goal && done >= goal ? ' ✓' : ''}</div>
        <div class="sw-row"><span class="sw-l">Swalath</span><div class="ql-chips">${chips('swSheetGeneral')}</div></div>
        ${commits.map(({ d, i }) => `<div class="sw-row"><span class="sw-l" dir="auto">${escapeHTML(d.intention || d.name)}<small>${(d.current || 0).toLocaleString('en-IN')} / ${(d.target || 0).toLocaleString('en-IN')}</small></span><div class="ql-chips">${[100, 313, 1000].map(n => `<button class="btn-sm btn-soft" onclick="swSheetDhikr(${i}, ${n})">+${n}</button>`).join('')}</div></div>`).join('')}
        <div class="inline-form" style="margin-top:12px;"><input type="number" id="sw-sheet-n" inputmode="numeric" min="1" placeholder="Other amount" onkeydown="if(event.key==='Enter') swSheetOther()"><button onclick="swSheetOther()">Log</button></div>`;
}
function swSheetGeneral(n) { quickDeen('swalath', n); closeModal('swalath-sheet'); }
function swSheetDhikr(i, n) {
    const d = (deenData.dhikr || [])[i]; if (!d) return;
    logDhikrAmount(i, n);
    showToast(`+${n} for ${d.intention || d.name}`, '📿');
    closeModal('swalath-sheet');
}
function swSheetOther() {
    const n = parseInt(document.getElementById('sw-sheet-n')?.value, 10);
    if (!(n > 0)) { showToast('Type how many', '⚠️'); return; }
    swSheetGeneral(n);
}
function runShortcut(what) {
    if (what === 'expense') { switchTab('budget'); openExpenseModal(); }
    else if (what === 'swalath') { switchTab('deen'); openSwalathSheet(); }
    else if (what === 'task') {
        switchTab('tasks');
        setTimeout(() => { const el = document.getElementById('qa-tasks'); if (el) { el.scrollIntoView({ block: 'center' }); el.focus(); } }, 150);
    }
}
(function handleShortcutLaunch() {
    const q = new URLSearchParams(location.search);
    const what = q.get('do');
    if (!what) return;
    history.replaceState({ tab: what === 'expense' ? 'budget' : what === 'swalath' ? 'deen' : 'tasks' }, '', location.pathname + (what === 'expense' ? '#budget' : what === 'swalath' ? '#deen' : '#tasks'));
    // Wait until the app has drawn (and, when signed in, the cloud copy has arrived) so the sheet shows real numbers.
    let tries = 0;
    const go = () => {
        tries++;
        if (currentUser && !hasInitialCloudSync && tries < 20) { setTimeout(go, 300); return; }
        runShortcut(what);
    };
    setTimeout(go, 700);
})();

// ---------- Quick add ----------
function quickAddPreview(inputEl) {
    const prev = document.getElementById(inputEl.dataset.preview);
    if (!prev) return;
    const v = inputEl.value.trim();
    if (!v) { prev.innerHTML = ''; return; }
    const ctx = Core.ctxFromLocalDate();
    const p = Core.parseQuickAdd(v, ctx);
    prev.innerHTML = p.title
        ? `<span class="qa-title">${escapeHTML(p.title)}</span>` + Core.describeParsed(p, ctx).map(b => `<span class="qa-chip">${escapeHTML(b)}</span>`).join('')
        : '';
}
function quickAddKey(e, inputEl) {
    if (e.key === 'Enter') { e.preventDefault(); quickAddSubmit(inputEl.id); }
    if (e.key === 'Escape') { inputEl.value = ''; quickAddPreview(inputEl); }
}
function quickAddSubmit(inputId, openForm = false) {
    const el = document.getElementById(inputId); if (!el) return;
    const raw = el.value.trim();
    if (!raw) { el.focus(); return; }
    const p = Core.parseQuickAdd(raw, Core.ctxFromLocalDate());
    if (!p.title) { showToast('Add a task name', '✏️'); return; }
    if (openForm) {
        cancelEdit();
        document.getElementById('task-title').value = p.title;
        document.getElementById('task-type').value = p.activeDays ? 'daily-custom' : p.type;
        toggleActiveDaysSelector(); setActiveDays(p.activeDays || []);
        document.getElementById('task-base-target').value = p.baseTarget > 1 ? p.baseTarget : '';
        document.getElementById('task-due-date').value = p.dueDate || '';
        document.getElementById('task-reminder-time').value = p.reminderTime || '';
        document.getElementById('task-donation').value = p.donationPenalty || '';
        writePrayerAnchorToForm(p.prayerAnchor);
        resetTagSelector(p.tags);
        openModal('task-modal');
    } else {
        createTaskFromFields({ ...p, title: p.title });
        showToast(`Added: ${p.title}`, '✅');
    }
    el.value = ''; quickAddPreview(el);
}
function createTaskFromFields(f) {
    const creationTime = Date.now();
    const type = f.type || 'once';
    const baseTarget = f.baseTarget || 1;
    const totalYearlyTarget = getPeriodsLeft(type, creationTime) * baseTarget;
    tasks.push({
        id: creationTime.toString(), createdAt: creationTime, title: f.title, type,
        activeDays: f.activeDays && f.activeDays.length ? f.activeDays : null,
        dueDate: type === 'once' ? (f.dueDate || '') : '', tags: f.tags || [],
        baseTarget, totalYearlyTarget, currentTarget: totalYearlyTarget,
        reminderTime: f.prayerAnchor ? '' : (f.reminderTime || ''), prayerAnchor: f.prayerAnchor || null,
        donationPenalty: f.donationPenalty || 0, isMaxOnceDaily: false, missedCount: 0,
        sortOrder: tasks.filter(t => t.type === type).length, subtasks: [],
        penaltyCheckDate: new Date().toDateString(), lastEvaluatedDateKey: toDateKey(Date.now() - 86400000),
        isCompleted: false, legacyMigrated: true
    });
    if (f.prayerAnchor) ensurePrayerTimes();
    saveData(); render();
}
Object.assign(window, { quickAddPreview, quickAddKey, quickAddSubmit, handleNotifAction });

// ---------- Checklists (subtasks) ----------
function subtaskPeriodKey(task) { return Core.periodKey(task, Core.ctxFromLocalDate()); }
function subtaskState(task) {
    const list = task.subtasks || [];
    const pk = subtaskPeriodKey(task);
    const done = list.filter(s => s.doneKey === pk).length;
    return { list, pk, done, total: list.length };
}
function renderSubtasksHtml(task) {
    const { list, pk, done, total } = subtaskState(task);
    const items = list.map(s => `
        <div class="subtask ${s.doneKey === pk ? 'done' : ''}">
            <input type="checkbox" ${s.doneKey === pk ? 'checked' : ''} onchange="toggleSubtask('${task.id}', '${s.id}')" aria-label="Toggle">
            <span class="st-text">${escapeHTML(s.t)}</span>
            <button class="btn-icon st-del" onclick="deleteSubtask('${task.id}', '${s.id}')" aria-label="Remove">${svgIcon('x', 'icon icon-sm')}</button>
        </div>`).join('');
    return `<div class="tray-label">Checklist${total ? ` · ${done}/${total}${task.type !== 'once' ? ' ' + ({ daily: 'today', weekly: 'this week', monthly: 'this month' }[task.type] || '') : ''}` : ''}</div>
        <div class="subtasks">${items}
            <div class="subtask add"><input type="text" id="st-new-${task.id}" placeholder="Add a step and press Enter" onkeydown="if(event.key==='Enter'){event.preventDefault(); addSubtask('${task.id}')}"></div>
        </div>`;
}
function addSubtask(taskId) {
    const t = tasks.find(x => x.id === taskId); const el = document.getElementById(`st-new-${taskId}`);
    if (!t || !el || !el.value.trim()) return;
    t.subtasks = t.subtasks || [];
    t.subtasks.push({ id: Date.now().toString(36), t: el.value.trim(), doneKey: '' });
    saveData(); renderTasks(); reopenTray(taskId); setTimeout(() => document.getElementById(`st-new-${taskId}`)?.focus(), 30);
}
function toggleSubtask(taskId, sid) {
    const t = tasks.find(x => x.id === taskId); if (!t) return;
    const s = (t.subtasks || []).find(x => x.id === sid); if (!s) return;
    const pk = subtaskPeriodKey(t);
    s.doneKey = s.doneKey === pk ? '' : pk;
    const st = subtaskState(t);
    saveData();
    if (st.total > 0 && st.done === st.total && !getTaskStatus(t).isDone) {
        quickCompleteTask(taskId);  // finishing the checklist completes the task
    } else { renderTasks(); renderTodayAgenda(); reopenTray(taskId); }
}
function deleteSubtask(taskId, sid) {
    const t = tasks.find(x => x.id === taskId); if (!t) return;
    t.subtasks = (t.subtasks || []).filter(x => x.id !== sid);
    saveData(); renderTasks(); reopenTray(taskId);
}
function reopenTray(taskId) { document.getElementById('task-card-' + taskId)?.classList.add('slider-open'); }
Object.assign(window, { addSubtask, toggleSubtask, deleteSubtask });

// ---------- Recurring bills ----------
var BILL_CATS = { food: 'Food & dining', transport: 'Transport', shopping: 'Shopping', bills: 'Bills & utilities', health: 'Health', education: 'Education', entertainment: 'Entertainment', other: 'Other' };
function openBillModal(id = null) {
    const b = id ? (budgetData.bills || []).find(x => x.id === id) : null;
    document.getElementById('bill-id').value = b ? b.id : '';
    document.getElementById('bill-name').value = b ? b.name : '';
    document.getElementById('bill-amount').value = b ? b.amount : '';
    document.getElementById('bill-day').value = b ? b.dueDay : '';
    document.getElementById('bill-category').value = b ? (b.category || 'bills') : 'bills';
    document.getElementById('bill-remind').value = b ? (b.remindBefore ?? 2) : 2;
    document.getElementById('bill-modal-title').innerText = b ? 'Edit bill' : 'New recurring bill';
    openModal('bill-modal');
}
function saveBill() {
    const id = document.getElementById('bill-id').value;
    const name = document.getElementById('bill-name').value.trim();
    const amount = parseFloat(document.getElementById('bill-amount').value);
    const dueDay = parseInt(document.getElementById('bill-day').value, 10);
    const category = document.getElementById('bill-category').value;
    const remindBefore = Math.max(0, parseInt(document.getElementById('bill-remind').value, 10) || 0);
    if (!name || !(amount > 0) || !(dueDay >= 1 && dueDay <= 31)) { showToast('Enter a name, amount and due day (1–31)', '✏️'); return; }
    budgetData.bills = budgetData.bills || [];
    if (id) Object.assign(budgetData.bills.find(b => b.id === id) || {}, { name, amount, dueDay, category, remindBefore });
    else budgetData.bills.push({ id: Date.now().toString(), name, amount, dueDay, category, remindBefore, paid: {}, startKey: toDateKey(Date.now()) });
    closeModal('bill-modal'); saveData(); renderBudget(); renderTodayAgenda();
    showToast(id ? 'Bill updated' : 'Bill added', '💳');
}
function deleteBill(id) {
    showConfirmSheet('Delete this recurring bill? Past payments stay in your expenses.', { title: 'Delete bill', icon: '🗑️', okText: 'Delete', danger: true }).then(ok => {
        if (!ok) return;
        budgetData.bills = (budgetData.bills || []).filter(b => b.id !== id);
        saveData(); renderBudget(); renderTodayAgenda();
    });
}
function markBillPaid(id) {
    const b = (budgetData.bills || []).find(x => x.id === id); if (!b) return;
    const bs = Core.billStatus(b, Core.ctxFromLocalDate());
    if (bs.paid) return;
    const expenseId = Date.now().toString();
    budgetData.expenses.push({ id: expenseId, desc: b.name, amount: Number(b.amount), category: b.category || 'bills', date: Date.now(), billId: b.id });
    b.paid = b.paid || {}; b.paid[bs.monthKey] = expenseId;
    const log = { id: (Date.now() + 1).toString(), expenseId, taskId: 'bill-' + b.id, category: 'budget', timestamp: Date.now(), title: 'Bill paid: ' + b.name, actionType: 'expense', amount: Number(b.amount) };
    activityHistory.push(log); syncToGoogleSheets(log);
    saveData(); renderBudget(); renderTodayAgenda(); updateDashboard();
    showToast(`${b.name} marked paid · ₹${Number(b.amount).toLocaleString()} logged`, '✅');
    checkCategoryWarning(b.category || 'bills');
}
function undoBillPaid(id, monthKey) {
    const b = (budgetData.bills || []).find(x => x.id === id); if (!b || !b.paid || !b.paid[monthKey]) return;
    const expId = b.paid[monthKey];
    budgetData.expenses = budgetData.expenses.filter(e => e.id !== expId);
    activityHistory.filter(h => h.expenseId === expId).forEach(h => markDeleted(h.id));
    activityHistory = activityHistory.filter(h => h.expenseId !== expId);
    delete b.paid[monthKey];
    saveData(); renderBudget(); renderTodayAgenda();
}
function renderBills() {
    const box = document.getElementById('bills-list'); if (!box) return;
    const bills = budgetData.bills || [];
    if (!bills.length) { box.innerHTML = `<div class="muted" style="font-size:13.5px; padding:4px 2px;">Rent, phone, internet, EMIs — add them once and Hisab reminds you before each due date.</div>`; return; }
    const ctx = Core.ctxFromLocalDate();
    box.innerHTML = bills.map(b => ({ b, s: Core.billStatus(b, ctx) })).sort((x, y) => x.s.daysLeft - y.s.daysLeft).map(({ b, s }) => {
        const label = s.paidThisMonth && !s.inWindow ? `Paid this month · next ${Core.dueLabel(s.daysLeft).toLowerCase()}` : s.startsNext && !s.inWindow ? `Starts next month · ${Core.dueLabel(s.daysLeft).toLowerCase()}` : Core.dueLabel(s.daysLeft);
        const cls = s.overdue ? 'danger' : (s.inWindow ? 'donation' : (s.paidThisMonth ? 'done-badge' : ''));
        const curMonth = ctx.monthKey;
        return `<div class="bill-row">
            <div class="bill-main">
                <div class="bill-name">${escapeHTML(b.name)}</div>
                <div class="bill-meta">Every month on the ${b.dueDay}${['th', 'st', 'nd', 'rd'][(b.dueDay % 10 > 3 || [11, 12, 13].includes(b.dueDay % 100)) ? 0 : b.dueDay % 10]} · ${BILL_CATS[b.category] || 'Bills'}</div>
            </div>
            <div class="bill-right">
                <div class="num" style="font-weight:700;">₹${Number(b.amount).toLocaleString()}</div>
                <span class="badge ${cls}">${label}</span>
            </div>
            <div class="bill-actions">
                ${!s.paid && (s.inWindow || (!s.paidThisMonth && !s.startsNext)) ? `<button class="btn-sm" onclick="markBillPaid('${b.id}')">Mark paid</button>` : ''}
                ${s.paidThisMonth ? `<button class="btn-sm btn-ghost" onclick="undoBillPaid('${b.id}', '${curMonth}')">Undo</button>` : ''}
                <button class="btn-icon" onclick="openBillModal('${b.id}')" aria-label="Edit">${svgIcon('pen', 'icon icon-sm')}</button>
                <button class="btn-icon" onclick="deleteBill('${b.id}')" aria-label="Delete">${svgIcon('trash', 'icon icon-sm')}</button>
            </div>
        </div>`;
    }).join('');
}
function dueBillsForAgenda() {
    const ctx = Core.ctxFromLocalDate();
    return (budgetData.bills || []).map(b => ({ b, s: Core.billStatus(b, ctx) })).filter(x => x.s.inWindow);
}
Object.assign(window, { openBillModal, saveBill, deleteBill, markBillPaid, undoBillPaid });

// ---------- Category limits ----------
function monthCategoryTotals() {
    const now = new Date(); const totals = {};
    (budgetData.expenses || []).forEach(e => { const d = new Date(e.date); if (d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()) totals[e.category || 'other'] = (totals[e.category || 'other'] || 0) + (Number(e.amount) || 0); });
    return totals;
}
function openCategoryLimits() {
    const lim = budgetData.categoryLimits || {};
    document.getElementById('cat-limits-form').innerHTML = Object.entries(BILL_CATS).map(([k, label]) => `
        <div class="field-row" style="align-items:center; margin-bottom:8px;">
            <label for="cl-${k}" style="flex:1.2; font-size:14px; font-weight:600;">${label}</label>
            <input type="number" id="cl-${k}" value="${lim[k] || ''}" placeholder="No limit" inputmode="decimal" style="margin:0;">
        </div>`).join('');
    openModal('cat-limits-modal');
}
function saveCategoryLimits() {
    const lim = {};
    Object.keys(BILL_CATS).forEach(k => { const v = parseFloat(document.getElementById('cl-' + k)?.value); if (v > 0) lim[k] = v; });
    budgetData.categoryLimits = lim;
    closeModal('cat-limits-modal'); saveData(); renderBudget();
    showToast('Category limits saved', '🎯');
}
function checkCategoryWarning(cat) {
    const lim = (budgetData.categoryLimits || {})[cat]; if (!lim) return;
    const spent = monthCategoryTotals()[cat] || 0;
    const pct = spent / lim;
    const name = BILL_CATS[cat] || cat;
    if (pct >= 1) showToast(`${name}: over limit by ₹${(spent - lim).toLocaleString()}`, '🚨');
    else if (pct >= 0.8) showToast(`${name}: ${Math.round(pct * 100)}% of ₹${lim.toLocaleString()} used`, '⚠️');
}
function renderCategoryBreakdown(catConfig) {
    const el = document.getElementById('category-breakdown-list'); if (!el) return;
    const totals = monthCategoryTotals(); const lim = budgetData.categoryLimits || {};
    const keys = [...new Set([...Object.keys(totals), ...Object.keys(lim)])].sort((a, b) => (totals[b] || 0) - (totals[a] || 0));
    const head = `<div class="card-head"><h3>By category</h3><button class="btn-sm btn-ghost" onclick="openCategoryLimits()">${svgIcon('target', 'icon icon-sm')}Limits</button></div>`;
    if (!keys.length) { el.innerHTML = head + '<div class="muted" style="font-size:13.5px;">No expenses this month. Set limits per category to get warnings at 80%.</div>'; return; }
    el.innerHTML = head + keys.map(k => {
        const spent = totals[k] || 0, l = lim[k];
        const pct = l ? Math.min(100, Math.round(spent / l * 100)) : null;
        const color = pct == null ? (catConfig[k]?.color || 'var(--indigo)') : pct >= 100 ? 'var(--red)' : pct >= 80 ? 'var(--amber)' : 'var(--green)';
        return `<div class="cat-row">
            <div class="cat-top"><span><i style="background:${catConfig[k]?.color || '#888'}"></i>${BILL_CATS[k] || escapeHTML(k)}</span>
            <span class="num">₹${spent.toLocaleString()}${l ? `<span class="muted"> / ${l.toLocaleString()}</span>` : ''}</span></div>
            ${l ? `<div class="progress" style="margin:6px 0 0; height:6px;"><span style="width:${pct}%; background:${color}"></span></div>` : ''}
        </div>`;
    }).join('');
}
Object.assign(window, { openCategoryLimits, saveCategoryLimits });

// ---------- Weekly report ----------
function getWeeklyReport(weeksAgo = 0) {
    // Last 7 full days ending at the start of today (so on Sunday it covers Sun→Sat)
    const now = new Date();
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - weeksAgo * 7 * 86400000;
    const start = end - 7 * 86400000;
    const r = Core.weeklyReport({ tasks, history: activityHistory, budget: budgetData, journal: journalData, goodHabits }, start, end);
    let bestStreak = 0, bestStreakName = '';
    tasks.filter(t => t.type === 'daily').forEach(t => { const s = computeItemStreak(t.id, 'tasks').currentStreak; if (s > bestStreak) { bestStreak = s; bestStreakName = t.title; } });
    (goodHabits || []).forEach(h => { const s = computeHabitStreak(h.id, 'good').currentStreak; if (s > bestStreak) { bestStreak = s; bestStreakName = h.title; } });
    return { ...r, start, end, bestStreak, bestStreakName };
}
var reportWeeksAgo = 0;
function openWeeklyReport(weeksAgo = 0) {
    reportWeeksAgo = Math.max(0, weeksAgo);
    const r = getWeeklyReport(reportWeeksAgo);
    const fmt = ms => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
    const prev = getWeeklyReport(reportWeeksAgo + 1);
    const delta = (a, b) => (a == null || b == null) ? '' : (a === b ? '' : `<span class="${a > b ? 'up' : 'down'}">${a > b ? '▲' : '▼'} ${Math.abs(a - b)} pts vs the week before</span>`);
    document.getElementById('weekly-report-range').innerText = `${fmt(r.start)} – ${fmt(r.end - 1)}`;
    document.getElementById('weekly-report-body').innerHTML = `
        <div class="report-hero">
            <div class="report-rate">${r.rate != null ? r.rate + '%' : '—'}</div>
            <div><div style="font-weight:700;">Daily tasks completed</div><div class="muted" style="font-size:13px;">${r.hit} of ${r.slots} scheduled · ${delta(r.rate, prev.rate) || 'same as the week before'}</div></div>
        </div>
        <div class="grid-3" style="margin:14px 0;">
            <div class="stat-box"><div class="l">Tasks done</div><div class="v">${r.completed}</div></div>
            <div class="stat-box"><div class="l">Missed</div><div class="v" style="color:${r.missed ? 'var(--red)' : 'inherit'}">${r.missed}</div></div>
            <div class="stat-box"><div class="l">Best streak</div><div class="v">${r.bestStreak}d</div></div>
            <div class="stat-box"><div class="l">Spent</div><div class="v" style="font-size:17px;">₹${r.spent.toLocaleString()}</div></div>
            <div class="stat-box"><div class="l">Penalties</div><div class="v" style="font-size:17px; color:${r.penalties ? 'var(--amber)' : 'inherit'}">₹${r.penalties.toLocaleString()}</div></div>
            <div class="stat-box"><div class="l">Journal</div><div class="v">${r.journalDays}/7</div></div>
        </div>
        <div class="report-lines">
            ${r.best ? `<div>🏆 Most consistent: <b>${escapeHTML(r.best.title)}</b> (${r.best.hit}/${r.best.slots})</div>` : ''}
            ${r.worst && r.worst.rate < 1 ? `<div>🎯 Needs attention: <b>${escapeHTML(r.worst.title)}</b> (${r.worst.hit}/${r.worst.slots})</div>` : ''}
            ${r.bestStreak ? `<div>🔥 Longest live streak: <b>${escapeHTML(r.bestStreakName)}</b> — ${r.bestStreak} day${r.bestStreak === 1 ? '' : 's'}</div>` : ''}
            <div>🕌 ${fmtNum(r.hizb)} hizb · ${r.swalath.toLocaleString()} swalath · ${r.goodLogs} good-habit logs${r.badLogs ? ` · ${r.badLogs} slips` : ''}</div>
        </div>`;
    const goalEl = document.getElementById('weekly-goal-input');
    if (goalEl) goalEl.value = weeklyGoalData[getWeekKey()] || '';
    renderWeeklyFocus(r.start);
    document.getElementById('weekly-report-next').disabled = reportWeeksAgo === 0;
    document.getElementById('weekly-focus-row').style.display = reportWeeksAgo === 0 ? 'block' : 'none';
    openModal('weekly-report-modal');
}
function checkWeeklyReportPrompt() {
    const now = new Date();
    const shownKey = `hisab_weekly_report_${getWeekKey()}`;
    if (now.getDay() === 0 && !localStorage.getItem(shownKey) && tasks.length > 0) {
        localStorage.setItem(shownKey, '1');
        setTimeout(() => openWeeklyReport(0), 1200);
    }
    updateWeeklyGoalBanner();
}
Object.assign(window, { openWeeklyReport, getWeeklyReport, reportNav: d => openWeeklyReport(reportWeeksAgo + d) });

// ---------- Startup for v2.1 ----------
setTimeout(() => { ensurePrayerTimes().then(() => { try { renderTodayAgenda(); } catch (e) {} }); }, 1500);

initNotifications();
const savedTab = (window.location.hash === '#compact') ? 'compact' : (localStorage.getItem('hisab_active_tab') || 'dashboard');

// Establish #dashboard as the base root of the history stack
if (window.history && window.history.replaceState) {
    history.replaceState({ tab: 'dashboard', root: true }, '', '#dashboard');
}

// Restore the last tab only after the whole module has loaded: tabs further down the file
// (like Read) keep their state in variables that don't exist until then.
setTimeout(() => {
    try {
        if (savedTab !== 'dashboard') switchTab(savedTab, null, true);
        else switchTab('dashboard', null, false);
    } catch (e) { console.error('Could not reopen the last tab', e); try { switchTab('dashboard', null, false); } catch (e2) { } }
    handleIncomingShare();
}, 0);
setTimeout(checkWeeklyReportPrompt, 1500);

// Initialize Firebase Auth Listener safely after all state & functions are defined
onAuthStateChanged(auth, async (user) => {
    if (user) {
        currentUser = user;
        showProfile({ name: user.displayName || 'Hisab User', email: user.email || '', picture: user.photoURL || 'icons/icon-96.png' });
        setSyncIndicator('synced', 'Connecting…');
        listenToFirebase(); 
        if ('Notification' in window && Notification.permission === 'granted') setTimeout(() => registerPushToken(true), 2500);
    } else {
        currentUser = null;
        setSyncIndicator('local', 'Local only');
        const loginPrompt = document.getElementById('login-prompt');
        const authContainer = document.getElementById('auth-container');
        if (loginPrompt) loginPrompt.style.display = (localStorage.getItem('hisab_active_tab') || 'dashboard') === 'dashboard' ? 'flex' : 'none';
        const so = document.getElementById('drawer-signout'); if (so) so.style.display = 'none';
        if (authContainer) authContainer.style.display = 'none';
        hasInitialCloudSync = true;
        migrateLegacyTasks();
        processAutomaticPenalties(); 
        if (runBudgetRepair() | undoEmailScans() | repairDhikrLogs() | feedSwalathTasks()) saveData();
        render();
        syncFromGoogleSheets();
    }
});

// ==========================================
// SELF-HEALING TASK RECOVERY ENGINE
// Automatically detects and restores missing tasks from history or presets
// ==========================================
function recoverMissingTasks(silent = false) {
    let recoveredCount = 0;
    const existingIds = new Set([...(tasks || []), ...(archivedTasks || [])].map(t => String(t.id)));
    const existingTitles = new Set((tasks || []).map(t => (t.title || '').trim().toLowerCase()));

    // 1. Recover from activityHistory
    const taskLogs = (activityHistory || []).filter(h => h && (h.category === 'tasks' || h.taskId));
    taskLogs.forEach(h => {
        const rawTitle = h.title || '';
        const cleanTitle = rawTitle.replace(/^(Completed:\s*|Missed:\s*|Task:\s*)/i, '').trim();
        const taskId = String(h.taskId || h.id);
        if (!cleanTitle || taskId === 'unknown' || isDeleted(taskId)) return;
        if (!h.taskId || (h.category && h.category !== 'tasks')) return; // only real task logs can be restored

        if (!existingIds.has(taskId) && !existingTitles.has(cleanTitle.toLowerCase())) {
            const taskType = h.taskType || 'daily';
            const baseTarget = h.amount || 1;
            const createdAt = h.timestamp || Date.now();
            if (cleanTitle.startsWith('Missed (')) return;
            const periodsLeft = getPeriodsLeft(taskType, createdAt);
            const totalYearlyTarget = periodsLeft * baseTarget;

            tasks.push({
                id: taskId,
                title: cleanTitle,
                type: taskType,
                baseTarget: baseTarget,
                totalYearlyTarget: totalYearlyTarget,
                currentTarget: totalYearlyTarget,
                donation: 50,
                createdAt: createdAt,
                legacyMigrated: true,
                isCompleted: false
            });
            existingIds.add(taskId);
            existingTitles.add(cleanTitle.toLowerCase());
            recoveredCount++;
        }
    });

    if (recoveredCount > 0) {
        saveData();
        render();
        if (!silent && typeof showToast === 'function') {
            showToast('Restored ' + recoveredCount + ' tasks!', '🎉');
        }
    } else if (!silent && typeof showToast === 'function') {
        showToast('All tasks are already active and visible!', '✅');
    }
    return recoveredCount;
}
window.recoverMissingTasks = recoverMissingTasks;


// ==========================================================================
// v2.2 FEATURES — goals & streaks, prayer tracker, Khatm planner, intentions,
// zakat date, savings goal, debt due dates, backup nudge, compact view,
// focus log, flexible repeats, app lock.
// (Declared as functions only, so nothing here is touched before it is defined.)
// ==========================================================================

function touchExtra() { extraData.updatedAt = Date.now(); }

function mergeExtra(cloud) {
    if (!cloud || typeof cloud !== 'object') return;
    if (!extraData.prayerLog) extraData.prayerLog = {};
    if (!extraData.focusLog) extraData.focusLog = {};
    // Per-day logs: union. For the same prayer, this device's value wins (cleared = '').
    for (const [day, rec] of Object.entries(cloud.prayerLog || {})) {
        extraData.prayerLog[day] = { ...rec, ...(extraData.prayerLog[day] || {}) };
    }
    for (const [day, rec] of Object.entries(cloud.focusLog || {})) {
        const local = extraData.focusLog[day] || (extraData.focusLog[day] = {});
        for (const [tid, mins] of Object.entries(rec || {})) local[tid] = Math.max(Number(local[tid]) || 0, Number(mins) || 0);
    }
    // Single settings: last writer wins.
    if ((cloud.updatedAt || 0) > (extraData.updatedAt || 0)) {
        for (const k of ['goals', 'khatm', 'savings', 'zakatDate']) {
            if (k in cloud) extraData[k] = cloud[k]; else delete extraData[k];
        }
        if (!extraData.goals) extraData.goals = {};
        extraData.updatedAt = cloud.updatedAt;
    }
    localStorage.setItem('hisab_extra', JSON.stringify(extraData));
}

// Re-render a container unless the user is typing inside it.
function setHTMLUnlessFocused(el, html) {
    if (!el) return;
    if (el.contains(document.activeElement) && /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) return;
    el.innerHTML = html;
}
function addDaysToKey(key, n) { return Core.addDaysKey(key, n); }
function fmtNum1(n) { return (Math.round(n * 10) / 10).toLocaleString(); }

// ---------- Daily Deen totals (derived from history, so undo stays consistent) ----------
// A dhikr log, whether it still carries its link (taskId "dhikr-…") or lost it on a round trip through the Sheet.
function isDhikrLog(h) {
    return !!h && h.category === 'deen' && h.actionType === 'complete' && (String(h.taskId || '').startsWith('dhikr-') || /^Dhikr:/i.test(String(h.title || '')));
}
// Give an unlinked dhikr log back its commitment: the one saved together with it (same moment), or the
// only commitment with that name. Returns true if it changed the log.
function relinkDhikrLog(h) {
    if (!h || String(h.taskId || '').startsWith('dhikr-') || !/^Dhikr:/i.test(String(h.title || ''))) return false;
    h.category = 'deen'; h.actionType = 'complete';
    const name = String(h.title).replace(/^Dhikr:\s*/i, '').trim().toLowerCase();
    const list = deenData.dhikr || [];
    const same = list.map((d, i) => ({ d, i })).filter(x => x.d && String(x.d.name || '').trim().toLowerCase() === name);
    const idNum = Number(h.id) || 0;
    const pick = (h.dhikrId && same.find(x => x.d.id === h.dhikrId)) || same.find(x => Math.abs((Number(x.d.updatedAt) || 0) - idNum) < 3000) || (same.length === 1 ? same[0] : null);
    if (pick) { h.taskId = 'dhikr-' + pick.i; h.dhikrId = pick.d.id; } else h.taskId = 'dhikr-recovered';
    if (!h.fulfilledDateKey) h.fulfilledDateKey = toDateKey(Number(h.timestamp) || Date.now());
    h.updatedAt = freshStamp(); // so the repaired copy wins over the stripped one on the other device
    return true;
}
function repairDhikrLogs() {
    let n = 0;
    for (const h of activityHistory || []) if (relinkDhikrLog(h)) n++;
    return n;
}
function dailyDeenMap() {
    const map = {};
    const swalathRe = SWALATH_RE;
    for (const h of activityHistory) {
        if (!h || h.category !== 'deen') continue;
        const key = h.fulfilledDateKey || toDateKey(h.timestamp);
        const rec = map[key] || (map[key] = { hizb: 0, swalath: 0, dhikr: 0 });
        const amt = Number(h.amount) || 0;
        if (h.actionType === 'deen_hizb') rec.hizb += amt;
        else if (h.actionType === 'deen_swalath') rec.swalath += amt;
        else if (isDhikrLog(h)) {
            rec.dhikr += amt;
            if (swalathRe.test(h.title || '')) rec.swalath += amt;
            if (/hizb/i.test(h.title || '')) rec.hizb += amt;
        }
    }
    // Tasks the user ticks off that are Deen items (e.g. "Read 1 hizb") also count.
    for (const h of activityHistory) {
        if (!h || h.actionType !== 'complete' || h.category === 'deen') continue;
        if (h.auto || h.linkedLogId || h.noDeen) continue; // mirrored from a Deen log already counted above, or ticked without counting
        const t = /hizb|swalath|salawat|salawaat|darood|durood/i.test(h.title || '');
        if (!t) continue;
        const key = h.fulfilledDateKey || toDateKey(h.timestamp);
        const rec = map[key] || (map[key] = { hizb: 0, swalath: 0, dhikr: 0 });
        const amt = Number(h.amount) || 0;
        if (/hizb/i.test(h.title)) rec.hizb += amt;
        if (swalathRe.test(h.title)) rec.swalath += amt;
    }
    return map;
}
function goalStreak(map, field, goal, todayKey) {
    if (!goal) return 0;
    let streak = 0, key = todayKey;
    if (((map[key] || {})[field] || 0) < goal) key = addDaysToKey(key, -1); // today still open
    for (let i = 0; i < 400; i++) {
        if (((map[key] || {})[field] || 0) >= goal) { streak++; key = addDaysToKey(key, -1); } else break;
    }
    return streak;
}

function goalRingHTML(label, color, done, goal, streak, unit) {
    const C = 2 * Math.PI * 30;
    const pct = goal ? Math.min(1, done / goal) : 0;
    return `<div class="goal-ring">
        <div class="ring-wrap"><svg viewBox="0 0 72 72"><circle class="track" cx="36" cy="36" r="30" fill="none" stroke-width="7"/><circle class="fill" cx="36" cy="36" r="30" fill="none" stroke="${color}" stroke-width="7" stroke-linecap="round" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - pct)).toFixed(1)}"/></svg>
        <div class="pct">${goal ? Math.round(pct * 100) + '%' : '—'}</div></div>
        <div class="gl">${label}</div>
        <div class="gv">${goal ? `${fmtNum1(done)} / ${fmtNum1(goal)}${unit}` : 'No goal'}</div>
        ${streak ? `<div class="gs">🔥 ${streak} day${streak === 1 ? '' : 's'}</div>` : ''}
    </div>`;
}

function saveDeenGoals() {
    const g = id => Math.max(0, parseFloat(document.getElementById(id)?.value) || 0);
    extraData.goals = { hizb: g('goal-hizb'), swalath: g('goal-swalath'), dhikr: g('goal-dhikr') };
    syncGoalTasks();
    touchExtra(); saveData(); showToast('Daily goals saved', '🎯'); renderDeenExtras();
}
function toggleGoalEdit() { document.getElementById('goal-edit')?.classList.toggle('open'); }

// ---------- Prayer tracker ----------
function prayerNames() { return ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha']; }
function setPrayerState(day, prayer, state) {
    if (!extraData.prayerLog) extraData.prayerLog = {};
    const rec = extraData.prayerLog[day] || (extraData.prayerLog[day] = {});
    rec[prayer] = rec[prayer] === state ? '' : state;
    prayerStateChanged(day, prayer, rec[prayer]);
    // keep the log bounded (≈ 13 months)
    const cutoff = addDaysToKey(toDateKey(Date.now()), -400);
    for (const k of Object.keys(extraData.prayerLog)) if (k < cutoff) delete extraData.prayerLog[k];
    saveData(); renderDeenExtras();
    if (document.getElementById('tab-compact')?.classList.contains('active')) renderCompact();
}
function prayerDayComplete(day) {
    const rec = (extraData.prayerLog || {})[day] || {};
    return prayerNames().every(p => rec[p] === 'on' || rec[p] === 'late');
}
function prayerStreak(todayKey) {
    let streak = 0, key = todayKey;
    if (!prayerDayComplete(key)) key = addDaysToKey(key, -1);
    for (let i = 0; i < 400; i++) { if (prayerDayComplete(key)) { streak++; key = addDaysToKey(key, -1); } else break; }
    return streak;
}
function prayerRowsHTML(todayKey, compact) {
    const rec = (extraData.prayerLog || {})[todayKey] || {};
    const timings = getTodayPrayerTimings && getTodayPrayerTimings();
    return prayerNames().map(p => {
        const st = rec[p] || '';
        const t = timings && timings[p] ? String(timings[p]).slice(0, 5) : '';
        const btn = (state, label, title) => `<button class="${st === state ? 'on-' + state : ''}" onclick="setPrayerState('${todayKey}','${p}','${state}')" title="${title}" aria-label="${p}: ${title}">${label}</button>`;
        return `<div class="prayer-row"><div><div class="pn">${p}</div>${t ? `<div class="pt">${t}</div>` : ''}</div>
            <div class="pstate">${btn('on', compact ? '✓' : '✓ On time', 'On time')}${btn('late', compact ? 'L' : 'Late', 'Late')}${btn('missed', compact ? '✕' : '✕ Missed', 'Missed')}</div></div>`;
    }).join('');
}
function prayerWeekGridHTML(todayKey) {
    const dayLbl = k => new Date(getDayBounds(k).noon).toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 2);
    const keys = []; for (let i = 6; i >= 0; i--) keys.push(addDaysToKey(todayKey, -i));
    let html = `<div class="pweek"><span></span>${keys.map(k => `<span class="h">${dayLbl(k)}</span>`).join('')}`;
    prayerNames().forEach(p => {
        html += `<span class="n">${p.slice(0, 3)}</span>` + keys.map(k => {
            const st = ((extraData.prayerLog || {})[k] || {})[p] || '';
            return `<span class="pdot ${st}" title="${p} ${k}${st ? ': ' + st : ''}"></span>`;
        }).join('');
    });
    return html + '</div>';
}
function prayerWeekStats(todayKey) {
    let on = 0, late = 0, missed = 0, logged = 0;
    for (let i = 0; i < 7; i++) {
        const rec = (extraData.prayerLog || {})[addDaysToKey(todayKey, -i)] || {};
        prayerNames().forEach(p => { if (rec[p]) { logged++; if (rec[p] === 'on') on++; else if (rec[p] === 'late') late++; else if (rec[p] === 'missed') missed++; } });
    }
    return { on, late, missed, logged };
}

// ---------- Khatm planner ----------
function setKhatmPlan() {
    const date = document.getElementById('khatm-target-date')?.value;
    const todayKey = toDateKey(Date.now());
    if (!date || date < todayKey) { showToast('Pick a finish date in the future', '📅'); return; }
    const T = (deenData.quranStats && deenData.quranStats.totalHizb) || 0;
    const goal = (Math.floor(T / 60) + 1) * 60;
    extraData.khatm = { startDate: todayKey, startHizb: T, goal, targetDate: date };
    touchExtra(); saveData(); showToast('Khatm plan started', '📖'); renderDeenExtras();
}
function clearKhatmPlan() { delete extraData.khatm; touchExtra(); saveData(); renderDeenExtras(); }
function khatmPlanHTML(todayKey, map) {
    const T = (deenData.quranStats && deenData.quranStats.totalHizb) || 0;
    const plan = extraData.khatm;
    const nextDate = addDaysToKey(todayKey, 30);
    if (!plan) {
        return `<div class="muted" style="font-size:13.5px; margin-bottom:10px;">Pick a date to finish your next Khatm (60 hizb) and Hisab works out how much to read each day.</div>
            <div class="inline-form"><input type="date" id="khatm-target-date" min="${todayKey}" value="${nextDate}"><button onclick="setKhatmPlan()">Start plan</button></div>`;
    }
    const remaining = Math.max(0, plan.goal - T);
    const doneToday = (map[todayKey] || {}).hizb || 0;
    if (remaining <= 0) {
        return `<div class="plan-status ahead">🎉 Khatm complete — ${fmtNum1(plan.goal / 60)} in total. Barakallahu feek!</div>
            <button class="btn-secondary" onclick="clearKhatmPlan()" style="margin:8px 0 0;">Plan the next Khatm</button>`;
    }
    const totalDays = Math.max(1, Core.daysBetweenKeys(plan.startDate, plan.targetDate) + 1);
    const elapsed = Math.max(0, Core.daysBetweenKeys(plan.startDate, todayKey));
    const daysLeft = Core.daysBetweenKeys(todayKey, plan.targetDate) + 1;
    const pastDue = daysLeft <= 0;
    const perDay = pastDue ? remaining : remaining / daysLeft;
    const expected = plan.startHizb + (plan.goal - plan.startHizb) * Math.min(1, (elapsed + 1) / totalDays);
    const diff = T - expected;
    let status, cls = '';
    if (pastDue) { status = `Target date passed — ${fmtNum1(remaining)} hizb to go`; cls = 'behind'; }
    else if (diff >= 0.05) { status = `Ahead of plan by ${fmtNum1(diff)} hizb`; cls = 'ahead'; }
    else if (diff <= -0.05) { status = `Behind plan by ${fmtNum1(-diff)} hizb — ${fmtNum1(perDay)}/day catches you up`; cls = 'behind'; }
    else status = 'Right on plan';
    let paceTotal = 0; for (let i = 0; i < 14; i++) paceTotal += (map[addDaysToKey(todayKey, -i)] || {}).hizb || 0;
    const pace = paceTotal / 14;
    let proj = '';
    if (pace > 0) { const d = Math.ceil(remaining / pace); proj = `At your 14-day pace (${fmtNum1(pace)}/day) you finish around <b>${new Date(getDayBounds(addDaysToKey(todayKey, d)).noon).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</b>.`; }
    const progress = Math.min(100, Math.round(((T - plan.startHizb) / Math.max(1, plan.goal - plan.startHizb)) * 100));
    return `<div style="display:flex; justify-content:space-between; font-size:13.5px; margin-bottom:6px;"><span><b>${fmtNum1(T)}</b> / ${plan.goal} hizb</span><span class="muted">${daysLeft > 0 ? daysLeft + ' day' + (daysLeft === 1 ? '' : 's') + ' left' : 'overdue'}</span></div>
        <div class="mini-bar"><span style="width:${progress}%"></span></div>
        <div class="plan-status ${cls}">${status}</div>
        <div style="font-size:13.5px; margin-top:8px;">Today: <b>${fmtNum1(doneToday)}</b> of <b>${fmtNum1(perDay)}</b> hizb</div>
        ${proj ? `<div class="muted" style="font-size:12.5px; margin-top:6px;">${proj}</div>` : ''}
        <button class="btn-sm btn-ghost" onclick="clearKhatmPlan()" style="margin-top:10px;">Change plan</button>`;
}

// ---------- Intentions ----------
function intentionsHTML() {
    const m = {};
    const ensure = label => { const k = label.toLowerCase(); return m[k] || (m[k] = { label, count: 0, target: 0, dhikr: 0, juz: 0, juzDone: 0 }); };
    (deenData.dhikr || []).forEach(d => { const l = (d.intention || '').trim(); if (!l) return; const e = ensure(l); e.count += Number(d.current) || 0; e.target += Number(d.target) || 0; e.dhikr++; });
    (deenData.quran || []).forEach(q => { const l = (q.intention || '').trim(); if (!l) return; const e = ensure(l); e.juz++; if (q.completed) e.juzDone++; });
    const rows = Object.values(m).sort((a, b) => b.count - a.count);
    if (!rows.length) return `<div class="muted" style="font-size:13.5px;">Add an intention to a dhikr or a Juz dedication and the total you've offered for each one shows up here.</div>`;
    return rows.map(e => {
        const parts = [];
        if (e.dhikr) parts.push(`${e.count.toLocaleString()} recited across ${e.dhikr} dhikr`);
        if (e.juz) parts.push(`${e.juzDone}/${e.juz} Juz completed`);
        const pct = e.target ? Math.min(100, Math.round((e.count / e.target) * 100)) : 0;
        return `<div class="intent-row"><div class="it">${escapeHTML(e.label)}</div><div class="im">${parts.join(' · ')}</div>${e.target ? `<div class="mini-bar"><span style="width:${pct}%"></span></div>` : ''}</div>`;
    }).join('');
}

// ---------- Zakat date ----------
function saveZakatDate() {
    const v = document.getElementById('zakat-date')?.value || '';
    if (v) extraData.zakatDate = v; else delete extraData.zakatDate;
    touchExtra(); saveData(); showToast(v ? 'Zakat date saved' : 'Zakat date cleared', '🕌'); renderDeenExtras();
}
function zakatExtraHTML() {
    const ctx = Core.ctxFromLocalDate(new Date());
    const z = Core.zakatStatus(extraData.zakatDate, ctx);
    const info = z.set
        ? `<div style="font-size:13.5px; margin-top:8px;">Next zakat due <b>${new Date(getDayBounds(z.next).noon).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}</b> — ${z.daysLeft === 0 ? '<b>today</b>' : 'in ' + z.daysLeft + ' day' + (z.daysLeft === 1 ? '' : 's')}.</div><div class="muted" style="font-size:12.5px; margin-top:4px;">You'll be reminded 7 days before, 1 day before and on the day.</div>`
        : `<div class="muted" style="font-size:12.5px; margin-top:8px;">Set the date your zakat year ends (your nisab anniversary) to get a yearly reminder.</div>`;
    return `<label class="field-label" for="zakat-date">Zakat anniversary date</label>
        <div class="inline-form"><input type="date" id="zakat-date" value="${escapeHTML(extraData.zakatDate || '')}"><button onclick="saveZakatDate()">Save</button></div>${info}`;
}

// ---------- Render the Deen extras ----------
function renderDeenExtras() {
    const top = document.getElementById('deen-extras-top');
    if (!top) return;
    const todayKey = toDateKey(Date.now());
    const map = dailyDeenMap();
    const goals = extraData.goals || {};
    const td = map[todayKey] || { hizb: 0, swalath: 0, dhikr: 0 };

    if (top) {
        const ps = prayerWeekStats(todayKey);
        const pStreak = prayerStreak(todayKey);
        setHTMLUnlessFocused(top, `
        <div class="card">
            <div class="card-head"><h3>Daily goals</h3><button class="btn-sm btn-ghost" onclick="toggleGoalEdit()">${goals.hizb || goals.swalath || goals.dhikr ? 'Edit goals' : 'Set goals'}</button></div>
            ${goals.hizb || goals.swalath || goals.dhikr ? '' : '<div class="muted" style="font-size:13px;">Set a daily target for Quran, swalath and dhikr and your progress shows here every day.</div>'}
            <div class="goal-rings" style="${goals.hizb || goals.swalath || goals.dhikr ? '' : 'display:none;'}">
                ${goalRingHTML('Hizb', 'var(--brand)', td.hizb, goals.hizb || 0, goalStreak(map, 'hizb', goals.hizb || 0, todayKey), '')}
                ${goalRingHTML('Swalath', 'var(--amber)', td.swalath, goals.swalath || 0, goalStreak(map, 'swalath', goals.swalath || 0, todayKey), '')}
                ${goalRingHTML('Dhikr', 'var(--indigo)', td.dhikr, goals.dhikr || 0, goalStreak(map, 'dhikr', goals.dhikr || 0, todayKey), '')}
            </div>
            <div class="goal-edit" id="goal-edit">
                <div class="grid-3">
                    <div><label class="field-label" for="goal-hizb">Hizb / day</label><input type="number" id="goal-hizb" min="0" step="any" value="${goals.hizb || ''}" inputmode="decimal"></div>
                    <div><label class="field-label" for="goal-swalath">Swalath / day</label><input type="number" id="goal-swalath" min="0" value="${goals.swalath || ''}" inputmode="numeric"></div>
                    <div><label class="field-label" for="goal-dhikr">Dhikr / day</label><input type="number" id="goal-dhikr" min="0" value="${goals.dhikr || ''}" inputmode="numeric"></div>
                </div>
                <button onclick="saveDeenGoals()" style="margin:6px 0 0;">Save goals</button>
            </div>
        </div>
        <div class="card" id="prayer-tracker-card">
            <div class="card-head"><h3>Prayer tracker</h3><span class="badge ${pStreak ? 'done-badge' : ''}">${pStreak ? '🔥 ' + pStreak + '-day streak' : 'Today'}</span></div>
            ${prayerRowsHTML(todayKey, false)}
            ${prayerWeekGridHTML(todayKey)}
            <div class="muted" style="font-size:12.5px; margin-top:10px;">This week: ${ps.on} on time · ${ps.late} late · ${ps.missed} missed${ps.logged ? ` (${Math.round(((ps.on + ps.late) / ps.logged) * 100)}% prayed)` : ''}</div>
        </div>`);
    }
    const khEl = document.getElementById('deen-khatm');
    if (khEl) setHTMLUnlessFocused(khEl, `<div class="card"><div class="card-head"><h3>Khatm planner</h3></div>${khatmPlanHTML(todayKey, map)}</div>`);
    const inEl = document.getElementById('deen-intentions');
    if (inEl) setHTMLUnlessFocused(inEl, `<div class="card"><div class="card-head"><h3>Intentions</h3></div>${intentionsHTML()}</div>`);
    renderDeenToday(todayKey, map, goals);
    const zx = document.getElementById('zakat-extra');
    if (zx) setHTMLUnlessFocused(zx, zakatExtraHTML());
}

// ---------- Savings goal with monthly carry-over ----------
function ymKey(d) { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`; }
function monthSpentFor(ym) { return (budgetData.expenses || []).reduce((s, e) => ymKey(e.date) === ym ? s + (Number(e.amount) || 0) : s, 0); }
function savingsProgress() {
    const sv = extraData.savings;
    if (!sv || !(Number(sv.goal) > 0)) return null;
    const limit = Number(budgetData.limit) || 0;
    const nowYm = ymKey(Date.now());
    let saved = 0, months = 0, ym = sv.since || nowYm;
    let guard = 0;
    while (ym < nowYm && guard++ < 600) {
        if (limit > 0) saved += Math.max(0, limit - monthSpentFor(ym));
        months++;
        const [y, m] = ym.split('-').map(Number);
        ym = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
    }
    const thisMonthLeft = limit > 0 ? Math.max(0, limit - monthSpentFor(nowYm)) : 0;
    const goal = Number(sv.goal);
    const avg = months ? saved / months : 0;
    const togo = Math.max(0, goal - saved);
    return { saved, thisMonthLeft, goal, limit, months, avg, togo, monthsToGo: avg > 0 ? Math.ceil(togo / avg) : null };
}
function saveSavingsGoal() {
    const name = (document.getElementById('sv-name')?.value || '').trim() || 'Savings goal';
    const goal = parseFloat(document.getElementById('sv-goal')?.value);
    if (!(goal > 0)) { showToast('Enter a goal amount', '💰'); return; }
    extraData.savings = { name, goal, since: ymKey(Date.now()) };
    touchExtra(); saveData(); showToast('Savings goal set', '🎯'); renderSavingsGoal();
}
function clearSavingsGoal() { delete extraData.savings; touchExtra(); saveData(); renderSavingsGoal(); }
function renderSavingsGoal() {
    const el = document.getElementById('savings-goal-card');
    if (!el) return;
    const p = savingsProgress();
    const fmt = n => '₹' + Math.round(n).toLocaleString();
    if (!p) {
        setHTMLUnlessFocused(el, `<div class="card"><div class="card-head"><h3>Savings goal</h3></div>
            <div class="muted" style="font-size:13.5px; margin-bottom:10px;">Whatever you don't spend of your monthly limit rolls into a savings goal automatically. Set a monthly limit first, then a goal.</div>
            <div class="field-row"><input type="text" id="sv-name" placeholder="Goal (e.g. Laptop, Hajj fund)" style="flex:2;"><input type="number" id="sv-goal" placeholder="Amount ₹" inputmode="decimal"></div>
            <button onclick="saveSavingsGoal()" style="margin:0;">Start saving</button></div>`);
        return;
    }
    const pct = Math.min(100, Math.round((p.saved / p.goal) * 100));
    const line = p.limit <= 0 ? 'Set a monthly limit above — unspent budget only counts once a limit exists.'
        : p.months === 0 ? `Your first month is in progress. Staying under budget would add ${fmt(p.thisMonthLeft)} so far.`
        : `Averaging ${fmt(p.avg)}/month${p.monthsToGo != null && p.togo > 0 ? ` — about ${p.monthsToGo} more month${p.monthsToGo === 1 ? '' : 's'} to go` : ''}. This month so far: ${fmt(p.thisMonthLeft)} unspent.`;
    setHTMLUnlessFocused(el, `<div class="card"><div class="card-head"><h3>${escapeHTML(extraData.savings.name || 'Savings goal')}</h3><button class="btn-sm btn-ghost" onclick="clearSavingsGoal()">Remove</button></div>
        <div style="display:flex; justify-content:space-between; align-items:flex-end;"><div class="big-figure" style="color:var(--green)">${fmt(p.saved)}</div><div class="muted" style="font-size:13px;">of ${fmt(p.goal)}</div></div>
        <div class="progress-bar-container"><div class="progress-bar-fill" style="width:${pct}%; background:var(--green)"></div></div>
        <div class="muted" style="font-size:12.5px;">${line}</div></div>`);
}

// ---------- Debt due dates ----------
function debtDueBadge(debt) {
    const st = Core.debtStatus(debt, Core.ctxFromLocalDate(new Date()));
    if (!st.active) return '';
    const label = st.daysLeft < 0 ? `Overdue ${-st.daysLeft}d` : st.daysLeft === 0 ? 'Due today' : st.daysLeft === 1 ? 'Due tomorrow' : `Due in ${st.daysLeft}d`;
    return `<div style="margin-top:3px;"><span class="badge ${st.daysLeft < 0 ? 'debt-over' : 'debt-due'}">${label}</span></div>`;
}
function openDebtDue(id) {
    const d = (budgetData.debts || []).find(x => x.id === id); if (!d) return;
    document.getElementById('debt-due-id').value = id;
    document.getElementById('debt-due-input').value = d.due || '';
    openModal('debt-due-modal');
}
function saveDebtDue(clear) {
    const id = document.getElementById('debt-due-id').value;
    const d = (budgetData.debts || []).find(x => x.id === id); if (!d) return;
    d.due = clear ? '' : (document.getElementById('debt-due-input').value || '');
    closeModal('debt-due-modal'); saveData(); renderBudget();
    showToast(d.due ? 'Reminder set' : 'Due date cleared', '📅');
}

// ---------- Backup nudge + status ----------
function backupDaysSince() { const t = Number(localStorage.getItem('hisab_last_backup')) || 0; return t ? Math.floor((Date.now() - t) / 86400000) : null; }
function updateBackupStatusLine() {
    const el = document.getElementById('backup-status-line'); if (!el) return;
    const d = backupDaysSince();
    el.innerText = (d == null ? 'No backup file saved yet.' : d === 0 ? 'Last backup: today.' : `Last backup: ${d} day${d === 1 ? '' : 's'} ago.`) + (currentUser ? ' Cloud sync is on.' : ' Data is stored on this device only.');
}
function snoozeBackupNudge() { localStorage.setItem('hisab_backup_snooze', String(Date.now() + 3 * 86400000)); renderBackupNudge(); }
function renderBackupNudge() {
    const el = document.getElementById('backup-nudge'); if (!el) return;
    const hasData = tasks.length > 0 || activityHistory.length > 20;
    const d = backupDaysSince();
    const snoozed = Date.now() < (Number(localStorage.getItem('hisab_backup_snooze')) || 0);
    let msg = '';
    if (hasData && !snoozed) {
        if (!currentUser && (d == null || d >= 7)) msg = d == null ? 'Your data lives only on this device and has never been backed up.' : `Your last backup was ${d} days ago and your data is only on this device.`;
        else if (currentUser && localStorage.getItem('hisab_unsynced') === '1' && lastCloudError) msg = 'Cloud sync is failing, so recent changes are only on this device.';
    }
    el.innerHTML = msg ? `<div class="nudge"><span class="grow"><b>Back up your data.</b> ${msg}${currentUser ? '' : ' Sign in with Google, or save a backup file.'}</span><button onclick="exportDataBackup()">Back up now</button><button class="btn-secondary" onclick="snoozeBackupNudge()">Later</button></div>` : '';
}

// ---------- Focus log ----------
function addFocusMinutes(taskId, minutes) {
    const day = toDateKey(Date.now());
    if (!extraData.focusLog) extraData.focusLog = {};
    const rec = extraData.focusLog[day] || (extraData.focusLog[day] = {});
    const k = taskId || '_none';
    rec[k] = (Number(rec[k]) || 0) + minutes;
    const cutoff = addDaysToKey(day, -400);
    for (const d of Object.keys(extraData.focusLog)) if (d < cutoff) delete extraData.focusLog[d];
    saveData();
}
function renderWeeklyFocus(startMs) {
    const el = document.getElementById('weekly-focus-card'); if (!el) return;
    const days = [], perTask = {};
    let total = 0;
    for (let i = 0; i < 7; i++) {
        const key = toDateKey(startMs + i * 86400000 + 3600000);
        const rec = (extraData.focusLog || {})[key] || {};
        const mins = Object.values(rec).reduce((s, v) => s + (Number(v) || 0), 0);
        Object.entries(rec).forEach(([tid, v]) => { perTask[tid] = (perTask[tid] || 0) + (Number(v) || 0); });
        total += mins;
        days.push({ key, mins, lbl: new Date(startMs + i * 86400000 + 3600000).toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 2) });
    }
    if (!total) { el.innerHTML = ''; return; }
    const max = Math.max(...days.map(d => d.mins), 1);
    const nameOf = tid => tid === '_none' ? 'No task selected' : ((tasks.find(t => t.id === tid) || (archivedTasks || []).find(t => t.id === tid) || {}).title || 'Deleted task');
    const top = Object.entries(perTask).sort((a, b) => b[1] - a[1]).slice(0, 3);
    const fmtM = m => m >= 60 ? `${Math.floor(m / 60)}h ${Math.round(m % 60)}m` : `${Math.round(m)}m`;
    el.innerHTML = `<div class="card" style="margin-top:14px; box-shadow:none; background:var(--surface-2); border:0;">
        <div class="card-head" style="margin-bottom:4px;"><h3>Focus time</h3><span class="muted" style="font-size:13px;">${fmtM(total)} this week</span></div>
        <div class="focus-bars">${days.map(d => `<div class="fb"><b>${d.mins ? fmtM(d.mins) : ''}</b><span style="height:${Math.max(3, Math.round((d.mins / max) * 70))}px"></span>${d.lbl}</div>`).join('')}</div>
        <div class="report-lines" style="margin-top:10px;">${top.map(([tid, m]) => `<div>⏱ <b>${escapeHTML(nameOf(tid))}</b> — ${fmtM(m)}</div>`).join('')}</div></div>`;
}

// ---------- Flexible repeat form helpers ----------
function toggleRecurFields() {
    const k = document.getElementById('recur-kind')?.value || 'everyN';
    const show = (id, on) => { const e = document.getElementById(id); if (e) e.style.display = on ? 'flex' : 'none'; };
    show('recur-everyN', k === 'everyN'); show('recur-nth', k === 'nth'); show('recur-monthday', k === 'monthday');
}
function readRecurFromForm() {
    const k = document.getElementById('recur-kind').value;
    if (k === 'everyN') return { kind: 'everyN', n: Math.min(365, Math.max(2, parseInt(document.getElementById('recur-n').value, 10) || 2)), anchor: document.getElementById('recur-anchor').value || toDateKey(Date.now()) };
    if (k === 'nth') return { kind: 'nth', nth: parseInt(document.getElementById('recur-nth-n').value, 10), dow: parseInt(document.getElementById('recur-nth-dow').value, 10) };
    return { kind: 'monthday', day: Math.min(31, Math.max(1, parseInt(document.getElementById('recur-day').value, 10) || 1)) };
}
function writeRecurToForm(r) {
    document.getElementById('recur-kind').value = r.kind;
    if (r.kind === 'everyN') { document.getElementById('recur-n').value = r.n; document.getElementById('recur-anchor').value = r.anchor || ''; }
    if (r.kind === 'nth') { document.getElementById('recur-nth-n').value = String(r.nth); document.getElementById('recur-nth-dow').value = String(r.dow); }
    if (r.kind === 'monthday') document.getElementById('recur-day').value = r.day;
    toggleRecurFields();
}

// ---------- Compact "Today" view ----------
function compactDone(id) {
    const t = tasks.find(x => x.id === id); if (!t) return;
    const st = getTaskStatus(t, new Date());
    const left = Math.max(0, st.target - st.doneAmt) || st.target || 1;
    logProgress(id, left);
    renderCompact();
}
function renderCompact() {
    const body = document.getElementById('compact-body'); if (!body) return;
    const now = new Date(), todayKey = toDateKey(now);
    const due = tasks.filter(t => (t.currentTarget ?? 1) > 0).map(t => ({ t, st: getTaskStatus(t, now) })).filter(x => x.st.isDueToday && !x.st.isDone);
    const doneCount = tasks.filter(t => { const st = getTaskStatus(t, now); return st.isActiveToday && st.isDone && t.type === 'daily'; }).length;
    const sub = document.getElementById('compact-sub');
    if (sub) sub.innerText = now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }) + ' · ' + Core.hijriLabel(toDateKey(now.getTime()), hijriAdj(), true) + ` · ${due.length} left`;
    const map = dailyDeenMap(), goals = extraData.goals || {}, td = map[todayKey] || {};
    const goalLines = [['Hizb', 'hizb'], ['Swalath', 'swalath'], ['Dhikr', 'dhikr']].filter(([, k]) => goals[k] > 0)
        .map(([l, k]) => `<span class="badge ${(td[k] || 0) >= goals[k] ? 'done-badge' : ''}">${l} ${fmtNum1(td[k] || 0)}/${fmtNum1(goals[k])}</span>`).join(' ');
    const items = due.length ? due.map(({ t, st }) => `<div class="compact-item"><div class="ct">${escapeHTML(t.title)}<div class="cm">${[st.dueLabel, st.target > 1 ? fmtNum1(st.target - st.doneAmt) + ' left ' + st.periodLabel : '', t.reminderTime ? '⏰ ' + t.reminderTime : ''].filter(Boolean).join(' · ') || st.periodLabel}</div></div><button onclick="compactDone('${t.id}')" aria-label="Mark ${escapeHTML(t.title)} done">✓</button></div>`).join('')
        : `<div class="empty-state">${doneCount ? '🎉 Everything for today is done.' : 'Nothing scheduled for today.'}</div>`;
    body.innerHTML = `${goalLines ? `<div style="margin-bottom:12px; display:flex; gap:6px; flex-wrap:wrap;">${goalLines}</div>` : ''}${items}
        <div class="section-title"><h3>Prayers</h3></div><div class="card" style="padding:4px 16px;">${prayerRowsHTML(todayKey, true)}</div>`;
}

// ---------- Debt & zakat reminders (client side, used when background push is off) ----------
function runExtraReminders(ctx, nowMin, todayKey) {
    if (nowMin < 9 * 60) return;
    (budgetData.debts || []).forEach(d => {
        const ds = Core.debtStatus(d, ctx);
        if (!ds.remind) return;
        const k = `hisab_debt_notif_${d.id}_${todayKey}`;
        if (localStorage.getItem(k)) return;
        const verb = d.type === 'borrowed' ? 'You owe' : 'Owed to you by';
        sendAppNotification(`🤝 ${d.type === 'borrowed' ? 'Repay' : 'Collect from'} ${d.desc} — ₹${Math.round(ds.pending).toLocaleString()}`, { body: `${verb} ${d.desc}: ${Core.dueLabel(ds.daysLeft)}`, tag: 'debt-' + d.id, data: { kind: 'debt' } });
        localStorage.setItem(k, '1');
    });
    const z = Core.zakatStatus(extraData.zakatDate, ctx);
    if (z.remind && !localStorage.getItem('hisab_zakat_notif_' + todayKey)) {
        sendAppNotification('🕌 Zakat reminder', { body: z.daysLeft === 0 ? 'Your zakat anniversary is today.' : `Your zakat anniversary is in ${z.daysLeft} day${z.daysLeft === 1 ? '' : 's'}.`, tag: 'zakat', data: { kind: 'zakat' } });
        localStorage.setItem('hisab_zakat_notif_' + todayKey, '1');
    }
    const zm = zakatReminderMessage(todayKey);
    if (zm && !localStorage.getItem('hisab_zakat2_notif_' + todayKey)) {
        sendAppNotification(zm.title, { body: zm.body, tag: 'zakat-hawl', data: { kind: 'zakat' } });
        localStorage.setItem('hisab_zakat2_notif_' + todayKey, '1');
    }
    if (todayKey.slice(8) === '01' && !localStorage.getItem('hisab_month_notif_' + todayKey)) {
        const mm = Core.monthMoney(budgetData, ymOffset(-1), toDateKey);
        if (mm.income || mm.spent) sendAppNotification(`📊 Your ${new Date(Date.now() - 2 * 86400000).toLocaleDateString(undefined, { month: 'long' })} report`, { body: `In ₹${mm.income.toLocaleString('en-IN')} · Out ₹${mm.spent.toLocaleString('en-IN')} · Saved ₹${mm.saved.toLocaleString('en-IN')}`, tag: 'monthly-report', data: { kind: 'mreport' } });
        localStorage.setItem('hisab_month_notif_' + todayKey, '1');
    }
}
function zakatReminderMessage(todayKey) {
    const e = zakatEngine(); if (!e) return null;
    const dueToday = e.dues.filter(d => d.key === todayKey);
    if (dueToday.length) { const amt = dueToday.reduce((s, d) => s + d.zakat, 0); return { title: '🕌 Zakat is due today', body: `₹${Math.round(amt).toLocaleString('en-IN')} — an amount completed its Hijri year today (${dueToday[0].hijri}).` }; }
    const n = e.upcoming[0];
    if (n && Core.daysBetweenKeys(todayKey, n.key) === 7) return { title: '🕌 Zakat in 7 days', body: `About ₹${Math.round(n.zakat).toLocaleString('en-IN')} on ${n.hijri}, if you stay above nisab.` };
    return null;
}

// ---------- App lock (PIN) ----------
function lockCfg() { try { return JSON.parse(localStorage.getItem('hisab_lock') || 'null'); } catch (e) { return null; } }
async function hashPin(pin, salt) {
    const buf = new TextEncoder().encode(salt + ':' + pin);
    const h = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(h)).map(b => b.toString(16).padStart(2, '0')).join('');
}
const lockState = { mode: 'unlock', entry: '', first: '', fails: 0, until: 0, onDone: null, hiddenAt: 0 };
function lockDraw() {
    const dots = document.getElementById('app-lock-dots'); if (!dots) return;
    dots.innerHTML = [0, 1, 2, 3].map(i => `<i class="${i < lockState.entry.length ? 'f' : ''}"></i>`).join('');
}
function lockBuildPad() {
    const pad = document.getElementById('app-lock-pad'); if (!pad || pad.dataset.ready) return;
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'c', '0', 'b'];
    pad.innerHTML = keys.map(k => k === 'c' ? '<button type="button" data-k="c" aria-label="Cancel" id="app-lock-cancel">✕</button>' : k === 'b' ? '<button type="button" data-k="b" aria-label="Delete">⌫</button>' : `<button type="button" data-k="${k}">${k}</button>`).join('');
    pad.addEventListener('click', e => { const b = e.target.closest('button'); if (b) lockKey(b.dataset.k); });
    pad.dataset.ready = '1';
}
function lockShow(mode, onDone) {
    lockState.mode = mode; lockState.entry = ''; lockState.first = ''; lockState.onDone = onDone || null;
    const titles = { unlock: 'Enter your PIN', set1: 'Choose a 4-digit PIN', set2: 'Confirm your PIN', verify: 'Enter your current PIN' };
    lockBuildPad();
    document.getElementById('app-lock-title').innerText = titles[mode] || '';
    document.getElementById('app-lock-msg').innerText = '';
    document.getElementById('app-lock-forgot').style.display = (mode === 'unlock' || mode === 'verify') ? 'inline-block' : 'none';
    document.getElementById('app-lock-cancel').style.visibility = mode === 'unlock' ? 'hidden' : 'visible';
    lockDraw();
    document.getElementById('app-lock').style.display = 'flex';
}
function lockHide() { const el = document.getElementById('app-lock'); if (el) el.style.display = 'none'; }
async function lockKey(k) {
    const msg = document.getElementById('app-lock-msg');
    if (k === 'c') { if (lockState.mode !== 'unlock') lockHide(); return; }
    if (Date.now() < lockState.until) { msg.innerText = `Too many tries — wait ${Math.ceil((lockState.until - Date.now()) / 1000)}s`; return; }
    if (k === 'b') { lockState.entry = lockState.entry.slice(0, -1); lockDraw(); return; }
    if (lockState.entry.length >= 4) return;
    lockState.entry += k; lockDraw();
    if (lockState.entry.length < 4) return;
    const pin = lockState.entry; lockState.entry = '';
    const cfg = lockCfg();
    if (lockState.mode === 'unlock' || lockState.mode === 'verify') {
        const ok = cfg && (await hashPin(pin, cfg.salt)) === cfg.hash;
        if (ok) { lockState.fails = 0; const cb = lockState.onDone; lockHide(); if (cb) cb(); return; }
        lockState.fails++; msg.innerText = 'Wrong PIN';
        if (lockState.fails >= 5) { lockState.until = Date.now() + 30000; lockState.fails = 0; msg.innerText = 'Too many tries — wait 30s'; }
        setTimeout(lockDraw, 120); lockDraw(); return;
    }
    if (lockState.mode === 'set1') { lockState.first = pin; lockState.mode = 'set2'; document.getElementById('app-lock-title').innerText = 'Confirm your PIN'; lockDraw(); return; }
    if (lockState.mode === 'set2') {
        if (pin !== lockState.first) { lockState.mode = 'set1'; lockState.first = ''; document.getElementById('app-lock-title').innerText = 'Choose a 4-digit PIN'; msg.innerText = "PINs didn't match — try again"; lockDraw(); return; }
        const salt = Math.random().toString(36).slice(2) + Date.now().toString(36);
        localStorage.setItem('hisab_lock', JSON.stringify({ salt, hash: await hashPin(pin, salt) }));
        lockHide(); renderAppLockSettings(); showToast('App lock is on', '🔒');
    }
}
function startSetPin() { lockShow('set1'); }
function changePin() { lockShow('verify', () => lockShow('set1')); }
function disableLock() { lockShow('verify', () => { localStorage.removeItem('hisab_lock'); renderAppLockSettings(); showToast('App lock turned off', '🔓'); }); }
function forgotPin() {
    if (confirm('Forgot your PIN?\n\nThe only way back in is to reset Hisab on this device. That erases the data stored here. If you are signed in with Google, your cloud data comes back after you sign in; otherwise it is lost.\n\nReset this device?')) {
        localStorage.clear(); location.reload();
    }
}
function renderAppLockSettings() {
    const el = document.getElementById('applock-settings'); if (!el) return;
    const on = !!lockCfg();
    el.innerHTML = `<div style="font-weight:650; font-size:14px;">App lock</div>
        <div class="muted" style="font-size:12.5px; margin-bottom:10px;">${on ? 'Hisab asks for your PIN when you open it and after it has been in the background for 30 seconds.' : 'Ask for a 4-digit PIN when Hisab opens. It keeps casual snoopers out of your journal and intentions; it is not encryption.'}</div>
        ${on ? `<div class="field-row"><button class="btn-secondary" onclick="changePin()" style="margin:0;">Change PIN</button><button class="btn-secondary" onclick="disableLock()" style="margin:0;">Turn off</button></div>`
             : `<button class="btn-secondary" onclick="startSetPin()" style="margin:0;"><svg class="icon icon-sm"><use href="#i-lock"/></svg>Set a PIN</button>`}`;
}
function initAppLock() {
    if (lockCfg()) lockShow('unlock');
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') lockState.hiddenAt = Date.now();
        else if (lockCfg() && lockState.hiddenAt && Date.now() - lockState.hiddenAt > 30000 && document.getElementById('app-lock').style.display !== 'flex') lockShow('unlock');
    });
}

// ---------- Wiring ----------
window.addEventListener('offline', () => { if (currentUser) setSyncIndicator('pending', 'Offline'); });
window.addEventListener('online', () => { if (currentUser && localStorage.getItem('hisab_unsynced') === '1') setSyncIndicator('pending', 'Syncing…'); });
Object.assign(window, {
    setPrayerState, saveDeenGoals, toggleGoalEdit, setKhatmPlan, clearKhatmPlan, saveZakatDate, saveSavingsGoal, clearSavingsGoal,
    openDebtDue, saveDebtDue, snoozeBackupNudge, toggleRecurFields, compactDone, renderCompact, startSetPin, changePin, disableLock, forgotPin,
    renderDeenExtras, renderSavingsGoal, renderBackupNudge, updateBackupStatusLine, renderAppLockSettings,
    addFocusMinutes, mergeExtra, getExtraData: () => extraData, getBudgetData: () => budgetData, getTasks: () => tasks, getArchivedTasks: () => archivedTasks, saveData, zakatEngine, HisabCore: Core
});
initAppLock();

// ==========================================================================
// DHIKR EDIT + DEEN RECOVERY (rebuild from Google Sheet logs / CSV / backup)
// ==========================================================================
function openDhikrEdit(i) {
    const d = deenData.dhikr[i]; if (!d) return;
    document.getElementById('dhikr-edit-index').value = i;
    document.getElementById('dhikr-edit-name').value = d.name || '';
    document.getElementById('dhikr-edit-intention').value = d.intention || '';
    document.getElementById('dhikr-edit-current').value = d.current || 0;
    document.getElementById('dhikr-edit-target').value = d.target || 1;
    openModal('dhikr-edit-modal');
}
function saveDhikrEdit() {
    const i = parseInt(document.getElementById('dhikr-edit-index').value, 10);
    const d = deenData.dhikr[i]; if (!d) return;
    const name = document.getElementById('dhikr-edit-name').value.trim();
    const target = parseInt(document.getElementById('dhikr-edit-target').value, 10);
    const current = Math.max(0, parseInt(document.getElementById('dhikr-edit-current').value, 10) || 0);
    if (!name || !(target > 0)) { showToast('Enter a name and a target', '✏️'); return; }
    d.name = name; d.target = target; d.current = Math.min(current, target);
    d.intention = document.getElementById('dhikr-edit-intention').value.trim();
    d.completed = d.current >= d.target;
    closeModal('dhikr-edit-modal'); saveData(); renderDeen(); renderDeenExtras();
    showToast('Dhikr updated', '✅');
}

let recoverRows = [];

function openRecover() { document.getElementById('recover-result').innerHTML = ''; openModal('recover-modal'); }

function parseCSV(text) {
    const delim = (text.split('\n')[0].match(/\t/g) || []).length > (text.split('\n')[0].match(/,/g) || []).length ? '\t' : ',';
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
        else if (c === '"') q = true;
        else if (c === delim) { row.push(cell); cell = ''; }
        else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
        else cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(r => r.some(x => String(x).trim() !== ''));
}

function toTimestamp(v) {
    if (v == null || v === '') return null;
    const n = Number(v);
    if (!isNaN(n) && n > 1e11) return n;          // ms epoch
    if (!isNaN(n) && n > 1e9) return n * 1000;     // s epoch
    if (!isNaN(n) && n > 20000 && n < 80000) return Math.round((n - 25569) * 86400000); // Sheets serial date
    const t = Date.parse(v); return isNaN(t) ? null : t;
}

// Turn sheet rows / API objects / a backup file into normalized log entries.
function normalizeRecoveredLogs(input) {
    let objs = [];
    if (Array.isArray(input) && input.length && Array.isArray(input[0])) {
        const head = input[0].map(h => String(h).trim().toLowerCase().replace(/[\s_-]/g, ''));
        const col = (...names) => head.findIndex(h => names.includes(h));
        const ci = { id: col('id', 'logid'), ts: col('timestamp', 'time', 'ms', 'epoch'), date: col('date', 'datetime', 'loggedat', 'created'), cat: col('category', 'cat'), act: col('actiontype', 'action', 'type'), title: col('title', 'name', 'description', 'desc', 'item'), amt: col('amount', 'count', 'qty', 'value'), task: col('taskid') };
        if (ci.title < 0) throw new Error("Couldn't find a Title column in that file");
        objs = input.slice(1).map(r => ({
            id: ci.id >= 0 ? r[ci.id] : '', timestamp: (ci.ts >= 0 ? toTimestamp(r[ci.ts]) : null) ?? (ci.date >= 0 ? toTimestamp(r[ci.date]) : null),
            category: ci.cat >= 0 ? r[ci.cat] : '', actionType: ci.act >= 0 ? r[ci.act] : '', title: r[ci.title], amount: ci.amt >= 0 ? r[ci.amt] : 1, taskId: ci.task >= 0 ? r[ci.task] : ''
        }));
    } else if (Array.isArray(input)) objs = input;
    else if (input && Array.isArray(input.history)) objs = input.history;   // a Hisab backup file
    else if (input && Array.isArray(input.logs)) objs = input.logs;
    else if (input && Array.isArray(input.data)) objs = input.data;

    const out = [];
    for (const o of objs) {
        if (!o) continue;
        const title = String(o.title || '').trim(); if (!title) continue;
        const ts = toTimestamp(o.timestamp) ?? toTimestamp(o.date) ?? null;
        const amount = Number(o.amount); const amt = isNaN(amount) || amount <= 0 ? 1 : amount;
        let kind = null, name = '', juz = null;
        const act = String(o.actionType || '').trim();
        if (/^dhikr:/i.test(title)) { kind = 'dhikr'; name = title.replace(/^dhikr:\s*/i, '').trim(); }
        else if (act === 'deen_swalath' || /^logged swalath/i.test(title)) kind = 'swalath';
        else if (act === 'deen_hizb' || /^logged hizb/i.test(title)) kind = 'hizb';
        else if (/^completed juz\s*(\d+)/i.test(title)) { kind = 'juz'; juz = parseInt(title.match(/(\d+)/)[1], 10); }
        else if (act === 'deen_qada' || /^qada:/i.test(title)) kind = 'qada';
        if (!kind) continue;
        const id = String(o.id || '').trim() || `rec-${ts || 0}-${title.length}-${amt}`;
        out.push({ id, timestamp: ts || Date.now(), title, amount: amt, kind, name, juz, actionType: act, taskId: String(o.taskId || '') });
    }
    return out;
}

function guessIntention(name) {
    const m = name.match(/\b(?:for|on behalf of|to)\s+(.+)$/i);
    return m ? m[1].trim() : '';
}

function renderRecoverPreview(logs, sourceLabel) {
    const el = document.getElementById('recover-result');
    const have = new Set(activityHistory.map(h => String(h.id)));
    const sig = h => `${h.timestamp}|${h.title}|${h.amount}`;
    const haveSig = new Set(activityHistory.map(sig));
    recoverRows = logs.map(l => ({ ...l, isNew: !have.has(l.id) && !haveSig.has(sig(l)) }));
    if (!recoverRows.length) {
        el.innerHTML = `<div class="empty-state" style="margin-top:12px;">No dhikr, swalath, hizb or Juz entries found in ${escapeHTML(sourceLabel)}.<br>If your Sheet has them, download it as CSV and use Import.</div>`;
        return;
    }
    const groups = {};
    let swalath = 0, hizb = 0, juz = new Set(), newCount = 0;
    recoverRows.forEach(r => {
        if (r.isNew) newCount++;
        if (r.kind === 'dhikr') { const k = r.name.toLowerCase(); const g = groups[k] || (groups[k] = { name: r.name, total: 0, n: 0, first: r.timestamp, last: r.timestamp }); g.total += r.amount; g.n++; g.first = Math.min(g.first, r.timestamp); g.last = Math.max(g.last, r.timestamp); }
        if (r.kind === 'swalath') swalath += r.amount;
        if (r.kind === 'hizb') hizb += r.amount;
        if (r.kind === 'juz') juz.add(r.juz);
    });
    const fmtD = t => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: '2-digit' });
    const existing = name => (deenData.dhikr || []).find(d => (d.name || '').toLowerCase() === name.toLowerCase());
    const gl = Object.values(groups).sort((a, b) => b.last - a.last);
    el.innerHTML = `
        <div class="plan-status" style="margin-top:12px;">Found ${recoverRows.length} entries in ${escapeHTML(sourceLabel)} — ${newCount} not on this device yet.</div>
        <div class="grid-3" style="margin:10px 0;">
            <div class="stat-box"><div class="l">Swalath logs</div><div class="v" style="font-size:17px;">${swalath.toLocaleString()}</div></div>
            <div class="stat-box"><div class="l">Hizb logs</div><div class="v" style="font-size:17px;">${fmtNum1(hizb)}</div></div>
            <div class="stat-box"><div class="l">Juz done</div><div class="v" style="font-size:17px;">${juz.size}</div></div>
        </div>
        ${gl.length ? `<div class="field-label" style="margin-top:6px;">Committed dhikr found (${gl.length}) — fill in the target and intention; these weren't stored in the Sheet</div>` : ''}
        ${gl.map((g, i) => { const ex = existing(g.name); return `
        <div class="card" style="box-shadow:none; background:var(--surface-2); border:0; padding:12px; margin-bottom:8px;">
            <label class="check-row" style="margin:0 0 6px;"><input type="checkbox" class="rec-pick" data-i="${i}" checked><span><b>${escapeHTML(g.name)}</b> — ${g.total.toLocaleString()} recited in ${g.n} log${g.n === 1 ? '' : 's'} (${fmtD(g.first)} – ${fmtD(g.last)})${ex ? ` · <span style="color:var(--amber)">already in your list (${(ex.current || 0).toLocaleString()} / ${(ex.target || 0).toLocaleString()})</span>` : ''}</span></label>
            <div class="field-row" style="margin:0;">
                <input type="text" id="rec-int-${i}" placeholder="Intention / for whom" value="${escapeHTML(ex ? (ex.intention || '') : guessIntention(g.name))}" style="flex:2;">
                <input type="number" id="rec-tgt-${i}" placeholder="Target" min="1" value="${ex ? ex.target : ''}" inputmode="numeric">
            </div>
            <input type="hidden" id="rec-name-${i}" value="${escapeHTML(g.name)}"><input type="hidden" id="rec-total-${i}" value="${g.total}">
        </div>`; }).join('')}
        <button onclick="applyRecovery()" style="margin-top:8px;">Restore ${newCount ? newCount + ' entries' : ''}${gl.length ? (newCount ? ' and ' : '') + 'dhikr commitments' : ''}</button>
        <div class="field-hint" style="margin-top:8px;">Totals only go up, entries already on this device are skipped, and nothing is sent back to the Sheet, so it's safe to run again.</div>`;
}

async function recoverFromSheet() {
    const el = document.getElementById('recover-result');
    el.innerHTML = '<div class="muted" style="padding:14px 0;">Fetching from your Google Sheet…</div>';
    try {
        const res = await fetch(`${GOOGLE_SHEETS_URL}?action=pull_email_logs&since=0`);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        renderRecoverPreview(normalizeRecoveredLogs(data), 'your Google Sheet');
    } catch (e) {
        el.innerHTML = `<div class="empty-state" style="margin-top:12px;">Couldn't read the Sheet (${escapeHTML(e.message || String(e))}).<br>Open the Sheet → File → Download → CSV, then tap Import.</div>`;
    }
}

// Some exports (the Apps Script "Export all" backup) dump every tab into one text file,
// separated by "## Sheet name: X" markers. Pull out just the raw log tab before parsing it as CSV.
function extractLogSection(text) {
    if (!/^##\s*Sheet name:/im.test(text)) return text; // a plain single-tab CSV — use as-is
    const lines = text.split(/\r?\n/);
    let start = -1, end = lines.length;
    for (let i = 0; i < lines.length; i++) {
        if (/^##\s*Sheet name:/i.test(lines[i])) {
            if (start === -1 && /rawlog|raw[\s_-]?log|^##\s*sheet name:\s*logs?$/i.test(lines[i])) { start = i + 1; continue; }
            if (start !== -1) { end = i; break; }
        }
    }
    if (start === -1) return text; // no obviously-named logs tab found; fall back to the whole thing
    return lines.slice(start, end).join('\n');
}

function recoverFromFile(event) {
    const file = event.target.files && event.target.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = e => {
        try {
            const text = String(e.target.result || '');
            const data = /^\s*[\[{]/.test(text) ? JSON.parse(text) : parseCSV(extractLogSection(text));
            renderRecoverPreview(normalizeRecoveredLogs(data), file.name);
        } catch (err) {
            document.getElementById('recover-result').innerHTML = `<div class="empty-state" style="margin-top:12px;">${escapeHTML(err.message || String(err))}</div>`;
        }
        event.target.value = '';
    };
    reader.readAsText(file);
}

function applyRecovery() {
    if (!recoverRows.length) return;
    if (!deenData.dhikr) deenData.dhikr = [];
    if (!deenData.quran) deenData.quran = [];
    // 1) Dhikr commitments
    const indexByName = {};
    document.querySelectorAll('.rec-pick').forEach(cb => {
        const i = cb.dataset.i;
        const name = document.getElementById('rec-name-' + i).value;
        const total = Number(document.getElementById('rec-total-' + i).value) || 0;
        let idx = deenData.dhikr.findIndex(d => (d.name || '').toLowerCase() === name.toLowerCase());
        if (idx >= 0) indexByName[name.toLowerCase()] = idx;
        if (!cb.checked) return;
        const tgtIn = parseInt(document.getElementById('rec-tgt-' + i).value, 10);
        const intention = document.getElementById('rec-int-' + i).value.trim();
        if (idx >= 0) {
            const d = deenData.dhikr[idx];
            d.target = tgtIn > 0 ? tgtIn : Math.max(d.target || 0, total);
            d.current = Math.min(d.target, Math.max(d.current || 0, total));
            if (intention) d.intention = intention;
            d.completed = d.current >= d.target;
        } else {
            const target = tgtIn > 0 ? tgtIn : total;
            deenData.dhikr.push({ id: 'dk' + Date.now().toString(36) + i, name, target, current: Math.min(total, target), intention, deadline: '', completed: total >= target });
            idx = deenData.dhikr.length - 1;
        }
        indexByName[name.toLowerCase()] = idx;
    });
    // 2) History entries (skipped if already present; never re-sent to the Sheet)
    let added = 0;
    recoverRows.filter(r => r.isNew).forEach(r => {
        const e = { id: r.id, timestamp: r.timestamp, category: 'deen', title: r.title, amount: r.amount, recovered: true };
        if (r.kind === 'dhikr') { e.actionType = 'complete'; const ix = indexByName[r.name.toLowerCase()]; e.taskId = ix != null ? 'dhikr-' + ix : 'dhikr-recovered'; }
        else if (r.kind === 'swalath') { e.actionType = 'deen_swalath'; e.taskId = 'swalath-direct'; }
        else if (r.kind === 'hizb') { e.actionType = 'deen_hizb'; e.taskId = 'hizb-direct'; }
        else if (r.kind === 'juz') { e.actionType = 'complete'; e.taskId = 'juz-recovered'; }
        else if (r.kind === 'qada') { e.actionType = 'deen_qada'; e.taskId = 'qada'; }
        activityHistory.push(e); added++;
        r.isNew = false;
    });
    // 3) Juz completions
    recoverRows.filter(r => r.kind === 'juz').forEach(r => {
        if (!deenData.quran.some(q => q.juz === r.juz && q.completed)) deenData.quran.push({ id: 'jz' + Date.now().toString(36) + r.juz, juz: r.juz, intention: '', completed: true });
    });
    // 4) Totals: recompute from the full history; only ever raise them
    const swRe = SWALATH_RE;
    let sw = 0, hz = 0;
    const rs = deenData.counterResets || {};
    const swFrom = Number(rs.swalath) || 0, hzFrom = Number(rs.hizb) || 0;   // respect "start afresh"
    activityHistory.forEach(h => {
        if (!h) return; const a = Number(h.amount) || 0; const t = Number(h.timestamp) || 0;
        if (h.actionType === 'deen_swalath') { if (t >= swFrom) sw += a; }
        else if (h.actionType === 'deen_hizb') { if (t >= hzFrom) hz += a; }
        else if (h.actionType === 'complete') { if (swRe.test(h.title || '') && t >= swFrom) sw += a; if (/hizb/i.test(h.title || '') && t >= hzFrom) hz += a; }
    });
    if (!deenData.swalathStats) deenData.swalathStats = { total: 0 };
    if (!deenData.quranStats) deenData.quranStats = { totalHizb: 0, totalJuz: 0, totalKhatm: 0 };
    deenData.swalathStats.total = Math.max(deenData.swalathStats.total || 0, sw);
    deenData.quranStats.totalHizb = Math.max(deenData.quranStats.totalHizb || 0, hz);
    deenData.quranStats.totalJuz = Math.floor(deenData.quranStats.totalHizb / 2);
    deenData.quranStats.totalKhatm = Math.floor(deenData.quranStats.totalHizb / 60);
    saveData(); render();
    closeModal('recover-modal');
    showToast(`Restored ${added} entries`, '✅');
}

Object.assign(window, { openDhikrEdit, saveDhikrEdit, openRecover, recoverFromSheet, recoverFromFile, applyRecovery, normalizeRecoveredLogs, parseCSV });

// ==========================================
// READ: Quran reader, books library, notes
// ==========================================
const QURAN_API = 'https://api.alquran.cloud/v1';
const JUZ_START = [[1,1],[2,142],[2,253],[3,93],[4,24],[4,148],[5,82],[6,111],[7,88],[8,41],[9,93],[11,6],[12,53],[15,1],[17,1],[18,75],[21,1],[23,1],[25,21],[27,56],[29,46],[33,31],[36,28],[39,32],[41,47],[46,1],[51,31],[58,1],[67,1],[78,1]];
const TR_LABEL = { 'en.sahih': 'Sahih International', 'ml.abdulhameed': 'Malayalam', 'ur.jalandhry': 'Urdu' };
function rd() {
    if (!readerData || typeof readerData !== 'object') readerData = {};
    if (!readerData.quran || typeof readerData.quran !== 'object') readerData.quran = { s: 1, a: 1, tr: 'en.sahih', reciter: 'ar.alafasy', size: 30, bsize: 19 };
    for (const k of ['bookmarks', 'notes', 'books', 'daily', 'pins']) if (!Array.isArray(readerData[k])) readerData[k] = [];
    return readerData;
}
const isArabic = t => /[؀-ۿ]/.test(String(t || ''));
const arNum = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
function setReadView(v) {
    if (!['quran', 'editorials', 'library', 'tracker', 'world', 'notes'].includes(v)) v = 'quran';
    localStorage.setItem('hisab_read_view', v);
    document.querySelectorAll('#read-view-pills .filter-pill').forEach(b => b.classList.toggle('active', b.dataset.rview === v));
    document.querySelectorAll('.read-view').forEach(x => x.classList.toggle('active', x.dataset.rview === v));
    renderRead();
}
let readViewInit = false;
function renderRead() {
    if (!readViewInit) { readViewInit = true; setReadView(localStorage.getItem('hisab_read_view') || 'quran'); return; }
    rd();
    renderQuranHome();
    renderBookList();
    renderReadNotes();
    renderTracker();
    if (localStorage.getItem('hisab_read_view') === 'world') renderWorld();
    if (localStorage.getItem('hisab_read_view') === 'editorials') renderEditorials();
    const bc = document.getElementById('rview-books-count'); if (bc) bc.innerText = readerData.books.length || '';
    const nc = document.getElementById('rview-notes-count'); if (nc) nc.innerText = (readerData.notes.length + readerData.bookmarks.length) || '';
}

// ---------- Quran data ----------
let surahList = null, quranMeta = null;
const surahCache = new Map();
async function getJSON(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    if (j && j.code && j.code !== 200) throw new Error(j.data || j.status || 'API error');
    return j.data;
}
async function loadSurahList() {
    if (surahList) return surahList;
    try { const c = JSON.parse(localStorage.getItem('hisab_surah_list') || 'null'); if (Array.isArray(c) && c.length === 114) return (surahList = c); } catch (e) { }
    const d = await getJSON(`${QURAN_API}/surah`);
    surahList = d.map(x => ({ number: x.number, name: x.name, englishName: x.englishName, meaning: x.englishNameTranslation, ayahs: x.numberOfAyahs, type: x.revelationType }));
    try { localStorage.setItem('hisab_surah_list', JSON.stringify(surahList)); } catch (e) { }
    return surahList;
}
// Global ayah number (1–6236) for surah:ayah, from the surah list.
function globalAyah(s, a) { let g = 0; for (let i = 0; i < s - 1; i++) g += (surahList[i] || {}).ayahs || 0; return g + a; }
async function loadQuranMeta() {
    if (quranMeta) return quranMeta;
    try { const c = JSON.parse(localStorage.getItem('hisab_quran_meta') || 'null'); if (c && Array.isArray(c.q) && c.q.length === 240) return (quranMeta = c); } catch (e) { }
    try {
        await loadSurahList();
        const d = await getJSON(`${QURAN_API}/meta`);
        const refs = (d.hizbQuarters && d.hizbQuarters.references) || [];
        if (refs.length !== 240) return null;
        quranMeta = { q: refs.map(r => globalAyah(r.surah, r.ayah)) }; // first global ayah of each quarter
        try { localStorage.setItem('hisab_quran_meta', JSON.stringify(quranMeta)); } catch (e) { }
        return quranMeta;
    } catch (e) { return null; }
}
// ---------- The Quran's Arabic text, kept on this device for reading without internet ----------
function quranDb() {
    return new Promise((res, rej) => { const r = indexedDB.open('hisab-quran', 1); r.onupgradeneeded = () => r.result.createObjectStore('surahs'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}
async function offlineSurah(s) {
    if (localStorage.getItem('hisab_quran_offline') !== '1') return null;
    try { const db = await quranDb(); return await new Promise(res => { const g = db.transaction('surahs').objectStore('surahs').get(Number(s)); g.onsuccess = () => res(g.result || null); g.onerror = () => res(null); }); } catch (e) { return null; }
}
let quranDownloading = false;
async function downloadQuranOffline() {
    if (quranDownloading) return; quranDownloading = true; renderQuranOffline('Downloading the Quran (Arabic text)…');
    try {
        await loadSurahList(); await loadQuranMeta();
        const d = await getJSON(`${QURAN_API}/quran/quran-uthmani`);
        if (!d || !Array.isArray(d.surahs) || d.surahs.length !== 114) throw new Error('incomplete download');
        renderQuranOffline('Saving on this device…');
        const db = await quranDb();
        await new Promise((res, rej) => {
            const tx = db.transaction('surahs', 'readwrite'), st = tx.objectStore('surahs');
            d.surahs.forEach(su => st.put(surahFromApi(su, null), su.number));
            tx.oncomplete = res; tx.onerror = () => rej(tx.error);
        });
        localStorage.setItem('hisab_quran_offline', '1');
        showToast('The whole Quran is on this device now. It opens without internet.', '📖');
    } catch (e) { console.warn(e); showToast("Couldn't download the Quran. Check your connection and try again.", '⚠️'); }
    quranDownloading = false; renderQuranOffline();
}
async function removeQuranOffline() {
    const ok = await showConfirmSheet('Remove the downloaded Quran from this device? Surahs will need internet to open again (ones you opened recently may still work).', { title: 'Remove offline Quran', icon: '📖', okText: 'Remove', danger: true });
    if (!ok) return;
    localStorage.removeItem('hisab_quran_offline');
    try { indexedDB.deleteDatabase('hisab-quran'); } catch (e) { }
    renderQuranOffline();
}
function renderQuranOffline(busy) {
    const el = document.getElementById('quran-offline'); if (!el) return;
    const have = localStorage.getItem('hisab_quran_offline') === '1';
    el.innerHTML = busy ? `<div class="q-off"><span class="q-off-ic">⬇</span><span>${escapeHTML(busy)}</span></div>`
        : have ? `<div class="q-off on"><span class="q-off-ic">✓</span><span><b>Quran available offline</b><small>The Arabic text opens without internet. Translations, word meanings and recitation still need it.</small></span><button class="btn-sm btn-soft" onclick="removeQuranOffline()">Remove</button></div>`
        : `<div class="q-off"><span class="q-off-ic">⬇</span><span><b>Read the Quran offline</b><small>Download the Arabic text once (about 3 MB) to open any surah without internet.</small></span><button class="btn-sm" onclick="downloadQuranOffline()">Download</button></div>`;
}
window.downloadQuranOffline = downloadQuranOffline; window.removeQuranOffline = removeQuranOffline;
function surahFromApi(ar, t) {
    const out = {
        number: ar.number, name: ar.name, englishName: ar.englishName, meaning: ar.englishNameTranslation, type: ar.revelationType,
        ayahs: ar.ayahs.map((x, i) => ({ g: x.number, a: x.numberInSurah, juz: x.juz, q: x.hizbQuarter, page: x.page, sajda: !!(x.sajda && (x.sajda === true || x.sajda.recommended || x.sajda.obligatory)), ar: x.text, tr: t && t.ayahs[i] ? t.ayahs[i].text : '' }))
    };
    // The first ayah carries the Bismillah in this text; it's shown once above the surah instead.
    if (ar.number !== 1 && ar.number !== 9 && out.ayahs[0]) {
        const words = out.ayahs[0].ar.replace(/^\uFEFF/, '').trim().split(/\s+/);
        if (words.length > 4 && /^بِسْمِ/.test(words[0])) out.ayahs[0].ar = words.slice(4).join(' ');
    }
    return out;
}
async function loadSurah(s, tr) {
    const key = s + '|' + (tr || '');
    if (surahCache.has(key)) return surahCache.get(key);
    // Arabic only and downloaded: no need for the network at all
    if (!tr) { const off = await offlineSurah(s); if (off) { surahCache.set(key, off); return off; } }
    let d;
    try { d = await getJSON(`${QURAN_API}/surah/${s}/editions/quran-uthmani${tr ? ',' + tr : ''}`); }
    catch (e) {
        const off = await offlineSurah(s);
        if (off) { showToast('No internet: showing the Arabic text from this device.', '📖'); return Object.assign({}, off, { offline: true }); }
        throw e;
    }
    const ar = d[0], t = d[1];
    const out = surahFromApi(ar, t);
    surahCache.set(key, out);
    return out;
}

// ---------- Quran home ----------
function renderQuranHome() {
    renderQuranOffline();
    const q = rd().quran;
    const cont = document.getElementById('quran-continue');
    if (cont) {
        const sl = surahList && surahList[q.s - 1];
        const set = quranPins().filter(p => p.s);
        cont.innerHTML = `<button class="open-reader-cta" onclick="openQuran(${q.s}, ${q.a})"><svg class="icon"><use href="#i-quran"/></svg><span><b>${q.opened ? 'Continue reading' : 'Start reading'}</b><small>Where you last had it open: ${sl ? `${escapeHTML(sl.englishName)} · ayah ${q.a}` : `Surah ${q.s} · ayah ${q.a}`}</small></span><svg class="icon icon-sm"><use href="#i-chevron-right"/></svg></button>
            ${q.played ? `<button class="pin-row" onclick="continueListening()"><span class="pin-dot">▶</span><span class="pin-info"><b>Continue listening</b><small>Last recited: ${escapeHTML(surahNm(q.played.s))} ${q.played.s}:${q.played.a} · ${markAge(q.played.at)}</small></span><span class="pin-go">Play ›</span></button>` : ''}
            <div class="pin-list">${quranPins().map(pinRow).join('')}</div>
            ${set.length ? '' : `<div class="field-hint" style="margin:6px 2px 0;">Tap 📍 in the reader to pin the ayah you stopped at. Each pin keeps its own place: for example your daily reading, your khatm and your study.</div>`}`;
    }
    renderDailySurahs();
    const jg = document.getElementById('quran-juz-grid');
    if (jg && !jg.dataset.built) { jg.dataset.built = '1'; jg.innerHTML = JUZ_START.map((x, i) => `<button data-juz="${i + 1}" onclick="openJuzPanel(${i + 1})">${i + 1}</button>`).join(''); }
    markPinnedJuz();
    const ded = document.getElementById('quran-dedications');
    if (ded) {
        const pending = (deenData.quran || []).map((d, i) => ({ d, i })).filter(x => !x.d.completed);
        ded.innerHTML = pending.length ? `<div class="card"><div class="card-head"><h3>Your Juz dedications</h3></div>${pending.map(({ d }) => `<div class="ded-row"><div><b>Juz ${d.juz}</b>${d.intention ? `<div class="muted" style="font-size:12.5px;">for ${escapeHTML(d.intention)}</div>` : ''}</div><button class="btn-sm btn-soft" onclick="openQuran(${JUZ_START[d.juz - 1][0]}, ${JUZ_START[d.juz - 1][1]})">Read</button></div>`).join('')}<div class="field-hint">When you finish reading a juz here, Hisab offers to mark its dedication complete.</div></div>` : '';
    }
    if (!surahList) loadSurahList().then(() => { renderSurahList(); renderQuranHome(); }).catch(() => { const el = document.getElementById('quran-surah-list'); if (el) el.innerHTML = `<div class="muted" style="font-size:13px;">Couldn't load the surah list. Check your connection and open this tab again.</div>`; });
    else renderSurahList();
}
// Each Juz opens a small panel: read the Juz, or jump to its two Hizbs and their quarters.
function sAFromGlobal(g) {
    let n = g;
    for (let i = 0; i < (surahList || []).length; i++) { const c = surahList[i].ayahs; if (n <= c) return [i + 1, n]; n -= c; }
    return [1, 1];
}
let openJuz = 0;
async function openJuzPanel(j) {
    const jg = document.getElementById('quran-juz-grid'); if (!jg) return;
    jg.querySelectorAll(':scope > button[data-juz]').forEach(b => b.classList.toggle('active', +b.dataset.juz === j && openJuz !== j));
    let panel = document.getElementById('juz-panel');
    if (openJuz === j) { openJuz = 0; if (panel) panel.remove(); return; }
    openJuz = j;
    if (!panel) { panel = document.createElement('div'); panel.id = 'juz-panel'; panel.className = 'juz-panel'; }
    // put the panel right after the row holding this Juz
    const btns = [...jg.querySelectorAll(':scope > button[data-juz]')], me = btns[j - 1], top = me.offsetTop;
    let last = me; for (const b of btns) if (b.offsetTop === top) last = b;
    last.after(panel);
    const st = JUZ_START[j - 1];
    panel.innerHTML = `<div class="jp-head"><b>Juz ${j}</b><button class="btn-sm" onclick="openQuran(${st[0]}, ${st[1]})">Read Juz ${j}</button></div><div class="muted" style="font-size:12.5px;">Loading the Hizbs…</div>`;
    await loadSurahList().catch(() => { });
    const meta = await loadQuranMeta();
    if (openJuz !== j) return;
    if (!meta || !surahList) { panel.querySelector('.muted').innerText = "Couldn't load the Hizbs. Check your connection."; return; }
    const lbl = ['Start', '¼', '½', '¾'];
    const hizb = h => {
        const qs = [0, 1, 2, 3].map(k => { const [s, a] = sAFromGlobal(meta.q[(h - 1) * 4 + k]); return { s, a, k }; });
        const sl = surahList[qs[0].s - 1];
        return `<div class="jp-hizb" data-hizb="${h}"><div class="jp-hname"><b>Hizb ${h}</b><small>${escapeHTML(sl ? sl.englishName : '')} ${qs[0].s}:${qs[0].a}</small></div>
            <div class="jp-qs">${qs.map(q => `<button data-q="${(h - 1) * 4 + q.k}" onclick="openQuran(${q.s}, ${q.a})" title="${quranLabel(q.s, q.a)}"><b>${lbl[q.k]}</b><small>${q.s}:${q.a}</small></button>`).join('')}</div></div>`;
    };
    panel.innerHTML = `<div class="jp-head"><b>Juz ${j}</b><button class="btn-sm" onclick="openQuran(${st[0]}, ${st[1]})">Read Juz ${j}</button></div>${hizb(j * 2 - 1)}${hizb(j * 2)}`;
    markPinnedHizbs(panel, j);
}
window.openJuzPanel = openJuzPanel;
function renderSurahList() {
    const el = document.getElementById('quran-surah-list'); if (!el || !surahList) return;
    const f = (document.getElementById('surah-filter')?.value || '').trim().toLowerCase();
    const list = surahList.filter(x => !f || String(x.number) === f || x.englishName.toLowerCase().includes(f) || (x.meaning || '').toLowerCase().includes(f) || x.name.includes(f));
    const daily = new Set(rd().daily.map(d => d.s));
    const pinsIn = {}; for (const p of quranPins()) if (p.s) (pinsIn[p.s] = pinsIn[p.s] || []).push(p);
    const pinTag = n => (pinsIn[n] || []).map(p => `<span class="pin-tag" style="--pc:${PIN_HEX[p.color] || PIN_HEX.green}">📍 ${escapeHTML(p.name)} · ${p.s}:${p.a}</span>`).join('');
    el.innerHTML = list.map(x => `<div class="surah-row-wrap ${pinsIn[x.number] ? 'pinned' : ''}" ${pinsIn[x.number] ? `style="--pc:${PIN_HEX[pinsIn[x.number][0].color] || PIN_HEX.green}"` : ''}><button class="surah-row" onclick="openQuran(${x.number}, 1)"><span class="sn">${x.number}</span><span class="se"><b>${escapeHTML(x.englishName)}</b><small>${escapeHTML(x.meaning || '')} · ${x.ayahs} ayahs</small>${pinTag(x.number)}</span><span class="sa" dir="rtl">${escapeHTML(x.name.replace(/^سُورَةُ\s*/, ''))}</span></button><button class="surah-star ${daily.has(x.number) ? 'on' : ''}" onclick="toggleDailySurah(${x.number})" aria-label="${daily.has(x.number) ? 'Remove from' : 'Add to'} daily surahs" title="${daily.has(x.number) ? 'In your daily surahs' : 'Add to daily surahs'}">${daily.has(x.number) ? '★' : '☆'}</button></div>`).join('') || `<div class="muted" style="font-size:13px;">No surah matches.</div>`;
}
async function quranSearch() {
    const q = document.getElementById('quran-search-q').value.trim(); const box = document.getElementById('quran-search-results');
    if (!q) { box.innerHTML = ''; return; }
    const ref = q.match(/^(\d{1,3})\s*[:.]\s*(\d{1,3})$/);
    if (ref) { openQuran(+ref[1], +ref[2]); return; }
    box.innerHTML = `<div class="muted" style="font-size:13px; padding:8px 2px;">Searching…</div>`;
    try {
        await loadSurahList();
        const ed = isArabic(q) ? 'quran-simple-clean' : (rd().quran.tr && rd().quran.tr.startsWith('en') ? rd().quran.tr : 'en.sahih');
        const d = await getJSON(`${QURAN_API}/search/${encodeURIComponent(q)}/all/${ed}`);
        const m = (d && d.matches) || [];
        box.innerHTML = m.length ? `<div class="muted" style="font-size:12.5px; margin:10px 2px 6px;">${d.count || m.length} ayahs found${m.length > 40 ? ' · showing 40' : ''}</div>` + m.slice(0, 40).map(x => `<button class="search-hit" onclick="openQuran(${x.surah.number}, ${x.numberInSurah})"><span class="sh-ref">${escapeHTML(x.surah.englishName)} ${x.surah.number}:${x.numberInSurah}</span><span class="sh-t" dir="auto">${escapeHTML(String(x.text).slice(0, 220))}</span></button>`).join('') : `<div class="muted" style="font-size:13px; padding:8px 2px;">No ayahs found.</div>`;
    } catch (e) { box.innerHTML = `<div class="muted" style="font-size:13px; padding:8px 2px;">${/404/.test(e.message) ? 'No ayahs found.' : "Couldn't search right now. Check your connection."}</div>`; }
}


// ---------- Quran reader ----------
// Quarters read this session, as a fraction of each quarter.
function sessionQuarters() {
    if (!qState || !qState.read.size) return { quarters: 0, total: 0, byQ: new Map() };
    const byQ = new Map();
    if (quranMeta && quranMeta.q) {
        const starts = quranMeta.q;
        for (const g of qState.read) {
            let lo = 0, hi = 239; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= g) lo = mid; else hi = mid - 1; }
            byQ.set(lo + 1, (byQ.get(lo + 1) || 0) + 1);
        }
        let quarters = 0;
        for (const [q, n] of byQ) { const size = (q < 240 ? starts[q] : 6237) - starts[q - 1]; const f = Math.min(1, n / size); byQ.set(q, f); quarters += f; }
        return { quarters, total: qState.read.size, byQ };
    }
    // Offline fallback: share of the quarter's ayahs that were loaded in this session.
    const readByQ = new Map();
    document.querySelectorAll('#reader-body [data-g]').forEach(el => { const g = Number(el.dataset.g); if (qState.read.has(g)) readByQ.set(Number(el.dataset.q), (readByQ.get(Number(el.dataset.q)) || 0) + 1); });
    let quarters = 0;
    for (const [q, n] of readByQ) { const size = (qState.totals.get(q) || new Map()).size || n; const f = Math.min(1, n / size); byQ.set(q, f); quarters += f; }
    return { quarters, total: qState.read.size, byQ };
}
const roundQuarter = x => Math.max(x > 0 ? 1 : 0, Math.round(x));
function ayahObj(a) { return qState && qState.data && qState.data.ayahs.find(x => x.a === a); }
function quranLabel(s, a) { const sl = surahList && surahList[s - 1]; return `${sl ? sl.englishName : 'Surah ' + s} ${s}:${a}`; }
function copyAyah(a) {
    const x = ayahObj(a); if (!x) return;
    copyText(`${x.ar}\n${x.tr ? x.tr + '\n' : ''}— ${quranLabel(qState.s, a)}`);
    document.querySelectorAll('#reader-body .ay-actions').forEach(el => el.remove());
}
function noteAyah(a) {
    const x = ayahObj(a); if (!x) return;
    document.querySelectorAll('#reader-body .ay-actions').forEach(el => el.remove());
    openReadNote({ quote: x.tr ? `${x.ar}\n${x.tr}` : x.ar, src: { type: 'quran', s: qState.s, a }, label: quranLabel(qState.s, a) });
}
function setQuranTranslation(v) { rd().quran.tr = v; if (readerMode === 'quran' && qState) openQuran(qState.s, rd().quran.a); }
function setReciter(v) { rd().quran.reciter = v; if (recite.playing) { const a = recite.a; stopRecitation(); playFrom(a); } }


// ==========================================
// Kindle-style reader: pages, themes, highlights, dictionary
// ==========================================
let readerMode = null; // 'quran' | 'book'
let qState = null, bState = null;
const pager = { page: 0, pages: 1, step: 0, rtl: false, shownAt: 0 };
function rv() {
    const R = rd();
    if (!R.view || typeof R.view !== 'object') R.view = { layout: 'pages', theme: 'auto', font: 'literata', arFont: 'amiri', size: R.quran.bsize || 19, qsize: R.quran.size || 30, lh: 1.6, margin: 'm', wpm: 0 };
    return R.view;
}
const isPaged = () => scanMode() || rv().layout !== 'scroll';
// A scanned book (pages are pictures): shown page by page, never in columns.
function scanMode() { return typeof readerMode !== 'undefined' && readerMode === 'book' && typeof bState !== 'undefined' && !!(bState && bState.scan); }
const $r = id => document.getElementById(id);
function flowEl() { return $r('page-flow'); }
function setFlow(html) { const f = flowEl(); f.classList.remove('scan'); f.innerHTML = html; }
function readerTheme() {
    const t = rv().theme;
    if (t && t !== 'auto') return t;
    return document.documentElement.getAttribute('data-theme') === 'dark' ? 'black' : 'white';
}
function applyReaderLook() {
    const v = rv(), r = $r('reader'), body = $r('reader-body');
    r.dataset.rtheme = readerTheme();
    updateThemeButton();
    r.classList.toggle('wbw-lines', wbwMode() === 'lines');
    r.dataset.font = v.font || 'literata';
    r.dataset.arfont = v.arFont || 'amiri';
    r.classList.toggle('paged', isPaged());
    body.style.setProperty('--b-size', (v.size || 19) + 'px');
    body.style.setProperty('--q-size', (v.qsize || 30) + 'px');
    body.style.setProperty('--r-lh', v.lh || 1.6);
    const narrow = window.innerWidth < 640;
    const M = { s: narrow ? 14 : 24, m: narrow ? 22 : 48, l: narrow ? 34 : 90 }[v.margin || 'm'];
    body.style.setProperty('--r-margin', M + 'px');
    renderReaderSettings();
}
function openReaderShell(mode) {
    readerMode = mode;
    const r = $r('reader');
    r.classList.add('open', 'chrome'); r.setAttribute('aria-hidden', 'false');
    r.classList.toggle('mode-quran', mode === 'quran'); r.classList.toggle('mode-book', mode === 'book');
    document.body.classList.add('reader-open');
    lockPageZoom(true);
    $r('reader-settings').hidden = true; $r('reader-find').hidden = true;
    applyReaderLook();
    r.classList.toggle('hl-mode', !!rv().hlMode);
    setTimeout(maybeShowReaderTips, 600);
    if (!r.dataset.hist && history.pushState) { history.pushState({ reader: 1, tab: localStorage.getItem('hisab_active_tab') || 'read' }, '', '#read'); r.dataset.hist = '1'; }
    clearTimeout(pager.chromeTimer); pager.chromeTimer = setTimeout(() => { if (isPaged() && $r('reader-settings').hidden && $r('reader-find').hidden && !$r('reader-foot').contains(document.activeElement)) setChrome(false); }, 2500);
}
function closeReader(fromPop) {
    lastMilestonePage = ''; milestoneLast = { i: -1, at: 0 };
    const r = $r('reader'); if (!r.classList.contains('open')) return;
    markPageRead();
    // Recitation keeps playing after the reader closes (and with the screen off); a mini player controls it.
    if (recite.playing) setTimeout(showQuranMini, 0); else stopRecitation();
    saveReaderPosition();
    hideSelTools(true);
    r.classList.remove('open'); r.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('reader-open');
    lockPageZoom(false);
    const had = r.dataset.hist; delete r.dataset.hist;
    if (had && !fromPop) { try { swallowNextPop = Date.now(); history.back(); } catch (e) { swallowNextPop = 0; } }
    const hadSession = readerMode === 'quran' && qState && sessionQuarters().total > 0 && !qState.logged;
    readerMode = null;
    if (scan.doc) { try { scan.doc.destroy(); } catch (e) { } scan.doc = null; scan.cache.clear(); }
    saveData();
    if (document.getElementById('tab-read')?.classList.contains('active')) renderRead();
    if (hadSession) setTimeout(() => showToast('Read some Quran? Open it again and tap "Log reading" to add it to your hizb.', '📖'), 300);
}
function isReaderOpen() { return $r('reader')?.classList.contains('open'); }
function setChrome(on) { const r = $r('reader'); r.classList.toggle('chrome', on); if (!on) { $r('reader-settings').hidden = true; $r('reader-find').hidden = true; } }
function toggleChrome() { clearTimeout(pager.chromeTimer); setChrome(!$r('reader').classList.contains('chrome')); }

// ---------- Display settings (Aa) ----------
function toggleReaderSettings() { clearTimeout(pager.chromeTimer); const el = $r('reader-settings'); el.hidden = !el.hidden; $r('reader-find').hidden = true; renderReaderSettings(); }
function renderReaderSettings() {
    const el = $r('reader-settings'); if (!el || el.hidden) return;
    const v = rv(), q = rd().quran, quran = readerMode === 'quran';
    const seg = (key, opts, cur) => `<div class="rs-seg">${opts.map(([val, label]) => `<button class="${String(cur) === String(val) ? 'on' : ''}" onclick="setReaderOpt('${key}', '${val}')">${label}</button>`).join('')}</div>`;
    el.innerHTML = `
        <div class="rs-themes">${[['white', 'White'], ['sepia', 'Sepia'], ['green', 'Green'], ['black', 'Black']].map(([t, l]) => `<button class="rs-theme t-${t} ${readerTheme() === t ? 'on' : ''}" onclick="setReaderOpt('theme', '${t}')"><span>Aa</span><small>${l}</small></button>`).join('')}</div>
        <div class="rs-row"><span>Size</span><div class="rs-size"><button onclick="readerFont(-1)" aria-label="Smaller">A</button><b>${quran ? v.qsize : v.size}</b><button onclick="readerFont(1)" aria-label="Bigger" style="font-size:20px;">A</button></div></div>
        ${quran ? '' : `<div class="rs-row"><span>Font</span>${seg('font', [['literata', '<span style="font-family:Literata,serif">Literata</span>'], ['georgia', '<span style="font-family:Georgia,serif">Georgia</span>'], ['sans', '<span style="font-family:Hanken Grotesk,sans-serif">Sans</span>']], v.font)}</div>`}
        <div class="rs-row"><span>Arabic font</span>${seg('arFont', [['amiri', '<span style="font-family:Amiri,serif">أميري</span>'], ['naskh', '<span style="font-family:Noto Naskh Arabic,serif">نسخ</span>']], v.arFont)}</div>
        <div class="rs-row"><span>Spacing</span>${seg('lh', [['1.4', '≡'], ['1.6', '☰'], ['1.9', '⫶']], v.lh)}</div>
        <div class="rs-row"><span>Margins</span>${seg('margin', [['s', '▯ Narrow'], ['m', '▭ Normal'], ['l', '▢ Wide']], v.margin)}</div>
        <div class="rs-row"><span>Layout</span>${seg('layout', [['pages', 'Pages'], ['scroll', 'Scroll']], v.layout)}</div>
        ${quran ? `<div class="rs-row"><span>Word meanings</span>${seg('wbw', [['off', 'Off'], ['tap', 'Double-tap a word'], ['lines', 'Under words']], wbwMode())}</div>` : ''}
        ${quran ? `<div class="rs-row"><span>Translation</span><select onchange="setQuranTranslation(this.value)">${[['en.sahih', 'English · Sahih International'], ['ml.abdulhameed', 'Malayalam · Abdul Hameed & Kunhi Mohammed'], ['ur.jalandhry', 'Urdu · Jalandhry'], ['', 'None (Mushaf: Arabic only)']].map(([k, l]) => `<option value="${k}" ${(q.tr || '') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="rs-row"><span>Reciter</span><select id="reader-reciter" onchange="setReciter(this.value)">${[['ar.alafasy', 'Mishary Alafasy'], ['ar.abdulbasitmurattal', 'Abdul Basit (murattal)'], ['ar.husary', 'Mahmoud Khalil Al-Husary'], ['ar.minshawi', 'Muhammad Siddiq Al-Minshawi']].map(([k, l]) => `<option value="${k}" ${(q.reciter || 'ar.alafasy') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>` : ''}`;
}
function setReaderOpt(key, val) {
    if (key === 'wbw') return setWbw(val);
    if (key === 'theme') { rv().theme = val; applyReaderLook(); return; } // colours don't move the text
    const anchor = readingSpot();
    rv()[key] = val;
    applyReaderLook();
    repaginate(anchor);
}
function readerFont(d) {
    if (scanMode()) return scanZoom(d > 0 ? Math.pow(1.15, d) : Math.pow(1 / 1.15, -d));
    if (!d) return;
    const v = rv(), anchor = readingSpot();
    if (readerMode === 'quran') v.qsize = Math.max(20, Math.min(56, (v.qsize || 30) + d * 2));
    else v.size = Math.max(13, Math.min(34, (v.size || 19) + d));
    applyReaderLook(); repaginate(anchor);
    clearTimeout(pager.sizeT); const sb = $r('reader-sizebadge');
    if (sb) { sb.textContent = `Text size ${readerMode === 'quran' ? v.qsize : v.size}`; sb.hidden = false; pager.sizeT = setTimeout(() => { sb.hidden = true; }, 900); }
}

// ---------- Pagination ----------
function repaginate(anchorEl, atEnd) {
    const body = $r('reader-body'), flow = flowEl();
    if (!body || !flow) return;
    if (scanMode()) { scanRender(bState.ch); return; }
    if (!isPaged()) {
        flow.style.cssText = '';
        if (anchorEl && anchorEl.node) anchorEl = anchorEl.el;
        requestAnimationFrame(() => { if (anchorEl && anchorEl.scrollIntoView) anchorEl.scrollIntoView({ block: 'start' }); else if (atEnd) body.scrollTop = body.scrollHeight; onPageShown(); });
        return;
    }
    const W = body.clientWidth, H = body.clientHeight;
    const M = parseFloat(getComputedStyle(body).getPropertyValue('--r-margin')) || 22;
    const cols = W >= 1000 ? 2 : 1;
    const gap = Math.max(2 * M, 40);
    const flowW = Math.min(W - 2 * M, cols === 2 ? 1400 : 760);
    const colW = (flowW - (cols - 1) * gap) / cols;
    flow.style.width = flowW + 'px';
    flow.style.height = Math.max(200, H - 64) + 'px';
    flow.style.columnWidth = colW + 'px';
    flow.style.columnGap = gap + 'px';
    flow.style.transform = 'none';
    pager.step = flowW + gap;
    pager.rtl = getComputedStyle(flow).direction === 'rtl';
    pager.pages = Math.max(1, Math.round((flow.scrollWidth + gap) / pager.step));
    let p = 0;
    if (atEnd) p = pager.pages - 1;
    else if (anchorEl && anchorEl.node) { const pg = anchorEl.node.isConnected ? pageOfChar(anchorEl.node, anchorEl.offset) : -1; p = pg >= 0 ? Math.min(pager.pages - 1, pg) : elPage(anchorEl.el); }
    else if (anchorEl) p = elPage(anchorEl);
    goPage(p, true);
}
function elPage(el) {
    if (!el || !isPaged()) return 0;
    return Math.max(0, Math.min(pager.pages - 1, pageSpan(el)[0]));
}
function goPage(p, silent) {
    if (scanMode()) return scanGo(p);
    const flow = flowEl();
    if (!isPaged()) return;
    if (p >= pager.pages) return turnPast(1);
    if (p < 0) return turnPast(-1);
    if (!silent && p > pager.page) { noteReadingSpeed(); markPageRead(); }
    if (!silent) pager.spot = null; // you moved on: the next change starts from the new page
    pager.page = p;
    flow.style.transform = `translateX(${(pager.rtl ? 1 : -1) * p * pager.step}px)`;
    pager.shownAt = Date.now();
    onPageShown();
}
// Past the last page: next chapter / surah. Before the first page: the previous one.
function turnPast(dir) {
    markPageRead();
    if (readerMode === 'quran' && qState) {
        if (dir > 0 && qState.s < 114) openQuran(qState.s + 1, 1);
        else if (dir < 0 && qState.s > 1) openQuran(qState.s - 1, 0, true);
        else showToast(dir > 0 ? 'End of the Quran' : 'Start of the Quran', '📖');
    } else if (readerMode === 'book' && bState) {
        const n = bState.book.chapters.length;
        if (dir > 0 && bState.ch < n - 1) renderBookChapter(bState.ch + 1, 0);
        else if (dir < 0 && bState.ch > 0) renderBookChapter(bState.ch - 1, 0, true);
        else if (dir > 0) offerFinishBook();
    }
}
function offerFinishBook() {
    showConfirmSheet(`You've reached the end of "${bState.book.title}".`, { title: 'End of the book', icon: '📚', okText: 'Mark as finished', cancelText: 'Keep reading' }).then(ok => { if (ok) markBookFinished(); });
}
function nextPage() { if (isPaged()) goPage(pager.page + 1); else $r('reader-body').scrollBy({ top: $r('reader-body').clientHeight * 0.9, behavior: 'smooth' }); }
function prevPage() { if (isPaged()) goPage(pager.page - 1); else $r('reader-body').scrollBy({ top: -$r('reader-body').clientHeight * 0.9, behavior: 'smooth' }); }
// Elements (ayahs / paragraphs) on the page now showing.
// Worked out from the layout, not from where things are on screen, so it's right even mid page-turn.
function pageSpan(el) {
    const fr = flowEl().getBoundingClientRect(), er = el.getBoundingClientRect();
    const xs = pager.rtl ? fr.right - er.right : er.left - fr.left;
    const xe = pager.rtl ? fr.right - er.left : er.right - fr.left;
    return [Math.floor((xs + 2) / pager.step), Math.floor((xe - 3) / pager.step)];
}
function elementsOnPage() {
    const els = [...flowEl().querySelectorAll('[data-src]')];
    if (scanMode()) return els;
    if (isPaged() && pager.step) return els.filter(el => { const [a, b] = pageSpan(el); return a <= pager.page && b >= pager.page; });
    const br = $r('reader-body').getBoundingClientRect();
    return els.filter(el => { const r = el.getBoundingClientRect(); return r.bottom > br.top + 2 && r.top < br.bottom - 2; });
}
function currentAnchor() { return elementsOnPage()[0] || null; }
// Which page a character sits on.
function pageOfChar(node, i) {
    try {
        const r = document.createRange(); r.setStart(node, i); r.setEnd(node, Math.min(node.length, i + 1));
        const rc = r.getClientRects()[0] || r.getBoundingClientRect(), fr = flowEl().getBoundingClientRect();
        if (!rc || (!rc.width && !rc.height)) return -1;
        const x = pager.rtl ? fr.right - rc.right : rc.left - fr.left;
        return Math.floor((x + 2) / pager.step);
    } catch (e) { return -1; }
}
// The exact first word on the page you're reading, so a change of text size, font or layout
// brings you back to that word — not to the start of a paragraph that began a page earlier.
function readingSpot() {
    const els = elementsOnPage(); if (!els.length) return null;
    if (!isPaged() || !pager.step) return els[0];
    // keep the same word through several changes in a row (bigger, bigger, smaller…) so the place doesn't drift
    const k = pager.spot;
    if (k && k.node.isConnected && pageOfChar(k.node, k.offset) === pager.page) return k;
    const spot = findSpot(els);
    pager.spot = spot && spot.node ? spot : null;
    return spot;
}
function findSpot(els) {
    for (const el of els) {
        const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: n => n.data.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT });
        let n;
        while ((n = w.nextNode())) {
            const last = pageOfChar(n, n.length - 1);
            if (last < pager.page) continue; // all of this text is on earlier pages
            let lo = 0, hi = n.length - 1;
            while (lo < hi) { const mid = (lo + hi) >> 1; const pg = pageOfChar(n, mid); if (pg >= pager.page || pg < 0) hi = mid; else lo = mid + 1; }
            return { node: n, offset: lo, el };
        }
    }
    return els[0];
}
function revealElement(el) {
    if (!el) return;
    if (isPaged()) { const p = elPage(el); if (p !== pager.page) goPage(p, true); }
    else el.scrollIntoView({ block: 'center', behavior: 'smooth' });
}
function onPageShown() {
    hideSelTools(true);
    closeAyahBar();
    if (readerMode === 'quran' && qState) { showPlayedMark(); checkMilestonesOnPage(); }
    const on = elementsOnPage();
    const first = on[0];
    if (readerMode === 'quran' && qState && first) { const Q = rd().quran, ns = Number(first.dataset.s), na = Number(first.dataset.a); if (Q.s !== ns || Q.a !== na) { Q.s = ns; Q.a = na; Q.at = Date.now(); savePlaceSoon(); } }
    if (readerMode === 'book' && bState) trackBookProgress(first);
    // bookmark ribbon
    const bmd = on.some(el => isBookmarked(el));
    $r('reader-bm').classList.toggle('on', bmd);
    $r('reader-ribbon').classList.toggle('on', bmd);
    renderReaderStatus(on);
    renderReaderFoot();
    clearTimeout(pager.dwell);
    pager.dwell = setTimeout(() => markPageRead(true), 4000); // reading a page for a few seconds counts
}
function isBookmarked(el) {
    const B = rd().bookmarks;
    if (el.dataset.src === 'quran') return B.some(b => b.type === 'quran' && b.s === Number(el.dataset.s) && b.a === Number(el.dataset.a));
    return bState && B.some(b => b.bookId === bState.id && b.ch === bState.ch && b.p === Number(el.dataset.p));
}
function markPageRead(dwelt) {
    if (readerMode === 'book' && bState) { if (dwelt === true && Number.isInteger(bState.ch)) noteBookReading(); return; } // books: only pages you stayed on
    if (readerMode !== 'quran' || !qState) return;
    let added = false;
    for (const el of elementsOnPage()) {
        const g = Number(el.dataset.g); if (!g || qState.read.has(g)) continue;
        qState.read.add(g); qState.lastRead = { s: Number(el.dataset.s), a: Number(el.dataset.a) }; added = true;
    }
    checkDailyEnd(elementsOnPage());
    if (added) renderReaderFoot();
}
// Reading speed, learned from how long you stay on each page (for "min left in chapter").
function noteReadingSpeed() {
    if (!pager.shownAt || readerMode !== 'book') return;
    const secs = (Date.now() - pager.shownAt) / 1000; if (secs < 6 || secs > 600) return;
    const words = elementsOnPage().reduce((a, el) => a + (el.textContent.trim().split(/\s+/).length || 0), 0); if (words < 30) return;
    const wpm = words / (secs / 60), v = rv();
    v.wpm = v.wpm ? Math.round(v.wpm * 0.8 + wpm * 0.2) : Math.round(wpm);
}
function renderReaderStatus(on) {
    const st = $r('reader-status'); if (!st) return;
    on = on || elementsOnPage();
    let left = '', right = '';
    const pg = isPaged() ? `Page ${pager.page + 1} of ${pager.pages}` : '';
    if (readerMode === 'quran' && qState && on[0]) {
        const a = ayahObj(Number(on[0].dataset.a));
        left = recite.playing ? `▶ Reciting ${recite.s}:${recite.a}` : a ? `Juz ${a.juz} · Hizb ${Math.ceil(a.q / 4)}` : '';
        right = [`${qState.s}:${on[0].dataset.a}`, pg].filter(Boolean).join(' · ');
    } else if (scanMode()) {
        const n = bState.pages;
        left = bState.zoom > 1 ? `Zoom ${Math.round(bState.zoom * 100)}% · double-tap to fit` : (bState.ch >= n - 1 ? 'End of book' : '');
        right = [bookGoalBadge(), `Page ${bState.ch + 1} of ${n} · ${Math.round((bState.ch + 1) / n * 100)}%`].filter(Boolean).join(' · ');
    } else if (readerMode === 'book' && bState) {
        const ch = bState.book.chapters, i = bState.ch;
        ensureBookWords();
        const total = bState.cw[ch.length], before = bState.cw[i], here = bState.cw[i + 1] - bState.cw[i];
        const frac = isPaged() ? (pager.pages > 1 ? pager.page / (pager.pages - 1) : 1) : (() => { const b = $r('reader-body'); return b.scrollHeight > b.clientHeight ? b.scrollTop / (b.scrollHeight - b.clientHeight) : 1; })();
        const pct = Math.min(100, Math.round((before + here * frac) / Math.max(1, total) * 100));
        const wpm = rv().wpm || 200, left_words = here * (1 - frac);
        const mins = Math.ceil(left_words / wpm);
        left = frac >= 0.999 ? (i < ch.length - 1 ? 'End of chapter' : 'End of book') : `${mins < 1 ? 'Less than a minute' : mins + ' min'} left in chapter${rv().wpm ? '' : ''}`;
        right = [bookGoalBadge(), pg, pct + '%'].filter(Boolean).join(' · ');
    }
    st.innerHTML = `<span>${escapeHTML(left)}</span><span>${escapeHTML(right)}</span>`;
}
function renderReaderFoot() {
    const f = $r('reader-foot'); if (!f) return;
    const v = rv();
    const tools = `<div class="rf-tools">
        <button class="rf-tool" onclick="readerFont(-1)" aria-label="Smaller text"><span style="font-size:13px;">A−</span></button>
        <button class="rf-tool" onclick="readerFont(1)" aria-label="Bigger text"><span style="font-size:18px;">A+</span></button>
        <button class="rf-tool ${v.hlMode ? 'on' : ''}" onclick="toggleHighlighter()" aria-label="Highlighter" aria-pressed="${v.hlMode ? 'true' : 'false'}">🖍️<span class="rf-dot sw-${v.hlColor || 'yellow'}"></span></button>
        ${v.hlMode ? ['yellow', 'blue', 'pink', 'orange'].map(c => `<button class="sw sw-${c} ${(v.hlColor || 'yellow') === c ? 'on' : ''}" onclick="setHlColor('${c}')" aria-label="${c}"></button>`).join('') : `<button class="rf-tool" onclick="toggleReaderSettings()" aria-label="More display settings">Aa</button>`}
    </div>`;
    const scrub = isPaged() && pager.pages > 1 ? `<input type="range" class="rf-scrub" min="1" max="${pager.pages}" value="${pager.page + 1}" ${pager.rtl ? 'dir="rtl"' : ''} oninput="goPage(Number(this.value) - 1, true); markPageReadLater()" aria-label="Page">` : '';
    if (readerMode === 'quran' && qState) {
        const est = sessionQuarters(), n = qState.read.size;
        f.innerHTML = `${tools}${scrub}<div class="rf-row">
            <select class="rf-chapters" onchange="openQuran(Number(this.value), 1)" aria-label="Go to surah">${(surahList || []).map(x => `<option value="${x.number}" ${x.number === qState.s ? 'selected' : ''}>${x.number}. ${escapeHTML(x.englishName)}</option>`).join('')}</select>
            <button class="rf-tool rf-ar ${rd().quran.tr ? '' : 'on'}" onclick="toggleArabicOnly()" aria-label="Arabic only" title="Arabic only (no translation)">ع</button>
            <button class="rf-tool rf-ar ${wbwMode() !== 'off' ? 'on' : ''}" onclick="toggleWbw()" aria-label="Word meanings" title="Double-tap a word for its meaning">ع<small>?</small></button>
            <button class="rf-tool rf-pin ${quranPins().some(p => p.s === qState.s) ? 'on' : ''}" onclick="openLastReadPicker()" aria-label="Pin where I stopped" title="Pin the ayah you stopped at">📍</button>
            <button class="btn-icon" onclick="toggleRecitation()" aria-label="Recite" id="reader-play"><svg class="icon"><use href="#i-${recite.playing ? 'pause' : 'play'}"/></svg></button>
            <button class="rf-log" onclick="openQuranLog()"><svg class="icon icon-sm"><use href="#i-check"/></svg>Log reading${n ? ` <small>${n} ayah${n === 1 ? '' : 's'}${est.quarters ? ' · ≈' + fmtNum(roundQuarter(est.quarters) / 4) + ' hizb' : ''}</small>` : ''}</button>
        </div>`;
    } else if (scanMode()) {
        const n = bState.pages;
        f.innerHTML = `<div class="rf-tools">
            <button class="rf-tool" onclick="scanZoom(1 / 1.4)" aria-label="Zoom out"><span style="font-size:18px;">−</span></button>
            <button class="rf-tool" onclick="scanZoom(1.4)" aria-label="Zoom in"><span style="font-size:18px;">＋</span></button>
            <button class="rf-tool" onclick="scanZoom(0)" aria-label="Fit page">⤢</button>
            <button class="rf-tool" onclick="toggleReaderSettings()" aria-label="Colours">Aa</button>
            <button class="rf-tool rf-ocr ${bState.textView ? 'on' : ''}" onclick="toggleScanText()" aria-label="Page as text" title="Turn this page into text">📝 Text</button>
            <button class="btn-icon" onclick="openScanFind()" aria-label="Search in this book"><svg class="icon"><use href="#i-search"/></svg></button>
        </div>
        ${ocrRun.bookId === bState.id && ocrRun.on ? `<div class="ocr-run">Converting the book to text: page ${ocrRun.done} of ${bState.pages} <button class="link-btn" onclick="stopBookOcr()">Stop</button></div>` : ''}
        <input type="range" class="rf-scrub" min="1" max="${n}" value="${bState.ch + 1}" ${pager.rtl ? 'dir="rtl"' : ''} oninput="scanScrubTo(Number(this.value) - 1)" onchange="scanGo(Number(this.value) - 1)" aria-label="Page">
        <div class="rf-row"><label class="rf-goto">Page <input type="number" min="1" max="${n}" value="${bState.ch + 1}" onchange="scanGo(Number(this.value) - 1)" aria-label="Go to page"> of ${n}</label>
        ${bState.ch >= n - 1 ? `<button class="rf-log" onclick="markBookFinished()">I finished this book</button>` : ''}</div>`;
    } else if (readerMode === 'book' && bState && (bState.book.toc || bState.book.chapters.length > 300)) {
        const bk = bState.book, n = bk.chapters.length;
        f.innerHTML = `${tools}
        <input type="range" class="rf-scrub" min="1" max="${n}" value="${bState.ch + 1}" dir="rtl" onchange="renderBookChapter(Number(this.value) - 1, 0)" aria-label="Book page">
        <div class="rf-row">
            <button class="rf-log" onclick="openBookToc()">☰ ${bk.toc ? 'الفهرس · Contents' : 'Chapters'}</button>
            ${bk.pagesBook ? `<button class="rf-tool" onclick="openBookGoto()" aria-label="Go to page" title="Go to a volume and page">ص #</button>` : ''}
            ${bk.lang === 'ar' ? `<button class="rf-tool rf-ar ${rv().noTashkeel ? '' : 'on'}" onclick="toggleTashkeel()" aria-label="Tashkeel" title="Show or hide tashkeel (harakat)">${rv().noTashkeel ? 'ع' : 'عَ'}</button>` : ''}
            <button class="btn-icon" onclick="openBookFind()" aria-label="Search in this book"><svg class="icon"><use href="#i-search"/></svg></button>
        </div>`;
    } else if (readerMode === 'book' && bState) {
        const ch = bState.book.chapters;
        f.innerHTML = `${tools}${scrub}<div class="rf-row">
            <select class="rf-chapters" onchange="renderBookChapter(Number(this.value), 0)" aria-label="Go to chapter">${ch.map((x, i) => `<option value="${i}" ${i === bState.ch ? 'selected' : ''}>${i + 1}. ${escapeHTML((x.title || 'Part ' + (i + 1)).slice(0, 60))}</option>`).join('')}</select>
            ${bState.book.lang === 'ar' ? `<button class="rf-tool rf-ar ${rv().noTashkeel ? '' : 'on'}" onclick="toggleTashkeel()" aria-label="Tashkeel" title="Show or hide tashkeel (harakat)">${rv().noTashkeel ? 'ع' : 'عَ'}</button>` : ''}
            <button class="btn-icon" onclick="openBookFind()" aria-label="Search in this book"><svg class="icon"><use href="#i-search"/></svg></button>
        </div>`;
    }
}
let markLaterT = 0;
function markPageReadLater() { clearTimeout(markLaterT); markLaterT = setTimeout(onPageShown, 150); }

// ---------- Taps, swipes and keys ----------
(function wireReaderInput() {
    const stage = document.getElementById('reader-stage'); if (!stage) return setTimeout(wireReaderInput, 50);
    // Swipe left / right to turn the page. Touch events, not pointer events: on phones the browser
    // cancels the pointer as soon as a finger moves sideways, so a pointer swipe never finished.
    let sx = 0, sy = 0, st = 0, swiped = false, track = false;
    stage.addEventListener('touchstart', e => {
        track = e.touches.length === 1 && !e.target.closest('button, a, select, input, .dict-card, .sel-tools');
        if (!track) return;
        sx = e.touches[0].clientX; sy = e.touches[0].clientY; st = Date.now(); swiped = false;
    }, { passive: true });
    stage.addEventListener('touchmove', e => { if (e.touches.length > 1) track = false; }, { passive: true });
    stage.addEventListener('touchend', e => {
        if (!track || !e.changedTouches.length) return; track = false;
        const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
        if (Math.abs(dx) < 45 || Math.abs(dx) < Math.abs(dy) * 1.3 || Date.now() - st > 900) return;
        if (String(window.getSelection()).trim()) return; // dragging a selection handle, not swiping
        if (scanMode() && !bState.textView && bState.zoom > 1.02) return; // zoomed into a page: the finger moves around it
        swiped = true; setTimeout(() => { swiped = false; }, 400);
        const rtl = isPaged() && pager.rtl, forward = dx < 0 ? !rtl : rtl;
        $r('dict-card').hidden = true;
        if (isPaged()) { forward ? nextPage() : prevPage(); setChrome(false); }
        else turnPast(forward ? 1 : -1); // scrolling layout: swipe to the next / previous surah or chapter
        if (typeof triggerHaptic === 'function') triggerHaptic(8);
    }, { passive: true });
    // Meanings open on a DOUBLE tap on a word, so a single tap still turns pages and shows the bars.
    let pendingTap = null, lastPointer = 'touch';
    stage.addEventListener('pointerdown', e => { lastPointer = e.pointerType || 'touch'; }, { passive: true });
    stage.addEventListener('click', e => {
        if (swiped) { swiped = false; return; }
        if (Date.now() - ayahPressAt < 700) return; // the finger lifting after a long press on an ayah
        if (ayahBar.el) { closeAyahBar(); return; }
        if (e.target.closest('button, a, select, input, .q-end, .reader-tips, .dict-card, .sel-tools')) return;
        // With a mouse the outer edges turn the page at once (there's no swiping on a PC).
        // On touch screens pages turn only by swiping, so a tap anywhere is free for the bars and meanings.
        const sr = stage.getBoundingClientRect(), fx = (e.clientX - sr.left) / sr.width;
        const edge = isPaged() && lastPointer === 'mouse' && (fx < 0.1 || fx > 0.9);
        if (scanMode() && !bState.textView) {
            if (pendingTap && Date.now() - pendingTap.t < 350 && pendingTap.key === 'scan') { clearTimeout(pendingTap.timer); pendingTap = null; scanZoomAt(e.clientX, e.clientY); return; }
            if (pendingTap) clearTimeout(pendingTap.timer);
            const x0 = e.clientX, y0 = e.clientY, tg = e.target;
            pendingTap = { key: 'scan', t: Date.now(), timer: setTimeout(() => { pendingTap = null; singleTap(x0, y0, tg); }, 280) };
            return;
        }
        const meanings = !rv().hlMode && !edge;
        if (meanings) {
            const qw = readerMode === 'quran' && wbwMode() !== 'off' ? e.target.closest('#reader-body .w') : null;
            const hit = qw ? null : (!e.target.closest('mark.hl') ? wordAtPoint(e.clientX, e.clientY) : null);
            const key = qw ? 'q' + qw.closest('[data-src]')?.id + ':' + qw.dataset.w : hit ? 'b' + hit.word + Math.round(hit.rect ? hit.rect.left : 0) + ':' + Math.round(hit.rect ? hit.rect.top : 0) : '';
            if (key) {
                if (pendingTap && pendingTap.key === key && Date.now() - pendingTap.t < 350) {
                    clearTimeout(pendingTap.timer); pendingTap = null;
                    try { window.getSelection().removeAllRanges(); } catch (err) { }
                    hideSelTools(true);
                    if (qw) showWordCard(qw); else showLookupCard(hit.word, hit.rect, hit);
                    return;
                }
                if (pendingTap) clearTimeout(pendingTap.timer);
                const x = e.clientX, y = e.clientY, target = e.target;
                pendingTap = { key, t: Date.now(), timer: setTimeout(() => { pendingTap = null; singleTap(x, y, target); }, 280) };
                return;
            }
        }
        if (String(window.getSelection()).trim()) return;
        singleTap(e.clientX, e.clientY, e.target);
    });
    stage.addEventListener('dblclick', e => { if (e.target.closest('#reader-body')) { try { window.getSelection().removeAllRanges(); } catch (err) { } } });
    function singleTap(cx, cy, target) {
        if (String(window.getSelection()).trim()) return;
        if (!$r('dict-card').hidden) { $r('dict-card').hidden = true; document.querySelectorAll('#reader-body .w.on').forEach(x => x.classList.remove('on')); return; }
        const e = { clientX: cx, clientY: cy, target };
        const mark = e.target.closest('mark.hl');
        if (rv().hlMode) {
            if (mark) { const n = rd().notes.find(x => x.id === mark.dataset.note); if (n && n.note) openReadNote({ id: n.id }); else removeHighlight(mark.dataset.note); return; }
            if (e.target.closest('#reader-body [data-src]') && highlightSentenceAt(e.clientX, e.clientY)) return;
        }
        if (mark) { openReadNote({ id: mark.dataset.note }); return; }
        const r = stage.getBoundingClientRect(), x = (e.clientX - r.left) / r.width;
        if (isPaged() && lastPointer === 'mouse' && x < 0.28) { pager.rtl ? nextPage() : prevPage(); setChrome(false); }
        else if (isPaged() && lastPointer === 'mouse' && x > 0.72) { pager.rtl ? prevPage() : nextPage(); setChrome(false); }
        else toggleChrome(); // on a touch screen a tap never turns the page: swipe instead
    }
    $r('reader-body').addEventListener('scroll', () => { if (isPaged()) { $r('reader-body').scrollLeft = 0; $r('reader-body').scrollTop = 0; return; } cancelAnimationFrame(pager.raf); pager.raf = requestAnimationFrame(() => { onScrollProgress(); }); }, { passive: true });
    document.addEventListener('keydown', e => {
        if (!isReaderOpen() || e.target.closest('input, textarea, select') || document.querySelector('.modal-overlay[style*="flex"]')) return;
        const fwd = ['ArrowRight', 'PageDown', ' '].includes(e.key), back = ['ArrowLeft', 'PageUp'].includes(e.key);
        if (e.key === 'Escape') { closeReader(); return; }
        if (!fwd && !back) return;
        e.preventDefault();
        const arrowFlip = pager.rtl && (e.key === 'ArrowRight' || e.key === 'ArrowLeft');
        (fwd !== arrowFlip) ? nextPage() : prevPage();
    });
    let rt = 0;
    window.addEventListener('resize', () => { if (!isReaderOpen()) return; clearTimeout(rt); rt = setTimeout(() => { const a = readingSpot(); applyReaderLook(); repaginate(a); }, 200); });
    const au = document.getElementById('reader-audio');
    if (au) {
        au.addEventListener('ended', async () => {
            if (!recite.playing) return;
            if (recite.a < (recite.urls || []).length) { recite.a++; playCurrentAyah(); return; }
            if (recite.s >= 114) { stopRecitation(); showToast('End of the Quran', '📖'); return; }
            // carry on into the next surah
            const next = recite.s + 1;
            if (readerMode === 'quran' && isReaderOpen()) await openQuran(next, 1);
            try { recite.urls = await recitationUrls(next); recite.s = next; recite.a = 1; playCurrentAyah(); } catch (e) { stopRecitation(); }
        });
        au.addEventListener('error', () => { if (recite.playing) { stopRecitation(); showToast("Couldn't play the recitation.", '⚠️'); } });
    }
})();
function onScrollProgress() {
    if (readerMode === 'quran' && qState) {
        // scroll layout: an ayah counts once it has been fully on screen
        const body = $r('reader-body'), top = body.getBoundingClientRect().top, bottom = body.getBoundingClientRect().bottom;
        let added = false;
        const seen = [];
        flowEl().querySelectorAll('[data-g]').forEach(el => { const r = el.getBoundingClientRect(); const g = Number(el.dataset.g); if (r.bottom <= bottom && r.top >= top - r.height && r.top < bottom) { seen.push(el); if (!qState.read.has(g)) { qState.read.add(g); qState.lastRead = { s: Number(el.dataset.s), a: Number(el.dataset.a) }; added = true; } } });
        checkDailyEnd(seen);
    }
    onPageShown();
}

// ---------- Quran ----------
async function openQuran(s, a, atEnd) {
    s = Math.max(1, Math.min(114, Number(s) || 1)); a = Math.max(1, Number(a) || 1);
    if (readerMode !== 'quran' || !isReaderOpen()) openReaderShell('quran');
    setFlow(`<div class="reader-loading">Loading…</div>`); flowEl().style.cssText = '';
    if (!qState) qState = { read: new Set(), totals: new Map(), started: Date.now(), logged: false, from: null };
    try {
        await loadSurahList();
        loadQuranMeta();
        const su = await loadSurah(s, rd().quran.tr || '');
        const tr = su.offline ? '' : (rd().quran.tr || ''); // offline: the Arabic text only
        let wbw = null;
        if (wbwMode() !== 'off') { try { wbw = await loadWbw(s); } catch (e) { showToast("Couldn't load word meanings. Check your internet connection.", '⚠️'); } }
        qState.s = s; qState.data = su;
        const sl = surahList[s - 1] || {};
        $r('reader-title').innerText = su.englishName;
        $r('reader-sub').innerText = `${s} · ${su.meaning || ''} · ${sl.ayahs || su.ayahs.length} ayahs`;
        const head = `<header class="q-head"><div class="q-name" dir="rtl">${escapeHTML(su.name)}</div><div class="q-meta">${escapeHTML(su.englishName)} · ${escapeHTML(su.meaning || '')} · ${su.type === 'Medinan' ? 'Madani' : 'Makki'}</div>${s !== 1 && s !== 9 ? `<div class="q-bism" dir="rtl">بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ</div>` : ''}</header>`;
        const bm = new Set(rd().bookmarks.filter(b => b.type === 'quran' && b.s === s).map(b => b.a));
        const attrs = x => `id="ay-${x.a}" data-src="quran" data-s="${s}" data-a="${x.a}" data-g="${x.g}" data-q="${x.q}"`;
        const mark = x => ` <span class="ay-n">﴿${arNum(x.a)}﴾</span>${x.sajda ? ' <span class="sajda" title="Sajda">۩</span>' : ''}`;
        const arOf = x => wbw && wbw[x.a] && wbw[x.a].length ? wordsHTML(wbw[x.a]) : escapeHTML(x.ar);
        const body = tr
            ? su.ayahs.map(x => `<div class="ayah${bm.has(x.a) ? ' bm' : ''}" ${attrs(x)}><p class="ar" dir="rtl" lang="ar">${arOf(x)}${mark(x)}</p>${x.tr ? `<p class="tr" dir="auto">${escapeHTML(x.tr)}<span class="tr-ref"> ${s}:${x.a}</span></p>` : ''}</div>`).join('')
            : `<div class="mushaf" dir="rtl" lang="ar">${su.ayahs.map(x => `<span class="ayah-i${bm.has(x.a) ? ' bm' : ''}" ${attrs(x)}>${arOf(x)}${mark(x)}</span>`).join(' ')}</div>`;
        setFlow(`<div class="q-flow ${tr ? '' : 'is-mushaf'}" dir="${tr ? 'ltr' : 'rtl'}">${head}${body}<div class="q-end">${s < 114 ? `<span class="muted">Next: ${escapeHTML((surahList[s] || {}).englishName || '')}</span>` : '<div class="muted" dir="rtl">صَدَقَ ٱللَّهُ ٱلْعَظِيمُ</div>'}</div></div>`);
        flowEl().dir = tr ? 'ltr' : 'rtl'; // Arabic-only pages turn like a mushaf
        applyHighlights();
        showPins();
        for (const x of su.ayahs) { const t = qState.totals.get(x.q) || new Map(); t.set(x.g, 1); qState.totals.set(x.q, t); }
        if (qState.from == null && !atEnd) qState.from = { s, a };
        rd().quran.opened = true;
        await document.fonts?.ready?.catch?.(() => { });
        requestAnimationFrame(() => repaginate(a > 1 ? $r('ay-' + a) : null, atEnd));
    } catch (e) {
        console.warn(e);
        setFlow(`<div class="reader-loading">Couldn't load this surah. Check your internet connection — surahs you've opened before also work offline.<br><br><button class="btn-secondary" onclick="openQuran(${s}, ${a})">Try again</button></div>`);
    }
}
function toggleQuranBookmark(s, a) {
    const R = rd(), i = R.bookmarks.findIndex(b => b.type === 'quran' && b.s === s && b.a === a);
    if (i >= 0) { R.bookmarks.splice(i, 1); showToast('Bookmark removed', '🔖'); }
    else { const x = ayahObj(a); R.bookmarks.push({ id: 'bm' + Date.now().toString(36), type: 'quran', s, a, label: quranLabel(s, a), text: x ? (x.tr || x.ar).slice(0, 140) : '', at: Date.now() }); showToast(`Bookmarked ${quranLabel(s, a)}`, '🔖'); }
    document.getElementById('ay-' + a)?.classList.toggle('bm', i < 0);
    saveData(); onPageShown();
}
// The ribbon at the top bookmarks (or un-bookmarks) the page you're on.
function toggleBookmarkHere() {
    const on = elementsOnPage(); if (!on.length) return;
    const marked = on.filter(isBookmarked);
    if (marked.length) {
        const R = rd();
        for (const el of marked) {
            if (el.dataset.src === 'quran') R.bookmarks = R.bookmarks.filter(b => !(b.type === 'quran' && b.s === Number(el.dataset.s) && b.a === Number(el.dataset.a)));
            else R.bookmarks = R.bookmarks.filter(b => !(b.bookId === bState.id && b.ch === bState.ch && b.p === Number(el.dataset.p)));
            el.classList.remove('bm');
        }
        readerData.bookmarks = R.bookmarks;
        showToast('Bookmark removed', '🔖'); saveData(); onPageShown(); return;
    }
    const el = on[0];
    if (el.dataset.src === 'quran') toggleQuranBookmark(Number(el.dataset.s), Number(el.dataset.a));
    else bookmarkBookPara(Number(el.dataset.p));
}
async function playFrom(a) {
    if (!qState) return;
    try {
        recite.urls = await recitationUrls(qState.s);
        recite.s = qState.s; recite.a = a; recite.playing = true;
        playCurrentAyah();
    } catch (e) { showToast("Couldn't load the recitation. Check your connection.", '⚠️'); }
}
function playCurrentAyah() {
    const au = $r('reader-audio');
    const url = recite.urls && recite.urls[recite.a - 1];
    if (!url || !recite.playing) return stopRecitation();
    au.src = url;
    au.play().catch(() => stopRecitation());
    document.querySelectorAll('#reader-body .playing').forEach(x => x.classList.remove('playing'));
    const el = $r('ay-' + recite.a);
    if (el && recite.s === (qState && qState.s)) { el.classList.add('playing'); revealElement(el); }
    setPlayIcon(true); renderReaderStatus();
    rd().quran.played = { s: recite.s, a: recite.a, at: Date.now() }; savePlaceSoon(); showPlayedMark();
    milestoneAt(recite.s, recite.a, true);
    if ('mediaSession' in navigator) try { navigator.mediaSession.metadata = new MediaMetadata({ title: quranLabel(recite.s, recite.a), artist: 'Quran recitation', album: 'Quran', artwork: [{ src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }] }); navigator.mediaSession.playbackState = 'playing'; } catch (e) { }
    setupQuranMediaSession();
    updateQuranMini();
}
// Lock-screen / notification controls for the recitation.
let quranMediaReady = false;
function setupQuranMediaSession() {
    if (quranMediaReady || !('mediaSession' in navigator)) return;
    quranMediaReady = true;
    const ms = navigator.mediaSession, set = (a, fn) => { try { ms.setActionHandler(a, fn); } catch (e) { } };
    set('play', () => { if (recite.playing) resumeRecitation(); });
    set('pause', () => pauseRecitation());
    set('stop', () => stopRecitation());
    set('nexttrack', () => skipAyah(1));
    set('previoustrack', () => skipAyah(-1));
}
function pauseRecitation() { const au = document.getElementById('reader-audio'); if (au && recite.playing) au.pause(); }
function resumeRecitation() { const au = document.getElementById('reader-audio'); if (au && recite.playing) au.play().catch(() => { }); }
function toggleQuranPause() { const au = document.getElementById('reader-audio'); if (!au || !recite.playing) return; au.paused ? resumeRecitation() : pauseRecitation(); }
function skipAyah(d) {
    if (!recite.playing || !recite.urls) return;
    const a = recite.a + d;
    if (a < 1 || a > recite.urls.length) return;
    recite.a = a; playCurrentAyah();
}
function showQuranMini() {
    let el = document.getElementById('quran-mini');
    if (!el) {
        el = document.createElement('div');
        el.id = 'quran-mini'; el.className = 'quran-mini'; el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'Quran recitation');
        el.innerHTML = `<button class="qm-open" onclick="quranMiniOpen()"><svg class="icon icon-sm"><use href="#i-quran"/></svg><span class="qm-t"></span></button>`
            + `<button class="qm-btn" onclick="skipAyah(-1)" aria-label="Previous ayah">⏮</button>`
            + `<button class="qm-btn qm-pp" onclick="toggleQuranPause()" aria-label="Play or pause"></button>`
            + `<button class="qm-btn" onclick="skipAyah(1)" aria-label="Next ayah">⏭</button>`
            + `<button class="qm-btn" onclick="stopRecitation()" aria-label="Stop"><svg class="icon icon-sm"><use href="#i-x"/></svg></button>`;
        document.body.appendChild(el);
        const au = document.getElementById('reader-audio');
        if (au) ['play', 'pause'].forEach(ev => au.addEventListener(ev, () => { updateQuranMini(); if ('mediaSession' in navigator) try { navigator.mediaSession.playbackState = au.paused ? 'paused' : 'playing'; } catch (e) { } }));
    }
    el.hidden = false;
    updateQuranMini();
}
function quranMiniOpen() { openQuran(recite.s, recite.a); }
function hideQuranMini() { const el = document.getElementById('quran-mini'); if (el) el.hidden = true; }
function updateQuranMini() {
    const el = document.getElementById('quran-mini'); if (!el) return;
    if (isReaderOpen() && readerMode === 'quran') { el.hidden = true; return; }
    if (!recite.playing) { el.hidden = true; return; }
    el.hidden = false;
    el.querySelector('.qm-t').textContent = quranLabel(recite.s, recite.a);
    const au = document.getElementById('reader-audio');
    el.querySelector('.qm-pp').textContent = au && au.paused ? '▶' : '❚❚';
}
function toggleRecitation() {
    if (recite.playing) return stopRecitation();
    const first = elementsOnPage().find(el => el.dataset.src === 'quran');
    playFrom(first ? Number(first.dataset.a) : 1);
}

// ---------- Books ----------
function renderBookChapter(ch, p, atEnd) {
    const { book, id } = bState; ch = Math.max(0, Math.min(book.chapters.length - 1, ch || 0));
    markPageRead();
    bState.ch = ch;
    const c = book.chapters[ch], rtl = book.lang === 'ar';
    $r('reader-title').innerText = book.title;
    $r('reader-sub').innerText = book.pagesBook ? `${tocTitleFor(book, ch) ? tocTitleFor(book, ch) + ' · ' : ''}${c.title}` : `${c.title ? c.title + ' · ' : ''}${ch + 1} of ${book.chapters.length}`;
    const bm = new Set(rd().bookmarks.filter(b => b.bookId === id && b.ch === ch).map(b => b.p));
    flowEl().dir = rtl ? 'rtl' : 'ltr';
    const tx = t => bookText(t, rtl);
    let fnSep = false;
    setFlow(`<div class="book-text ${rtl ? 'ar' : ''}" ${rtl ? 'lang="ar"' : ''}>` + c.blocks.map((b, i) => b.h ? `<h3 class="bk-h${bm.has(i) ? ' bm' : ''}" id="bp-${i}" data-src="book" data-p="${i}">${tx(b.t)}</h3>`
        : b.fn ? `${fnSep ? '' : (fnSep = true, '<hr class="bk-fn-sep">')}<p class="bk-p bk-fn${bm.has(i) ? ' bm' : ''}" id="bp-${i}" data-src="book" data-p="${i}" dir="auto">${tx(b.t)}</p>`
        : `<p class="bk-p${bm.has(i) ? ' bm' : ''}" id="bp-${i}" data-src="book" data-p="${i}" dir="auto">${tx(b.t)}</p>`).join('') + `</div>`
        + `<div class="q-end">${ch < book.chapters.length - 1 ? '' : `<button class="btn-secondary" onclick="markBookFinished()">I finished this book</button>`}</div>`);
    applyHighlights();
    requestAnimationFrame(() => repaginate(p ? $r('bp-' + p) : null, atEnd));
}
function topBookPara() { const el = currentAnchor(); return el && el.dataset.p != null ? Number(el.dataset.p) : 0; }
function trackBookProgress(first) {
    if (readerMode !== 'book' || !bState) return;
    const m = rd().books.find(b => b.id === bState.id); if (!m) return;
    const el = first || currentAnchor();
    const p = el && el.dataset.p != null ? Number(el.dataset.p) : 0;
    if (!m.pos || m.pos.ch !== bState.ch || m.pos.p !== p) { m.pos = { ch: bState.ch, p, at: Date.now() }; if (!bState.scan && !bState.book.pagesBook) m.pos.w = bookWordAt(bState.ch, p); savePlaceSoon(); }
}
// Send the reading place to your other devices a few seconds after you stop turning pages.
let placeT = 0;
function savePlaceSoon() { clearTimeout(placeT); placeT = setTimeout(() => { if (isReaderOpen()) saveData(); }, 4000); }
function bookmarkBookPara(p) {
    const { book, id, ch } = bState;
    const R = rd(), i = R.bookmarks.findIndex(b => b.bookId === id && b.ch === ch && b.p === p);
    if (i >= 0) { R.bookmarks.splice(i, 1); showToast('Bookmark removed', '🔖'); }
    else if (bState.scan) { R.bookmarks.push({ id: 'bm' + Date.now().toString(36), type: 'book', bookId: id, ch, p: 0, label: `${book.title} · page ${ch + 1}`, text: `Page ${ch + 1}`, at: Date.now() }); showToast(`Bookmarked page ${ch + 1}`, '🔖'); }
    else { const t = (book.chapters[ch].blocks[p] || {}).t || ''; R.bookmarks.push({ id: 'bm' + Date.now().toString(36), type: 'book', bookId: id, ch, p, label: `${book.title} · ${book.chapters[ch].title || 'part ' + (ch + 1)}`, text: t.slice(0, 140), at: Date.now() }); showToast('Bookmarked', '🔖'); }
    $r('bp-' + p)?.classList.toggle('bm', i < 0);
    saveData(); onPageShown();
}
function bookmarkBookHere() { bookmarkBookPara(topBookPara()); }
function saveReaderPosition() { if (readerMode === 'book') trackBookProgress(); else if (readerMode === 'quran') { const f = currentAnchor(); if (f) { rd().quran.s = Number(f.dataset.s); rd().quran.a = Number(f.dataset.a); } } }
// Search inside the open book
function openBookFind() { const el = $r('reader-find'); el.hidden = false; $r('reader-settings').hidden = true; setChrome(true); el.innerHTML = `<div class="inline-form"><input type="search" id="book-find-q" placeholder="Search in this book" onkeydown="if(event.key==='Enter') runBookFind()"><button onclick="runBookFind()"><svg class="icon icon-sm"><use href="#i-search"/></svg></button></div><div id="book-find-res"></div>`; focusSoon('book-find-q'); }
function runBookFind() {
    const q = $r('book-find-q').value.trim().toLowerCase(); const box = $r('book-find-res'); if (!q || !bState) return;
    const hits = [];
    bState.book.chapters.forEach((c, ci) => c.blocks.forEach((b, bi) => { const i = b.t.toLowerCase().indexOf(q); if (i >= 0 && hits.length < 60) hits.push({ ci, bi, s: b.t.slice(Math.max(0, i - 50), i + q.length + 70) }); }));
    box.innerHTML = hits.length ? hits.map(h => `<button class="search-hit" onclick="renderBookChapter(${h.ci}, ${h.bi}); document.getElementById('reader-find').hidden = true;"><span class="sh-ref">${escapeHTML(bState.book.chapters[h.ci].title || 'Part ' + (h.ci + 1))}</span><span class="sh-t" dir="auto">…${escapeHTML(h.s)}…</span></button>`).join('') : `<div class="muted" style="font-size:13px; padding:8px 2px;">No matches.</div>`;
}

// ---------- Highlights ----------
// Notes saved from a selection are drawn as Kindle-style highlights on the text.
function hlColor(n) { return n.color || 'yellow'; }
function applyHighlights() {
    const R = rd();
    const notes = R.notes.filter(n => n.src && (readerMode === 'quran' ? n.src.type === 'quran' && qState && n.src.s === qState.s : n.src.type === 'book' && bState && n.src.bookId === bState.id && n.src.ch === bState.ch));
    for (const n of notes) {
        const host = n.src.type === 'quran' ? $r('ay-' + n.src.a) : $r('bp-' + n.src.p);
        if (host) wrapTextIn(host, n.quote, n);
    }
}
function wrapTextIn(host, quote, n) {
    const HARAKA = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/;
    const want = String(quote || '').replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g, '').replace(/\s+/g, ' ').trim(); if (!want) return false;
    quote = want;
    const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT, { acceptNode: t => t.parentElement.closest('.ay-n, .tr-ref, mark') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
    const map = []; let flat = '', prevSpace = true, t;
    while ((t = walker.nextNode())) {
        for (let i = 0; i < t.data.length; i++) {
            const ch = /\s/.test(t.data[i]) ? ' ' : t.data[i];
            if (HARAKA.test(ch)) continue;
            if (ch === ' ' && prevSpace) continue;
            flat += ch; map.push([t, i]); prevSpace = ch === ' ';
        }
    }
    let start = flat.indexOf(want);
    if (start < 0) { // a quote spanning several ayahs/paragraphs: highlight the part that's in this one
        for (let len = Math.min(want.length, flat.length); len >= 12 && start < 0; len -= 6) { start = flat.indexOf(want.slice(0, len)); if (start >= 0) { quote = want.slice(0, len); } }
        if (start < 0) return false;
    }
    const end = start + Math.min(String(quote).replace(/\s+/g, ' ').trim().length, want.length) - 1;
    try {
        const range = document.createRange();
        range.setStart(map[start][0], map[start][1]);
        let eo = map[end][1] + 1; const en = map[end][0];
        while (eo < en.data.length && HARAKA.test(en.data[eo])) eo++; // keep the last letter's harakat inside
        range.setEnd(en, eo);
        const parts = [];
        const it = document.createTreeWalker(range.commonAncestorContainer.nodeType === 1 ? range.commonAncestorContainer : range.commonAncestorContainer.parentNode, NodeFilter.SHOW_TEXT);
        let node; while ((node = it.nextNode())) if (range.intersectsNode(node)) parts.push(node);
        for (const node of parts) {
            const s = node === range.startContainer ? range.startOffset : 0, e = node === range.endContainer ? range.endOffset : node.data.length;
            if (e <= s) continue;
            const mid = node.splitText(s); mid.splitText(e - s);
            const m = document.createElement('mark'); m.className = `hl hl-${hlColor(n)}${n.note ? ' has-note' : ''}`; m.dataset.note = n.id;
            mid.parentNode.insertBefore(m, mid); m.appendChild(mid);
        }
        return true;
    } catch (e) { return false; }
}

// ---------- Selection popup (Kindle-style) ----------
let selInfo = null, selHideTimer = 0;
function currentSelectionInfo() {
    const sel = window.getSelection(); if (!sel || sel.isCollapsed) return null;
    const text = String(sel).replace(/\s+/g, ' ').trim(); if (!text) return null;
    const node = sel.anchorNode && (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement);
    if (!node || !node.closest('#reader-body')) return null;
    const host = node.closest('[data-src]');
    let rect = null; try { rect = sel.getRangeAt(0).getBoundingClientRect(); } catch (e) { }
    if (host && host.dataset.src === 'quran') { const s = Number(host.dataset.s), a = Number(host.dataset.a); return { text, rect, src: { type: 'quran', s, a }, label: quranLabel(s, a) }; }
    if (bState && readerMode === 'book') { const p = host ? Number(host.dataset.p) : topBookPara(); return { text, rect, src: { type: 'book', bookId: bState.id, ch: bState.ch, p }, label: bookPlaceLabel() }; }
    return { text, rect, src: null, label: '' };
}
// Text is selected on purpose only by a long press (touch) or by dragging with the mouse.
// Anything else (a quick tap, a double tap, a brush of the finger) is cleared straight away.
let longPressAt = 0, mouseDragAt = 0, selIntent = false, ayahPressAt = 0;
(function watchSelectIntent() {
    const body = document.getElementById('reader-body'); if (!body) return;
    let t = 0, sx = 0, sy = 0, md = null;
    body.addEventListener('touchstart', e => {
        clearTimeout(t); if (e.touches.length !== 1) return;
        sx = e.touches[0].clientX; sy = e.touches[0].clientY;
        const ay = readerMode === 'quran' ? e.target.closest('#page-flow [data-src="quran"]') : null;
        t = setTimeout(() => { if (ay) { ayahPressAt = Date.now(); openAyahBar(ay); } else longPressAt = Date.now(); }, ay ? 450 : 380);
    }, { passive: true });
    body.addEventListener('touchmove', e => { const p = e.touches[0]; if (p && Math.hypot(p.clientX - sx, p.clientY - sy) > 10) clearTimeout(t); }, { passive: true });
    body.addEventListener('touchend', () => clearTimeout(t), { passive: true });
    body.addEventListener('touchcancel', () => clearTimeout(t), { passive: true });
    let mt = 0;
    body.addEventListener('mousedown', e => {
        if (e.button !== 0) return; md = { x: e.clientX, y: e.clientY };
        const ay = readerMode === 'quran' ? e.target.closest('#page-flow [data-src="quran"]') : null;
        clearTimeout(mt); if (ay) mt = setTimeout(() => { if (md && Date.now() - mouseDragAt > 400) { ayahPressAt = Date.now(); openAyahBar(ay); } }, 500);
    });
    document.addEventListener('mouseup', () => clearTimeout(mt));
    document.addEventListener('mousemove', e => { if (md && Math.hypot(e.clientX - md.x, e.clientY - md.y) > 5) mouseDragAt = Date.now(); });
    document.addEventListener('mouseup', () => { md = null; });
    body.addEventListener('contextmenu', e => {
        const ay = readerMode === 'quran' ? e.target.closest('#page-flow [data-src="quran"]') : null;
        if (ay) { e.preventDefault(); if (Date.now() - ayahPressAt > 600) { ayahPressAt = Date.now(); openAyahBar(ay); } return; }
        if (matchMedia('(pointer: coarse)').matches) longPressAt = Date.now();
    });
})();
document.addEventListener('selectionchange', () => {
    if (!isReaderOpen()) return;
    const info = currentSelectionInfo();
    if (!info) selIntent = false;
    else if (!selIntent) {
        if (Date.now() - longPressAt < 2500 || Date.now() - mouseDragAt < 1500) selIntent = true;
        else { clearTimeout(selHideTimer); try { window.getSelection().removeAllRanges(); } catch (e) { } hideSelTools(); return; }
    }
    clearTimeout(selHideTimer);
    if (info) { selHideTimer = setTimeout(() => showSelTools(info), 180); }
    else selHideTimer = setTimeout(hideSelTools, 350);
});
function showSelTools(info) {
    selInfo = info;
    const tools = $r('sel-tools'), quran = info.src && info.src.type === 'quran';
    tools.querySelectorAll('.q-only').forEach(b => b.style.display = quran ? '' : 'none');
    tools.style.display = '';
    // Below the selection on touch screens (the phone's own menu sits above it), above it with a mouse.
    const touch = matchMedia('(pointer: coarse)').matches;
    const r = info.rect, tw = tools.offsetWidth, th = tools.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
    let top = r ? (touch ? r.bottom + 14 : r.top - th - 12) : vh - th - 80;
    if (r && top < 60) top = r.bottom + 14;
    if (top + th > vh - 10) top = r ? Math.max(60, r.top - th - 12) : vh - th - 80;
    const left = r ? Math.max(8, Math.min(vw - tw - 8, r.left + r.width / 2 - tw / 2)) : (vw - tw) / 2;
    tools.style.top = top + 'px'; tools.style.left = left + 'px';
    if ($r('dict-card').dataset.kind !== 'word') $r('dict-card').hidden = true;
}
function hideSelTools(all) { const t = $r('sel-tools'); if (t) t.style.display = 'none'; const d = $r('dict-card'); if (d && (all || d.dataset.kind !== 'word')) d.hidden = true; }
const dictCache = new Map();
async function showDictCard(word, toolsTop, left, tw) {
    const card = $r('dict-card');
    const w = word.replace(/[^\p{L}\p{M}\s'-]/gu, '').trim(); if (!w) { card.hidden = true; return; }
    const ar = isArabic(w);
    const place = () => { const ch = card.offsetHeight, vw = window.innerWidth; const wantTop = toolsTop - ch - 8; card.style.top = (wantTop > 56 ? wantTop : toolsTop + $r('sel-tools').offsetHeight + 8) + 'px'; card.style.left = Math.max(8, Math.min(vw - card.offsetWidth - 8, left + tw / 2 - card.offsetWidth / 2)) + 'px'; };
    const links = ar
        ? `<a href="https://www.almaany.com/en/dict/ar-en/${encodeURIComponent(w)}/" target="_blank" rel="noopener">Almaany dictionary ↗</a><a href="https://ar.wikipedia.org/wiki/${encodeURIComponent(w)}" target="_blank" rel="noopener">ويكيبيديا ↗</a>`
        : `<a href="https://www.google.com/search?q=${encodeURIComponent('define ' + w)}" target="_blank" rel="noopener">Full definition ↗</a><a href="https://en.wikipedia.org/wiki/${encodeURIComponent(w)}" target="_blank" rel="noopener">Wikipedia ↗</a>`;
    card.hidden = false; card.dataset.kind = 'sel';
    card.innerHTML = `<div class="dc-word" dir="auto">${escapeHTML(w)}</div><div class="dc-body muted">Looking up…</div><div class="dc-links">${links}</div>`;
    place();
    const key = (ar ? 'ar:' : 'en:') + w.toLowerCase();
    let html = dictCache.get(key);
    if (html == null) {
        html = '';
        try {
            if (!ar && w.split(/\s+/).length === 1) {
                const r = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(w.toLowerCase())}`);
                if (r.ok) {
                    const j = await r.json(), e = j[0] || {};
                    const ph = e.phonetic || ((e.phonetics || []).find(p => p.text) || {}).text || '';
                    html = (ph ? `<div class="dc-ph">${escapeHTML(ph)}</div>` : '') + (e.meanings || []).slice(0, 2).map(m => `<div class="dc-def"><i>${escapeHTML(m.partOfSpeech || '')}</i> ${escapeHTML(((m.definitions || [])[0] || {}).definition || '')}</div>`).join('');
                }
            }
            if (!html) {
                const r = await fetch(`https://${ar ? 'ar' : 'en'}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(w.replace(/\s+/g, '_'))}`);
                if (r.ok) { const j = await r.json(); if (j.extract && j.type !== 'disambiguation') html = `<div class="dc-def" dir="auto">${escapeHTML(j.extract.slice(0, 260))}${j.extract.length > 260 ? '…' : ''}</div><div class="dc-src">Wikipedia</div>`; }
            }
        } catch (e) { }
        dictCache.set(key, html);
    }
    if (card.hidden || !card.querySelector('.dc-word') || card.querySelector('.dc-word').textContent !== w) return;
    card.querySelector('.dc-body').outerHTML = html ? `<div class="dc-body">${html}</div>` : `<div class="dc-body muted">${ar ? 'Open the dictionary for the meaning of this word.' : 'No definition found.'}</div>`;
    place();
}
function copyText(t) {
    (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => showToast('Copied', '⧉')).catch(() => {
        const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); showToast('Copied', '⧉'); } catch (e) { } ta.remove();
    });
}
function selAction(kind) {
    const info = currentSelectionInfo() || selInfo; if (!info) return;
    const t = info.text;
    const open = url => window.open(url, '_blank', 'noopener');
    if (kind.startsWith('hl-')) {
        const color = kind.slice(3);
        const n = { id: 'nt' + Date.now().toString(36), quote: t, note: '', src: info.src, label: info.label, color, at: Date.now() };
        rd().notes.unshift(n);
        const host = info.src && (info.src.type === 'quran' ? $r('ay-' + info.src.a) : $r('bp-' + info.src.p));
        try { window.getSelection().removeAllRanges(); } catch (e) { }
        if (host) wrapTextIn(host, t, n);
        saveData(); showToast('Highlighted', '🖍️');
    }
    else if (kind === 'copy') copyText(t);
    else if (kind === 'meaning' || kind === 'search') {
        const sc = selectionScopes();
        try { window.getSelection().removeAllRanges(); } catch (e) { }
        $r('sel-tools').style.display = 'none';
        if (t.split(/\s+/).length <= 3 && t.length <= 40) showLookupCard(t, info.rect, { sentence: sc.sentence, para: sc.para, src: info.src, label: info.label });
        else showLookupPanel(Object.assign({}, info, { para: sc.para }));
        return;
    }
    else if (kind === 'ai') { const sc = selectionScopes(); openAiAsk({ text: t, sentence: sc.sentence, para: sc.para, src: info.src, label: info.label }); return; }
    else if (kind === 'note') openReadNote({ quote: t, src: info.src, label: info.label, color: 'yellow' });
    else if (kind === 'journal') addToJournal(t, info.label);
    else if (kind === 'share') shareQuote(t, info.label);
    else if (kind === 'notebooklm') sendToNotebookLM(t, info.label);
    else if (kind === 'bookmark' && info.src && info.src.type === 'quran') toggleQuranBookmark(info.src.s, info.src.a);
    else if (kind === 'recite' && info.src && info.src.type === 'quran') playFrom(info.src.a);
    else if (kind === 'lastread' && info.src && info.src.type === 'quran') { try { window.getSelection().removeAllRanges(); } catch (e) { } hideSelTools(true); openLastReadPicker(info.src.s, info.src.a); }
    else if (kind === 'tafsir' && info.src && info.src.type === 'quran') open(`https://quran.com/${info.src.s}:${info.src.a}/tafsirs`);
    if (kind !== 'note') { try { window.getSelection().removeAllRanges(); } catch (e) { } hideSelTools(); }
}
function saveReadNote() {
    const id = $r('read-note-id').value;
    const q = $r('read-note-quote');
    const quote = q.innerText.trim(), note = $r('read-note-text').value.trim();
    let src = null; try { src = JSON.parse(q.dataset.src || 'null'); } catch (e) { }
    const label = q.dataset.label || '';
    const color = $r('read-note-modal').dataset.color || 'yellow';
    const R = rd();
    const ex = id ? R.notes.find(x => x.id === id) : null;
    let n = ex;
    if (ex) Object.assign(ex, { note, color });
    else { n = { id: 'nt' + Date.now().toString(36), quote, note, src, label, color, at: Date.now() }; R.notes.unshift(n); }
    if ($r('read-note-journal').checked) addToJournal(quote, label, note);
    const makeIdea = $r('read-note-idea') && $r('read-note-idea').checked;
    if (ex) for (const c of cardList()) if (c.noteId === ex.id) c.quote = quote;
    closeModal('read-note-modal');
    try { window.getSelection().removeAllRanges(); } catch (e) { } hideSelTools();
    if (isReaderOpen()) {
        document.querySelectorAll(`mark.hl[data-note="${n.id}"]`).forEach(m => { m.className = `hl hl-${color}${note ? ' has-note' : ''}`; });
        if (!ex && src) { const host = src.type === 'quran' ? $r('ay-' + src.a) : $r('bp-' + src.p); if (host) wrapTextIn(host, quote, n); }
    }
    saveData(); if (!isReaderOpen()) renderRead();
    showToast(ex ? 'Note updated' : 'Note saved', '✎');
    if (makeIdea) setTimeout(() => openIdea({ noteId: n.id }), 150);
}
function setNoteColor(c) { $r('read-note-modal').dataset.color = c; document.querySelectorAll('#read-note-colors button').forEach(b => b.classList.toggle('on', b.dataset.c === c)); }


// ---------- Highlighter pen: tap a sentence to highlight it ----------
function toggleHighlighter(force) {
    const v = rv();
    v.hlMode = typeof force === 'boolean' ? force : !v.hlMode;
    if (!v.hlColor) v.hlColor = 'yellow';
    $r('reader').classList.toggle('hl-mode', !!v.hlMode);
    renderReaderFoot();
    if (v.hlMode) showToast('Highlighter on: tap any sentence to highlight it. Swipe or use the arrows to turn pages.', '🖍️');
}
function setHlColor(c) { rv().hlColor = c; renderReaderFoot(); }
function sentenceContainer(node) {
    const el = node && (node.nodeType === 1 ? node : node.parentElement);
    return el && el.closest('#reader-body p, #reader-body .ayah-i, #reader-body h3');
}
function caretAt(x, y) {
    if (document.caretPositionFromPoint) { const p = document.caretPositionFromPoint(x, y); return p ? { node: p.offsetNode, offset: p.offset } : null; }
    if (document.caretRangeFromPoint) { const r = document.caretRangeFromPoint(x, y); return r ? { node: r.startContainer, offset: r.startOffset } : null; }
    return null;
}
// The sentence around a point (or around a selection) inside one paragraph / ayah.
function sentenceAround(container, node, offset, endNode, endOffset) {
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, { acceptNode: t => t.parentElement.closest('.ay-n, .tr-ref, .sajda') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
    let flat = '', at = -1, atEnd = -1, t;
    while ((t = walker.nextNode())) {
        if (t === node) at = flat.length + offset;
        if (t === endNode) atEnd = flat.length + endOffset;
        flat += t.data;
    }
    if (at < 0) at = 0;
    if (atEnd < 0) atEnd = at;
    const isEnd = ch => /[.!?؟۔।…]/.test(ch);
    let s = at; while (s > 0 && !(isEnd(flat[s - 1]) && /\s/.test(flat[s] || ' '))) s--;
    let e = Math.max(at, atEnd); while (e < flat.length && !isEnd(flat[e])) e++;
    while (e < flat.length && isEnd(flat[e])) e++;
    // closing quotes / brackets stay with the sentence
    while (e < flat.length && /["'”’»)\]]/.test(flat[e])) e++;
    return flat.slice(s, e).replace(/\s+/g, ' ').trim();
}
function bookPlaceLabel() {
    if (!bState) return '';
    if (bState.scan) return `${bState.book.title} · page ${bState.ch + 1}`;
    const c = bState.book.chapters[bState.ch];
    return `${bState.book.title}${c && c.title ? ' · ' + c.title : ''}`;
}
function hostSrc(host) {
    if (!host) return null;
    if (host.dataset.src === 'quran') { const s = Number(host.dataset.s), a = Number(host.dataset.a); return { src: { type: 'quran', s, a }, label: quranLabel(s, a) }; }
    if (bState) return { src: { type: 'book', bookId: bState.id, ch: bState.ch, p: Number(host.dataset.p) }, label: bookPlaceLabel() };
    return null;
}
function addHighlight(host, quote, color) {
    const info = hostSrc(host); if (!info || !quote) return null;
    const n = { id: 'nt' + Date.now().toString(36) + Math.random().toString(36).slice(2, 4), quote, note: '', src: info.src, label: info.label, color: color || rv().hlColor || 'yellow', at: Date.now() };
    rd().notes.unshift(n);
    wrapTextIn(host, quote, n);
    saveData();
    return n;
}
function removeHighlight(id) {
    readerData.notes = rd().notes.filter(x => x.id !== id);
    document.querySelectorAll(`mark.hl[data-note="${id}"]`).forEach(m => { const par = m.parentNode; m.replaceWith(...m.childNodes); par && par.normalize(); });
    saveData();
}
function highlightSentenceAt(x, y) {
    const c = caretAt(x, y); if (!c) return false;
    const box = sentenceContainer(c.node), host = box && box.closest('[data-src]');
    if (!box || !host) return false;
    const text = sentenceAround(box, c.node, c.offset);
    if (!text) return false;
    addHighlight(host, text);
    triggerHaptic && triggerHaptic(8);
    return true;
}
// "Whole sentence" in the selection popup: grow the selection to full sentences, then highlight.
function highlightSelectionSentence() {
    const sel = window.getSelection(); if (!sel || sel.isCollapsed) return;
    const r = sel.getRangeAt(0);
    const box = sentenceContainer(r.startContainer), host = box && box.closest('[data-src]');
    if (!box || !host) return;
    const endBox = sentenceContainer(r.endContainer);
    const text = endBox === box ? sentenceAround(box, r.startContainer, r.startOffset, r.endContainer, r.endOffset) : sentenceAround(box, r.startContainer, r.startOffset);
    try { sel.removeAllRanges(); } catch (e) { }
    hideSelTools();
    addHighlight(host, text);
    showToast('Sentence highlighted', '🖍️');
}

// ---------- Text size: pinch on phones, Ctrl + wheel on PC ----------
(function wireTextSizeGestures() {
    const stage = document.getElementById('reader-stage'); if (!stage) return setTimeout(wireTextSizeGestures, 60);
    let d0 = 0, applied = 0;
    const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    stage.addEventListener('touchstart', e => { if (e.touches.length === 2) { d0 = dist(e.touches); applied = 0; } }, { passive: true });
    stage.addEventListener('touchmove', e => {
        if (e.touches.length !== 2 || !d0) return;
        e.preventDefault();
        const steps = Math.trunc(Math.log(dist(e.touches) / d0) / Math.log(1.12));
        if (steps !== applied) { readerFont(steps - applied); applied = steps; }
    }, { passive: false });
    stage.addEventListener('touchend', e => { if (e.touches.length < 2) d0 = 0; }, { passive: true });
    stage.addEventListener('wheel', e => { if (!e.ctrlKey) return; e.preventDefault(); readerFont(e.deltaY < 0 ? 1 : -1); }, { passive: false });
})();

// ---------- First-time tips ----------
function maybeShowReaderTips() {
    const v = rv(); if (v.tipsSeen) return;
    const el = $r('reader-tips'); if (!el) return;
    el.hidden = false;
}
function closeReaderTips() { rv().tipsSeen = true; $r('reader-tips').hidden = true; saveData(); }


// ---------- Word-by-word meanings (quran.com) ----------
const wbwCache = new Map();
function wbwLang() { const tr = rd().quran.tr || rd().quran.lastTr || 'en.sahih'; return tr.startsWith('ur') ? 'ur' : 'en'; }
async function loadWbw(s) {
    const lang = wbwLang(), key = s + '|' + lang;
    if (wbwCache.has(key)) return wbwCache.get(key);
    const out = {};
    let page = 1, pages = 1;
    do {
        const r = await fetch(`https://api.quran.com/api/v4/verses/by_chapter/${s}?language=${lang}&words=true&word_fields=text_uthmani&per_page=50&page=${page}`);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const j = await r.json();
        for (const v of j.verses || []) {
            out[v.verse_number] = (v.words || []).filter(w => w.char_type_name === 'word').map(w => ({ t: w.text_uthmani || w.text || '', m: (w.translation && w.translation.text) || '', tl: (w.transliteration && w.transliteration.text) || '' }));
        }
        pages = (j.pagination && j.pagination.total_pages) || 1;
        page++;
    } while (page <= pages && page < 12);
    wbwCache.set(key, out);
    return out;
}
function wbwMode() { const w = rv().wbw; return w === 'tap' || w === 'lines' ? w : 'off'; }
function setWbw(mode) {
    rv().wbw = mode;
    $r('reader').classList.toggle('wbw-lines', mode === 'lines');
    renderReaderSettings();
    if (readerMode === 'quran' && qState) { const a = currentAnchor(); openQuran(qState.s, a ? Number(a.dataset.a) : 1); }
    if (mode !== 'off') showToast(mode === 'lines' ? 'Meanings shown under each word' : 'Double-tap any Arabic word to see its meaning', 'ع');
}
function toggleWbw() { setWbw(wbwMode() === 'off' ? 'tap' : 'off'); }
function showWordCard(el) {
    const ayah = el.closest('[data-src="quran"]'); if (!ayah) return;
    const s = Number(ayah.dataset.s), a = Number(ayah.dataset.a), i = Number(el.dataset.w);
    const wd = ((wbwCache.get(s + '|' + wbwLang()) || {})[a] || [])[i] || { t: el.textContent, m: '', tl: '' };
    const card = $r('dict-card');
    card.classList.remove('wide');
    card.hidden = false; card.dataset.kind = 'word';
    card.innerHTML = `<div class="dc-word dc-ar" dir="rtl" lang="ar">${escapeHTML(wd.t)}</div>
        ${wd.tl ? `<div class="dc-ph">${escapeHTML(wd.tl)}</div>` : ''}
        <div class="dc-simple qw-ar" dir="rtl" lang="ar"><div class="muted" style="font-size:13px;">…</div></div>
        <div class="dc-def qw-en" dir="auto" style="font-size:13.5px;"><span class="dc-src">English: </span>${escapeHTML(wd.m || '—')}</div>
        <div class="dc-src">${escapeHTML(quranLabel(s, a))} · word ${i + 1}</div>
        <div class="dc-links"><a href="https://www.almaany.com/ar/dict/ar-ar/${encodeURIComponent(String(wd.t).replace(TASHKEEL, ''))}/" target="_blank" rel="noopener">معجم المعاني ↗</a><a href="https://arabiclexicon.hawramani.com/?s=${encodeURIComponent(String(wd.t).replace(TASHKEEL, ''))}" target="_blank" rel="noopener">المعاجم القديمة ↗</a><a href="https://quran.com/${s}:${a}" target="_blank" rel="noopener">Word by word ↗</a><a href="#" onclick="askAiWord(${s}, ${a}, ${i}); return false;">✨ معناها هنا</a></div>`;
    fillQuranWordArabic(card, wd.t, s, a);
    const r = el.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight;
    const cw = card.offsetWidth, ch = card.offsetHeight;
    let top = r.bottom + 10; if (top + ch > vh - 10) top = Math.max(56, r.top - ch - 10);
    card.style.top = top + 'px'; card.style.left = Math.max(8, Math.min(vw - cw - 8, r.left + r.width / 2 - cw / 2)) + 'px';
    document.querySelectorAll('#reader-body .w.on').forEach(x => x.classList.remove('on'));
    el.classList.add('on');
    clearTimeout(pager.wordT);
}
function askAiWord(s, a, i) {
    const wd = ((wbwCache.get(s + '|' + wbwLang()) || {})[a] || [])[i]; if (!wd) return;
    const host = $r('ay-' + a);
    $r('dict-card').hidden = true;
    openAiAsk({ word: wd.t, text: paraText(host) || wd.t, src: { type: 'quran', s, a }, label: quranLabel(s, a) });
}
function wordsHTML(words) { return words.map((w, i) => `<span class="w" data-w="${i}" data-gloss="${escapeHTML(w.m)}">${escapeHTML(w.t)}</span>`).join(' '); }

// ---------- Arabic only / light-dark quick switches ----------
function toggleArabicOnly() {
    const q = rd().quran;
    if (q.tr) { q.lastTr = q.tr; setQuranTranslation(''); showToast('Arabic only', 'ع'); }
    else { setQuranTranslation(q.lastTr || 'en.sahih'); showToast('Translation on', '🌐'); }
}
function toggleReaderDark() {
    const dark = readerTheme() === 'black';
    setReaderOpt('theme', dark ? 'white' : 'black');
    updateThemeButton();
}
function updateThemeButton() {
    const b = $r('reader-theme-btn'); if (!b) return;
    const dark = readerTheme() === 'black';
    b.innerHTML = `<svg class="icon"><use href="#i-${dark ? 'sun' : 'moon'}"/></svg>`;
    b.setAttribute('aria-label', dark ? 'Light mode' : 'Dark mode');
}

// ---------- Recitation ----------
const recite = { playing: false, s: 0, a: 0, urls: null };
async function recitationUrls(s) {
    const rec = rd().quran.reciter || 'ar.alafasy';
    const key = 'audio|' + s + '|' + rec;
    if (surahCache.has(key)) return surahCache.get(key);
    const d = await getJSON(`${QURAN_API}/surah/${s}/${rec}`);
    const urls = d.ayahs.map(x => x.audio || (x.audioSecondary && x.audioSecondary[0]) || '');
    surahCache.set(key, urls);
    return urls;
}
function stopRecitation() {
    recite.playing = false;
    hideQuranMini();
    if ('mediaSession' in navigator) try { navigator.mediaSession.playbackState = 'none'; } catch (e) { }
    const au = document.getElementById('reader-audio'); if (au) { au.pause(); }
    document.querySelectorAll('#reader-body .playing').forEach(x => x.classList.remove('playing'));
    setPlayIcon(false);
    if (isReaderOpen() && readerMode === 'quran') { renderReaderStatus(); showPlayedMark(); if (rd().quran.played) saveData(); }
}
function setPlayIcon(on) { const b = document.getElementById('reader-play'); if (b) b.innerHTML = `<svg class="icon"><use href="#i-${on ? 'pause' : 'play'}"/></svg>`; }

// ---------- Log reading into hizb / Juz ----------
async function openQuranLog() {
    if (!qState) return;
    await loadQuranMeta();
    const est = sessionQuarters();
    const R = document.getElementById('quran-log-range');
    const from = qState.from, to = qState.lastRead;
    R.innerText = est.total ? `${quranLabel(from.s, from.a)} → ${quranLabel(to.s, to.a)}` : 'Nothing read yet in this session';
    document.getElementById('quran-log-sub').innerText = est.total ? `${est.total} ayah${est.total === 1 ? '' : 's'} on screen this session${quranMeta ? '' : ' · estimate (offline)'}` : 'Scroll through the ayahs you read, or type an amount below.';
    document.getElementById('quran-log-amount').value = est.quarters ? roundQuarter(est.quarters) / 4 : '';
    // Juz dedications you finished in this session (90%+ of each of its 8 quarters)
    const done = [];
    (deenData.quran || []).forEach((d, i) => {
        if (d.completed) return;
        let ok = true; for (let q = (d.juz - 1) * 8 + 1; q <= d.juz * 8; q++) if ((est.byQ.get(q) || 0) < 0.9) { ok = false; break; }
        if (ok) done.push({ d, i });
    });
    document.getElementById('quran-log-dedications').innerHTML = done.length ? `<div class="field-label" style="margin-top:12px;">Juz dedications you finished</div>` + done.map(({ d, i }) => `<label class="check-row"><input type="checkbox" class="qlog-ded" value="${i}" checked> Mark Juz ${d.juz}${d.intention ? ` (for ${escapeHTML(d.intention)})` : ''} complete</label>`).join('') : '';
    openModal('quran-log-modal');
}
function saveQuranLog() {
    const amt = parseFloat(document.getElementById('quran-log-amount').value);
    const deds = [...document.querySelectorAll('.qlog-ded:checked')].map(x => Number(x.value));
    if (!(amt > 0) && !deds.length) return alert('Enter how much you read (in hizb).');
    if (amt > 0) {
        const from = qState.from, to = qState.lastRead || qState.from;
        logHizbAmount(amt, `Read Quran: ${quranLabel(from.s, from.a)} → ${quranLabel(to.s, to.a)}`);
        if (surahList) { const g0 = globalAyah(from.s, from.a) - 1, g1 = globalAyah(to.s, to.a); quranPins().forEach(p => { const c = Number(p.countedG) || 0; if (pinCounts(p) && c >= g0 && c < g1) p.countedG = g1; }); }
    }
    deds.sort((a, b) => b - a).forEach(i => completeJuz(i));
    qState.logged = true; qState.read = new Set(); qState.from = null;
    closeModal('quran-log-modal');
    renderReaderFoot(); saveData();
    showToast(`${amt > 0 ? fmtNum(amt) + ' hizb logged' : ''}${amt > 0 && deds.length ? ' · ' : ''}${deds.length ? deds.length + ' Juz dedication' + (deds.length > 1 ? 's' : '') + ' complete' : ''}`, '📖');
}

// ---------- Books (kept on this device in IndexedDB) ----------
const BOOK_DB = 'hisab-reader';
function bookDB() {
    return new Promise((res, rej) => {
        const r = indexedDB.open(BOOK_DB, 1);
        r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('books')) r.result.createObjectStore('books', { keyPath: 'id' }); };
        r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
}
async function bookPut(b) { const db = await bookDB(); return new Promise((res, rej) => { const tx = db.transaction('books', 'readwrite'); tx.objectStore('books').put(b); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); }); }
async function bookGet(id) { const db = await bookDB(); return new Promise((res, rej) => { const tx = db.transaction('books', 'readonly'); const r = tx.objectStore('books').get(id); r.onsuccess = () => res(r.result || null); r.onerror = () => rej(r.error); }); }
async function bookDel(id) { const db = await bookDB(); return new Promise(res => { const tx = db.transaction('books', 'readwrite'); tx.objectStore('books').delete(id); tx.oncomplete = () => res(); tx.onerror = () => res(); }); }
let localBookIds = null;
async function refreshLocalBookIds() {
    try { const db = await bookDB(); localBookIds = await new Promise(res => { const tx = db.transaction('books', 'readonly'); const r = tx.objectStore('books').getAllKeys(); r.onsuccess = () => res(new Set(r.result)); r.onerror = () => res(new Set()); }); }
    catch (e) { localBookIds = new Set(); }
    return localBookIds;
}
function loadScriptOnce(url) {
    return new Promise((res, rej) => {
        if ([...document.scripts].some(s => s.src === url)) return res();
        const s = document.createElement('script'); s.src = url; s.onload = () => res(); s.onerror = () => rej(new Error('Could not load ' + url)); document.head.appendChild(s);
    });
}
const cleanMd = t => t.replace(/\*\*(.+?)\*\*/g, '$1').replace(/(^|\s)[*_](.+?)[*_](?=\s|$)/g, '$1$2').replace(/`([^`]+)`/g, '$1').replace(/^\s*[-*+]\s+/, '• ').replace(/^>\s?/, '');
function textToChapters(text) {
    const chapters = []; let cur = { title: '', blocks: [] };
    const push = () => { if (cur.blocks.length) chapters.push(cur); };
    for (const raw of String(text).replace(/\r\n?/g, '\n').split(/\n\s*\n/)) {
        const block = raw.trim(); if (!block) continue;
        const h = block.match(/^#{1,3}\s+(.+)$/m);
        if (h && block.split('\n').length === 1) { push(); cur = { title: h[1].trim(), blocks: [{ t: h[1].trim(), h: 1 }] }; continue; }
        cur.blocks.push({ t: cleanMd(block.replace(/\n/g, ' ')) });
    }
    push();
    return chapters.length ? chapters : [{ title: '', blocks: [{ t: String(text).trim() }] }];
}
function htmlToBlocks(doc) {
    const out = [];
    const nodes = doc.body ? doc.body.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,blockquote,pre,td,div') : [];
    for (const n of nodes) {
        if (n.tagName === 'DIV' && n.querySelector('p,h1,h2,h3,h4,h5,h6,li,blockquote,pre,div,table')) continue; // only leaf divs
        if (n.closest('li, blockquote') && n.tagName !== 'LI' && n.tagName !== 'BLOCKQUOTE' && n.parentElement.closest('li, blockquote')) continue;
        const t = (n.textContent || '').replace(/\s+/g, ' ').trim(); if (!t) continue;
        out.push(/^H[1-3]$/.test(n.tagName) ? { t, h: 1 } : { t: n.tagName === 'LI' ? '• ' + t : t });
    }
    if (!out.length && doc.body) { const t = doc.body.textContent.replace(/\s+/g, ' ').trim(); if (t) out.push({ t }); }
    return out;
}
function blocksToChapters(blocks, fallbackTitle) {
    const chapters = []; let cur = { title: fallbackTitle || '', blocks: [] };
    for (const b of blocks) { if (b.h && cur.blocks.length > 3) { chapters.push(cur); cur = { title: b.t, blocks: [] }; } if (b.h && !cur.title) cur.title = b.t; cur.blocks.push(b); }
    if (cur.blocks.length) chapters.push(cur);
    return chapters;
}
async function parseEpub(buf) {
    await loadScriptOnce('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js');
    const zip = await window.JSZip.loadAsync(buf);
    const container = await zip.file('META-INF/container.xml').async('string');
    const opfPath = (new DOMParser().parseFromString(container, 'application/xml').querySelector('rootfile') || {}).getAttribute?.('full-path');
    if (!opfPath) throw new Error('Not a valid EPUB');
    const opf = new DOMParser().parseFromString(await zip.file(opfPath).async('string'), 'application/xml');
    const base = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1) : '';
    const title = (opf.getElementsByTagName('dc:title')[0] || opf.querySelector('title') || {}).textContent || '';
    const lang = (opf.getElementsByTagName('dc:language')[0] || {}).textContent || '';
    const items = {}; for (const it of opf.querySelectorAll('manifest > item, manifest item')) items[it.getAttribute('id')] = it.getAttribute('href');
    const chapters = [];
    let i = 0;
    for (const ref of opf.querySelectorAll('spine > itemref, spine itemref')) {
        const href = items[ref.getAttribute('idref')]; if (!href) continue;
        const f = zip.file(decodeURIComponent(base + href)) || zip.file(base + href); if (!f) continue;
        const html = await f.async('string');
        const blocks = htmlToBlocks(new DOMParser().parseFromString(html, 'text/html'));
        if (!blocks.length) continue;
        i++;
        chapters.push({ title: (blocks.find(b => b.h) || {}).t || `Section ${i}`, blocks });
    }
    return { title: title.trim(), lang, chapters };
}
async function parsePdf(buf) {
    await loadScriptOnce('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js');
    const lib = window.pdfjsLib; lib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    const pdf = await lib.getDocument({ data: buf }).promise;
    let pdfTitle = '';
    try {
        const md = await pdf.getMetadata(); pdfTitle = ((md && md.info && md.info.Title) || '').trim().replace(/^Microsoft (Word|PowerPoint) - /i, '').replace(/\.(docx?|pptx?|pdf)$/i, '');
        if (/^(untitled|document\d*|book\d*|\(?anonymous\)?|\d+)$/i.test(pdfTitle) || pdfTitle.length < 3) pdfTitle = ''; // a junk title: the file name is better
    } catch (e) { }
    const chapters = [];
    let chars = 0;
    for (let p = 1; p <= pdf.numPages; p++) {
        // A scanned book has (almost) no text: notice that from the first pages instead of reading all of them.
        const probe = Math.min(12, pdf.numPages);
        if (p === probe + 1 && chars < probe * 40) return { scanned: true, pages: pdf.numPages, title: pdfTitle };
        const page = await pdf.getPage(p);
        const tc = await page.getTextContent();
        const lines = []; let line = '', lastY = null, lastEnd = null, lastX = null;
        for (const it of tc.items) {
            const tr = it.transform || [1, 0, 0, 1, 0, 0];
            const y = Math.round(tr[5]), x = tr[4], size = Math.hypot(tr[0], tr[1]) || 10;
            if (lastY !== null && Math.abs(y - lastY) > 2) { lines.push(line.trim()); line = ''; lastEnd = null; lastX = null; }
            // Many PDFs place each word separately without a space character: add the space back
            // when there's a visible gap, so words don't run together into one unbreakable line.
            // The gap is measured in the text's own direction (right to left for Arabic).
            if (lastEnd !== null && it.str && !/\s$/.test(line) && !/^\s/.test(it.str)) {
                const gap = x >= lastX ? x - lastEnd : lastX - (x + (it.width || 0));
                if (gap > size * 0.18) line += ' ';
            }
            line += it.str + (it.hasEOL ? '\n' : '');
            lastY = y; if (it.str) { lastX = x; lastEnd = x + (it.width || 0); }
        }
        if (line.trim()) lines.push(line.trim());
        // join lines into paragraphs; NFKC turns Arabic presentation forms back into normal letters
        const paras = []; let cur = '';
        for (const l of lines.join('\n').split('\n')) {
            const t = l.normalize('NFKC').trim();
            if (!t) { if (cur) paras.push(cur); cur = ''; continue; }
            // a word split with a hyphen at the end of a line: "exam-" + "ple" → "example"
            if (cur && /[a-z]-$/i.test(cur) && /^[a-z]/.test(t)) cur = cur.slice(0, -1) + t;
            else cur = cur ? cur + ' ' + t : t;
            if (/[.!?؟۔:]$/.test(t)) { paras.push(cur); cur = ''; }
        }
        if (cur) paras.push(cur);
        chars += paras.reduce((a, t) => a + t.replace(/\s+/g, '').length, 0);
        if (paras.length) chapters.push({ title: `Page ${p}`, blocks: paras.map(t => ({ t })) });
    }
    if (chars < pdf.numPages * 40) return { scanned: true, pages: pdf.numPages, title: pdfTitle };
    return { title: pdfTitle, lang: '', chapters };
}
function bookIdFor(title, chapters) {
    const sample = chapters.slice(0, 3).map(c => c.blocks.slice(0, 20).map(b => b.t).join('\n')).join('\n').slice(0, 4000);
    const total = chapters.reduce((a, c) => a + c.blocks.reduce((x, b) => x + b.t.length, 0), 0);
    return deenItemId('bk', `${title.trim().toLowerCase()}|${total}|${sample}`);
}
async function addBookToLibrary(title, chapters, lang, source, extra) {
    const words = chapters.reduce((a, c) => a + c.blocks.reduce((x, b) => x + b.t.split(/\s+/).length, 0), 0);
    if (!words) throw new Error('No readable text found in this file.');
    const sample = chapters[0].blocks.slice(0, 30).map(b => b.t).join(' ');
    lang = /^ar/i.test(lang || '') || isArabic(sample) && (sample.match(/[؀-ۿ]/g) || []).length > sample.length * 0.3 ? 'ar' : 'en';
    const id = bookIdFor(title, chapters);
    if (extra && extra.toc) lang = 'ar';
    await bookPut(Object.assign({ id, title, lang, chapters }, extra && extra.toc ? { toc: extra.toc, pagesBook: true } : {}));
    const R = rd();
    let meta = R.books.find(b => b.id === id);
    if (!meta) { meta = { id, title, lang, chapters: chapters.length, words, addedAt: Date.now(), pos: { ch: 0, p: 0 }, source: source || '' }; if (extra && extra.author) meta.author = extra.author; if (extra && extra.toc) meta.pagesBook = true; R.books.unshift(meta); }
    localBookIds && localBookIds.add(id);
    saveData();
    return meta;
}
async function importBookFile(input) {
    const file = input.files && input.files[0]; input.value = '';
    if (!file) return;
    const st = document.getElementById('book-import-status');
    st.innerText = `Reading ${file.name}…`;
    try {
        const name = file.name.replace(/\.[^.]+$/, '');
        const ext = (file.name.split('.').pop() || '').toLowerCase();
        let res;
        const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
        const isSqlite = String.fromCharCode(...head).startsWith('SQLite format 3');
        const isZip = head[0] === 0x50 && head[1] === 0x4b;
        if (isSqlite || ((ext === 'zip') && isZip)) {
            st.innerText = `Opening the Islamic Library book ${file.name}…`;
            res = await parseIslamicLibrary(await file.arrayBuffer());
            const meta = await addBookToLibrary(res.title || name, res.chapters, 'ar', 'islamic-library', { toc: res.toc, author: res.author, pages: true });
            st.innerText = `Added "${meta.title}"${res.author ? ' — ' + res.author : ''}: ${res.chapters.length} pages${res.toc.length ? `, ${res.toc.length} headings in the contents (الفهرس)` : ''}.`;
            offerOnline(meta); renderRead(); return;
        }
        if (ext === 'sqlite' || ext === 'db') throw new Error('this is not an Islamic Library book file.');
        if (ext === 'epub' || file.type === 'application/epub+zip') res = await parseEpub(await file.arrayBuffer());
        else if (ext === 'pdf' || file.type === 'application/pdf') {
            const bytes = new Uint8Array(await file.arrayBuffer());
            res = await parsePdf(bytes.slice()); // pdf.js takes over the buffer it's given, so it gets a copy
            if (res.scanned) {
                st.innerText = `"${res.title || name}" is a scanned book (pictures of pages): adding it to read page by page…`;
                const meta = await addScanBook(res.title || name, bytes, res.pages);
                st.innerText = `Added "${meta.title}" (${meta.chapters} scanned pages). It opens page by page, as printed: swipe to turn, pinch or double-tap to zoom.`;
                offerOnline(meta); renderRead(); return;
            }
        }
        else if (ext === 'docx' || /wordprocessingml/.test(file.type)) res = await parseDocx(await file.arrayBuffer());
        else if (ext === 'doc' || file.type === 'application/msword') res = parseOldDoc(await file.arrayBuffer());
        else if (ext === 'html' || ext === 'htm' || file.type === 'text/html') { const doc = new DOMParser().parseFromString(await file.text(), 'text/html'); res = { title: (doc.title || '').trim(), lang: doc.documentElement.lang || '', chapters: blocksToChapters(htmlToBlocks(doc)) }; }
        else res = { title: '', lang: '', chapters: textToChapters(await file.text()) };
        const meta = await addBookToLibrary(res.title || name, res.chapters, res.lang, ext);
        st.innerText = ext === 'pdf' ? `Added "${meta.title}". PDFs are read as plain text — if the words look broken, an EPUB or text copy of the book will read better.` : ext === 'doc' ? `Added "${meta.title}". Old Word files come in as plain text; if anything looks wrong, save it as .docx and add that instead.` : `Added "${meta.title}".`;
        offerOnline(meta);
        renderRead();
    } catch (e) { console.warn(e); st.innerText = `Couldn't read that file: ${e.message || e}`; }
}
// Word (.docx): paragraphs from word/document.xml; Heading / Title styles start chapters.
async function parseDocx(buf) {
    await loadScriptOnce('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js');
    const zip = await window.JSZip.loadAsync(buf);
    const f = zip.file('word/document.xml'); if (!f) throw new Error('Not a Word document');
    const xml = new DOMParser().parseFromString(await f.async('string'), 'application/xml');
    const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const blocks = [];
    for (const p of xml.getElementsByTagNameNS(W, 'p')) {
        let t = '';
        for (const n of p.getElementsByTagNameNS(W, '*')) {
            if (n.localName === 't') t += n.textContent;
            else if (n.localName === 'tab') t += ' ';
            else if (n.localName === 'br' || n.localName === 'cr') t += ' ';
        }
        t = t.replace(/\s+/g, ' ').trim(); if (!t) continue;
        const st = p.getElementsByTagNameNS(W, 'pStyle')[0], style = st ? (st.getAttributeNS(W, 'val') || st.getAttribute('w:val') || '') : '';
        const list = p.getElementsByTagNameNS(W, 'numPr').length > 0;
        blocks.push(/^(Heading[1-3]|Title|berschrift[1-3])$/i.test(style.replace(/\s/g, '')) && t.length < 140 ? { t, h: 1 } : { t: list ? '• ' + t : t });
    }
    let title = '';
    try { const core = zip.file('docProps/core.xml'); if (core) title = ((new DOMParser().parseFromString(await core.async('string'), 'application/xml').getElementsByTagName('dc:title')[0] || {}).textContent || '').trim(); } catch (e) { }
    if (!blocks.length) throw new Error('No text found in this Word file.');
    return { title, lang: '', chapters: blocksToChapters(blocks) };
}
// Old Word (.doc): no full parser here, so pull out the readable text runs (Unicode first, then plain).
function parseOldDoc(buf) {
    const b = new Uint8Array(buf);
    // Latin, punctuation and Arabic only: other ranges are where plain bytes read as two-byte characters land
    const ok = c => (c >= 32 && c < 0x7F) || (c >= 0xA0 && c < 0x250) || (c >= 0x600 && c < 0x700) || (c >= 0x750 && c < 0x780) || (c >= 0x2000 && c < 0x2070) || (c >= 0xFB50 && c < 0xFE00) || (c >= 0xFE70 && c < 0xFF00) || c === 13 || c === 9 || c === 11;
    const letters = t => (t.match(/[\p{L}]/gu) || []).length;
    // UTF-16LE runs
    let u = [], cur = '';
    for (let i = 0; i + 1 < b.length; i += 2) {
        const c = b[i] | (b[i + 1] << 8);
        if (ok(c)) cur += String.fromCharCode(c); else { if (cur.length >= 12 && letters(cur) > cur.length * 0.5) u.push(cur); cur = ''; }
    }
    if (cur.length >= 12) u.push(cur);
    // 8-bit runs (Windows-1252)
    let a = []; cur = '';
    for (let i = 0; i < b.length; i++) {
        const c = b[i];
        if ((c >= 32 && c < 127) || c >= 160 || c === 13 || c === 9) cur += String.fromCharCode(c); else { if (cur.length >= 30 && letters(cur) > cur.length * 0.6) a.push(cur); cur = ''; }
    }
    if (cur.length >= 30) a.push(cur);
    const pick = letters(u.join('')) >= letters(a.join('')) * 0.8 ? u : a;
    const text = pick.join('\r').replace(/[\u0007\u000b]/g, '\r').split(/\r+/).map(x => x.replace(/\s+/g, ' ').trim()).filter(x => x.length > 1 && letters(x) >= 2);
    // drop font tables / style names that sneak in at the end
    const seen = new Set(), paras = text.filter(x => { if (seen.has(x)) return false; seen.add(x); return !/^(Times New Roman|Arial|Calibri|Normal|Default Paragraph Font|Table Normal|Heading \d|Title|Microsoft Office Word|Word\.Document\.\d+|MSWordDoc)$/i.test(x); });
    if (!paras.length) throw new Error('No readable text found in this .doc file. Save it as .docx and try again.');
    return { title: '', lang: '', chapters: textToChapters(paras.join('\n\n')) };
}
// Google Docs link: shared docs open with the app key; others ask once for read access to your Drive.
const DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const DRIVE_READ_SCOPE = 'https://www.googleapis.com/auth/drive.readonly';
const DRIVE_API_ENABLE_URL = `https://console.cloud.google.com/apis/library/drive.googleapis.com?project=${firebaseConfig.projectId}`;
function gdocId(url) { const m = String(url || '').match(/\/document\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]{20,})/) || String(url || '').match(/[?&]id=([a-zA-Z0-9_-]{20,})/); return m ? m[1] : (/^[a-zA-Z0-9_-]{25,}$/.test(String(url || '').trim()) ? url.trim() : ''); }
async function driveError(r) {
    let m = ''; try { m = (await r.json()).error.message || ''; } catch (e) { }
    const err = new Error(m || ('HTTP ' + r.status)); err.status = r.status;
    if (r.status === 403 && /Drive API|has not been used|disabled/i.test(m)) err.enable = true;
    return err;
}
function openGdocImport() { document.getElementById('gdoc-url').value = ''; document.getElementById('gdoc-status').innerHTML = ''; openModal('gdoc-modal'); focusSoon('gdoc-url'); }
async function importGdoc() {
    const id = gdocId(document.getElementById('gdoc-url').value), st = document.getElementById('gdoc-status');
    if (!id) { st.innerText = 'That doesn\'t look like a Google Docs link (docs.google.com/document/d/…).'; return; }
    st.innerText = 'Opening the document…';
    const exp = (auth) => fetch(`https://www.googleapis.com/drive/v3/files/${id}/export?mimeType=text/html${auth ? '' : '&key=' + firebaseConfig.apiKey}`, auth ? { headers: { Authorization: 'Bearer ' + auth } } : {});
    try {
        let r = await exp('').catch(() => null);
        if (!r || !r.ok) {
            st.innerText = 'Asking Google for permission to read it…';
            const tok = await googleToken(DRIVE_READ_SCOPE, 'hisab_gd_read');
            r = await exp(tok);
            if (r.status === 401) r = await exp(await googleToken(DRIVE_READ_SCOPE, 'hisab_gd_read', true));
        }
        if (!r.ok) throw await driveError(r);
        const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
        let title = (doc.title || '').trim();
        try { const m = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?fields=name&key=${firebaseConfig.apiKey}`); if (m.ok) title = (await m.json()).name || title; } catch (e) { }
        const meta = await addBookToLibrary(title || 'Google Doc', blocksToChapters(htmlToBlocks(doc)), doc.documentElement.lang || '', 'gdoc');
        closeModal('gdoc-modal'); renderRead(); showToast(`Added "${meta.title}"`, '📚'); offerOnline(meta);
    } catch (e) {
        console.warn(e);
        st.innerHTML = e.enable ? `Google Drive isn't switched on for Hisab yet. <a href="${DRIVE_API_ENABLE_URL}" target="_blank" rel="noopener">Enable the Google Drive API</a> (one click, signed in as the app's owner), wait a minute, then try again.`
            : e.status === 404 ? 'Couldn\'t find that document. Check the link, or that it\'s shared with the Google account you use in Hisab.'
            : `Couldn't open it (${escapeHTML(e.message || String(e))}). In Google Docs you can also use File → Download → Microsoft Word (.docx) and add that file here.`;
    }
}
window.importGdoc = importGdoc; window.openGdocImport = openGdocImport;

// ---------- Online books: up to 5 books kept in a "Hisab books" folder in your Google Drive ----------
const ONLINE_MAX = 5;
const onlineBooks = () => rd().books.filter(b => b.drive && b.drive.id);
async function driveToken(force) { return googleToken(DRIVE_FILE_SCOPE, 'hisab_gd_file', force); }
async function driveFetch(url, opts = {}) {
    let tok = await driveToken();
    let r = await fetch(url, Object.assign({}, opts, { headers: Object.assign({}, opts.headers || {}, { Authorization: 'Bearer ' + tok }) }));
    if (r.status === 401) { tok = await driveToken(true); r = await fetch(url, Object.assign({}, opts, { headers: Object.assign({}, opts.headers || {}, { Authorization: 'Bearer ' + tok }) })); }
    if (!r.ok) throw await driveError(r);
    return r;
}
async function driveFolder() {
    const cached = localStorage.getItem('hisab_drive_folder'); if (cached) return cached;
    const q = encodeURIComponent("name='Hisab books' and mimeType='application/vnd.google-apps.folder' and trashed=false");
    const found = await (await driveFetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)&spaces=drive`)).json();
    let id = found.files && found.files[0] && found.files[0].id;
    if (!id) id = (await (await driveFetch('https://www.googleapis.com/drive/v3/files?fields=id', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Hisab books', mimeType: 'application/vnd.google-apps.folder' }) })).json()).id;
    localStorage.setItem('hisab_drive_folder', id);
    return id;
}
async function driveUpload(name, json, props) {
    const folder = await driveFolder();
    const meta = { name, parents: [folder], mimeType: 'application/json', appProperties: props || {} };
    const boundary = 'hisab' + Math.random().toString(36).slice(2);
    const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${json}\r\n--${boundary}--`;
    try { return await (await driveFetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,size', { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + boundary }, body })).json(); }
    catch (e) { if (e.status === 404) { localStorage.removeItem('hisab_drive_folder'); } throw e; }
}
function driveFail(e, what) {
    console.warn(e);
    if (e && e.enable) showConfirmSheet(`Google Drive isn't switched on for Hisab yet. Open the Google Cloud page, click Enable (signed in as the app's owner), wait a minute, then try again.`, { title: 'Turn on Google Drive', icon: '☁️', okText: 'Open the page', cancelText: 'Later' }).then(ok => { if (ok) window.open(DRIVE_API_ENABLE_URL, '_blank', 'noopener'); });
    else if (e && /popup|cancel/i.test(e.code || e.message || '')) showToast('Google sign-in was closed. Try again when you\'re ready.', '☁️');
    else showToast(`${what}: ${e && e.message || e}`, '⚠️');
}
let onlineBusy = new Set();
async function putBookOnline(id) {
    const meta = rd().books.find(b => b.id === id); if (!meta || onlineBusy.has(id)) return;
    if (meta.drive && meta.drive.id) return;
    if (onlineBooks().length >= ONLINE_MAX) {
        const done = onlineBooks().find(b => b.finishedAt);
        if (done) { showConfirmSheet(`${ONLINE_MAX} books are already online. You've finished "${done.title}": delete its online copy from Drive and put this one online instead?`, { title: 'Online library is full', icon: '☁️', okText: 'Swap them', cancelText: 'Not now' }).then(async ok => { if (!ok) return; try { await driveDelete(done.drive.id); delete done.drive; saveData(); putBookOnline(id); } catch (e) { driveFail(e, "Couldn't delete it from Drive"); } }); }
        else showConfirmSheet(`${ONLINE_MAX} books are already online. Tap ☁ on one of them to delete it from Drive, then put this one online.`, { title: 'Online library is full', icon: '☁️', okText: 'OK', cancelText: 'Close' });
        return;
    }
    const book = await bookGet(id).catch(() => null);
    if (!book) { showToast('The file for this book is on your other device. Put it online from there.', '📚'); return; }
    onlineBusy.add(id); renderBookList();
    try {
        const up = book.kind === 'scan' ? await driveUploadBytes(`${meta.title.replace(/[\\/:*?"<>|]/g, ' ').slice(0, 80)}.pdf`, book.pdf, 'application/pdf', { hisabBookId: id, hisabKind: 'scan' }) : await driveUpload(`${meta.title.replace(/[\\/:*?"<>|]/g, ' ').slice(0, 80)}.hisab-book.json`, JSON.stringify(Object.assign({ v: 1, id: book.id, title: book.title, lang: book.lang, chapters: book.chapters }, book.toc ? { toc: book.toc, pagesBook: true } : {})), { hisabBookId: id });
        meta.drive = { id: up.id, at: Date.now(), size: Number(up.size) || 0 };
        saveData(); showToast(`"${meta.title}" is online. It opens on your phone and PC.`, '☁️');
    } catch (e) { driveFail(e, 'Couldn\'t put it online'); }
    onlineBusy.delete(id); renderBookList();
}
async function driveDelete(fileId) {
    try { await driveFetch(`https://www.googleapis.com/drive/v3/files/${fileId}`, { method: 'DELETE' }); return true; }
    catch (e) { if (e.status === 404) return true; throw e; }
}
// Delete the online copy from Google Drive to free a slot. The book stays on devices that already have it.
function takeBookOffline(id, why) {
    const meta = rd().books.find(b => b.id === id); if (!meta || !meta.drive) return;
    const here = localBookIds && localBookIds.has(id);
    const lead = why === 'finished' ? `You finished "${meta.title}". ` : '';
    showConfirmSheet(`${lead}Delete its online copy from your Google Drive to free a slot (${onlineBooks().length} of ${ONLINE_MAX} used)? ${here ? 'It stays on this device' : 'It will no longer open on this device'}, and on any device that already downloaded it. Your place, bookmarks and notes stay. This can't be undone.`, { title: 'Delete from Drive', icon: '☁️', okText: 'Delete from Drive', cancelText: 'Keep online', danger: true }).then(async ok => {
        if (!ok) return;
        const driveId = meta.drive.id;
        try { await driveDelete(driveId); }
        catch (e) { driveFail(e, "Couldn't delete it from Drive"); return; }
        delete meta.drive; saveData(); renderBookList();
        showToast(`Deleted from Drive. ${ONLINE_MAX - onlineBooks().length} online slot${ONLINE_MAX - onlineBooks().length === 1 ? '' : 's'} free.`, '☁️');
    });
}
async function downloadOnlineBook(meta) {
    const st = document.getElementById('book-import-status'); if (st) st.innerText = `Downloading "${meta.title}" from your Drive…`;
    if (meta.kind === 'scan') {
        const bytes = new Uint8Array(await (await driveFetch(`https://www.googleapis.com/drive/v3/files/${meta.drive.id}?alt=media`)).arrayBuffer());
        await bookPut({ id: meta.id, title: meta.title, lang: meta.lang, kind: 'scan', pdf: bytes, pages: meta.chapters, chapters: [] });
        localBookIds && localBookIds.add(meta.id);
        if (st) st.innerText = '';
        return bookGet(meta.id);
    }
    const data = await (await driveFetch(`https://www.googleapis.com/drive/v3/files/${meta.drive.id}?alt=media`)).json();
    if (!data || !Array.isArray(data.chapters)) throw new Error('The online copy is damaged.');
    await bookPut(Object.assign({ id: meta.id, title: data.title || meta.title, lang: data.lang || meta.lang, chapters: data.chapters }, Array.isArray(data.toc) ? { toc: data.toc, pagesBook: true } : {}));
    localBookIds && localBookIds.add(meta.id);
    if (st) st.innerText = '';
    return bookGet(meta.id);
}
// After adding a book: a "Put online" button next to the "Added" message, while there's room.
function offerOnline(meta) {
    const st = document.getElementById('book-import-status'); if (!st) return;
    st.querySelectorAll('.offer-online, .offer-online-note').forEach(x => x.remove());
    if (meta && !st.innerText.includes(meta.title)) st.innerText = `Added "${meta.title}".`;
    if (!meta || (meta.drive && meta.drive.id) || onlineBooks().length >= ONLINE_MAX) return;
    if (!st.innerText.trim()) st.innerText = `Added "${meta.title}".`;
    st.insertAdjacentHTML('beforeend', ` <button class="btn-sm btn-soft offer-online" onclick="this.remove(); putBookOnline('${meta.id}')">☁ Put online</button> <span class="muted offer-online-note">to read it on your phone and PC too (${onlineBooks().length} of ${ONLINE_MAX} used)</span>`);
}
Object.assign(window, { putBookOnline, takeBookOffline });

function openPasteBook() { document.getElementById('paste-book-title').value = ''; document.getElementById('paste-book-text').value = ''; openModal('paste-book-modal'); focusSoon('paste-book-title'); }
async function savePastedBook() {
    const title = document.getElementById('paste-book-title').value.trim() || 'Untitled';
    const text = document.getElementById('paste-book-text').value;
    if (!text.trim()) return alert('Paste some text first.');
    try { const meta = await addBookToLibrary(title, textToChapters(text), '', 'paste'); closeModal('paste-book-modal'); renderRead(); showToast(`Added "${title}"`, '📚'); offerOnline(meta); }
    catch (e) { alert(e.message || e); }
}
async function renderBookList() {
    const el = document.getElementById('book-list'); if (!el) return;
    const books = rd().books;
    if (!books.length) { el.innerHTML = `<div class="muted" style="font-size:13px; padding:4px 2px;">No books yet.</div>`; return; }
    if (!localBookIds) await refreshLocalBookIds();
    const card = b => {
        const here = localBookIds.has(b.id), online = !!(b.drive && b.drive.id), busy = onlineBusy.has(b.id);
        const pct = b.chapters ? Math.round(((b.pos && b.pos.ch) || 0) / b.chapters * 100) : 0;
        const state = b.finishedAt ? 'finished' : pct ? pct + '% read' : 'not started';
        const where = busy ? 'putting online…' : online ? (b.finishedAt ? 'finished · tap ☁ to free its slot' : here ? state : state + ' · tap to download') : here ? state : 'on your other device';
        const cloud = busy ? `<span class="book-cloud busy" aria-hidden="true">☁</span>`
            : online ? `<button class="book-cloud on" onclick="takeBookOffline('${b.id}')" aria-label="Online: tap to delete from Drive" title="Online on all your devices · tap to delete from Drive">☁</button>`
            : here ? `<button class="book-cloud" onclick="putBookOnline('${b.id}')" aria-label="Put online" title="Put online (opens on all your devices)">☁</button>` : '';
        return `<div class="book-card-wrap"><div class="book-card ${b.lang === 'ar' ? 'ar' : ''} ${!here && !online ? 'away' : ''}">
            <button class="book-main" onclick="openBook('${b.id}')"><span class="book-cover">${b.lang === 'ar' ? 'ع' : 'Aa'}</span><span class="book-info"><b dir="auto">${escapeHTML(b.title)}</b><small>${b.kind === 'scan' ? `${b.chapters} scanned pages` : bookIsPaged(b) ? `${b.author ? escapeHTML(b.author) + ' · ' : ''}${b.chapters} pages` : `${b.chapters} ${b.chapters === 1 ? 'part' : 'parts'}`} · ${where}</small>${(here || online) ? `<span class="mini-bar"><span style="width:${b.finishedAt ? 100 : pct}%"></span></span>` : ''}</span></button>
            ${cloud}
            <button class="btn-icon" onclick="openBookExport('${b.id}')" aria-label="Notes and highlights" title="Notes &amp; highlights: send to NotebookLM, Google Docs or your journal">📝${bookNotes(b.id).length ? `<small class="bn-count">${bookNotes(b.id).length}</small>` : ''}</button>
            <button class="btn-icon" onclick="removeBook('${b.id}')" aria-label="Remove book"><svg class="icon icon-sm"><use href="#i-trash"/></svg></button>
        </div>${b.finishedAt ? '' : bookGoalRow(b)}</div>`;
    };
    const on = books.filter(b => b.drive && b.drive.id);
    const local = books.filter(b => !(b.drive && b.drive.id) && localBookIds.has(b.id));
    const away = books.filter(b => !(b.drive && b.drive.id) && !localBookIds.has(b.id));
    const open = localStorage.getItem('hisab_books_away') === '1';
    el.innerHTML = `<div class="book-sec"><h4>Online on all devices <span class="muted">${on.length} of ${ONLINE_MAX}</span></h4>
            ${on.length ? on.map(card).join('') : `<div class="field-hint" style="margin:0 0 10px;">Tap ☁ on a book to keep it in your Google Drive and read it on both your phone and PC (up to ${ONLINE_MAX}).</div>`}</div>
        ${local.length ? `<div class="book-sec"><h4>On this device</h4>${local.map(card).join('')}</div>` : ''}
        ${away.length ? `<div class="book-sec"><button class="book-sec-toggle" onclick="localStorage.setItem('hisab_books_away', '${open ? '0' : '1'}'); renderBookList();">${open ? '▾' : '▸'} On your other devices (${away.length})</button>${open ? away.map(card).join('') : ''}</div>` : ''}`;
}
window.renderBookList = renderBookList;
function removeBook(id) {
    const b = rd().books.find(x => x.id === id); if (!b) return;
    showConfirmSheet(`Remove "${b.title}" from your library on all your devices?${b.drive && b.drive.id ? ' Its online copy is deleted from your Google Drive too.' : ''} Your notes from it stay in Notes.`, { title: 'Remove book', icon: '📚', okText: 'Remove', danger: true }).then(async ok => {
        if (!ok) return;
        if (b.drive && b.drive.id) driveDelete(b.drive.id).catch(e => console.warn('Drive: could not delete the online copy', e));
        readerData.books = readerData.books.filter(x => x.id !== id);
        readerData.bookmarks = readerData.bookmarks.filter(x => x.bookId !== id);
        await bookDel(id); localBookIds && localBookIds.delete(id);
        saveData(); renderRead();
    });
}
async function openBook(id, ch, p) {
    const meta = rd().books.find(b => b.id === id);
    let book = await bookGet(id).catch(() => null);
    if (!book && meta && meta.drive && meta.drive.id) {
        try { book = await downloadOnlineBook(meta); renderBookList(); }
        catch (e) { const st = document.getElementById('book-import-status'); if (st) st.innerText = ''; driveFail(e, "Couldn't download it"); return; }
    }
    if (!book) {
        showConfirmSheet(`"${meta ? meta.title : 'This book'}" was added on another device. The file itself doesn't sync, so add the same file here once and your place, bookmarks and notes will be waiting.`, { title: 'Add the file on this device', icon: '📚', okText: 'Choose the file', cancelText: 'Not now' }).then(ok => { if (ok) { setReadView('library'); document.getElementById('book-file').click(); } });
        return;
    }
    openReaderShell('book');
    if (book.kind === 'scan') return openScanBook(id, book, meta, ch);
    bState = { id, book, meta };
    const pos = meta && meta.pos || { ch: 0, p: 0 };
    renderBookChapter(ch != null ? ch : pos.ch, p != null ? p : pos.p);
    if (ch == null && (pos.ch || pos.p)) setTimeout(() => showToast(`Back where you left off${book.chapters.length > 1 ? ' · ' + (book.chapters[pos.ch] && book.chapters[pos.ch].title || 'part ' + (pos.ch + 1)) : ''}`, '📖'), 400);
}
function markBookFinished() { const m = rd().books.find(b => b.id === bState.id); if (m) { m.finishedAt = Date.now(); m.pos = { ch: bState.ch, p: 0, at: Date.now() }; } saveData(); showToast(`Finished "${bState.book.title}" — well done`, '🎉'); closeReader(); if (m && m.drive && m.drive.id) setTimeout(() => takeBookOffline(m.id, 'finished'), 900); }

// ---------- Selecting text: copy, meaning, search, AI, note, journal ----------
function addToJournal(quote, label, note) {
    const k = toDateKey(Date.now());
    const entry = `“${quote}”${label ? `\n— ${label}` : ''}${note ? `\n${note}` : ''}`;
    journalData[k] = journalData[k] && journalData[k].trim() ? journalData[k].replace(/\s+$/, '') + '\n\n' + entry : entry;
    saveData();
    showToast("Added to today's journal", '📓');
}

// ---------- Notes ----------
function openReadNote(o) {
    const n = o.id ? rd().notes.find(x => x.id === o.id) : null;
    const src = n ? n.src : o.src, label = n ? n.label : o.label, quote = n ? n.quote : o.quote;
    document.getElementById('read-note-id').value = n ? n.id : '';
    document.getElementById('read-note-quote').innerText = quote || '';
    document.getElementById('read-note-quote').dataset.src = JSON.stringify(src || null);
    document.getElementById('read-note-quote').dataset.label = label || '';
    document.getElementById('read-note-src').innerText = label || '';
    document.getElementById('read-note-text').value = n ? (n.note || '') : '';
    document.getElementById('read-note-journal').checked = false;
    const ideaBox = document.getElementById('read-note-idea'); if (ideaBox) { ideaBox.checked = false; ideaBox.closest('label').style.display = n && cardList().some(c => c.noteId === n.id) ? 'none' : ''; }
    document.getElementById('read-note-delete').style.display = n ? '' : 'none';
    setNoteColor(n ? (n.color || 'yellow') : (o.color || 'yellow'));
    openModal('read-note-modal'); focusSoon('read-note-text');
}
function deleteReadNote() {
    const id = document.getElementById('read-note-id').value;
    readerData.notes = rd().notes.filter(x => x.id !== id);
    document.querySelectorAll(`mark.hl[data-note="${id}"]`).forEach(m => { const par = m.parentNode; m.replaceWith(...m.childNodes); par && par.normalize(); });
    closeModal('read-note-modal'); saveData(); if (!isReaderOpen()) renderRead();
}
function openReadSource(src) {
    if (!src) return;
    if (src.type === 'quran') openQuran(src.s, src.a);
    else if (src.type === 'book') openBook(src.bookId, src.ch, src.p);
    else if (src.type === 'shelf') { if (shelfList().some(b => b.id === src.bookId)) openTrackerBook('shelf', src.bookId); else showToast('That book is no longer in your tracker', '📕'); }
}
function renderReadNotes() {
    const el = document.getElementById('read-notes-list'); if (!el) return;
    const R = rd(), f = (document.getElementById('notes-filter')?.value || '').trim().toLowerCase();
    const items = [
        ...R.notes.map(n => ({ kind: 'note', at: n.at, n })),
        ...R.bookmarks.map(b => ({ kind: 'bm', at: b.at, b }))
    ].filter(x => !f || JSON.stringify(x.n || x.b).toLowerCase().includes(f)).sort((a, b) => (b.at || 0) - (a.at || 0));
    if (!items.length) { el.innerHTML = `<div class="muted" style="font-size:13px; padding:4px 2px;">${f ? 'Nothing matches.' : 'Select any text while reading to save a note, or tap an ayah to bookmark it.'}</div>`; return; }
    window.__readSrc = {};
    const ideaNotes = new Set(cardList().map(c => c.noteId).filter(Boolean));
    el.innerHTML = items.map(x => {
        const k = 'k' + Math.random().toString(36).slice(2, 8);
        if (x.kind === 'note') {
            const n = x.n; window.__readSrc[k] = n.src;
            return `<div class="note-card"><blockquote class="note-quote" dir="auto">${escapeHTML(n.quote)}</blockquote>${n.note ? `<div class="note-text" dir="auto">${escapeHTML(n.note)}</div>` : ''}
                <div class="note-foot"><button class="link-btn" onclick="openReadSource(window.__readSrc['${k}'])">${escapeHTML(n.label || 'Open')}</button><span>${new Date(n.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span>
                <button class="btn-icon" onclick="addToJournal(${escapeHTML(JSON.stringify(n.quote))}, ${escapeHTML(JSON.stringify(n.label || ''))}, ${escapeHTML(JSON.stringify(n.note || ''))})" title="Add to journal" aria-label="Add to journal">📓</button>
                <button class="btn-icon" onclick="copyText(${escapeHTML(JSON.stringify(n.quote + (n.label ? '\n— ' + n.label : '')))})" title="Copy" aria-label="Copy">⧉</button>
                <button class="btn-icon ${ideaNotes.has(n.id) ? 'on' : ''}" onclick="openIdea({ noteId: '${n.id}' })" title="${ideaNotes.has(n.id) ? 'Key idea saved — edit it' : 'Make it a key idea to review'}" aria-label="Key idea">🧠</button>
                <button class="btn-icon" onclick="${n.src && n.src.type === 'shelf' ? `openShelfHighlight({ id: '${n.id}' })` : `openReadNote({ id: '${n.id}' })`}" title="Edit" aria-label="Edit note">✏️</button></div></div>`;
        }
        const b = x.b; window.__readSrc[k] = b.type === 'quran' ? { type: 'quran', s: b.s, a: b.a } : { type: 'book', bookId: b.bookId, ch: b.ch, p: b.p };
        return `<div class="note-card bm-card"><div class="note-foot" style="margin:0;"><span>🔖</span><button class="link-btn" onclick="openReadSource(window.__readSrc['${k}'])">${escapeHTML(b.label)}</button><button class="btn-icon" onclick="removeBookmark('${b.id}')" aria-label="Remove bookmark"><svg class="icon icon-sm"><use href="#i-trash"/></svg></button></div>${b.text ? `<div class="note-text muted" dir="auto">${escapeHTML(b.text)}${b.text.length >= 140 ? '…' : ''}</div>` : ''}</div>`;
    }).join('');
}
function removeBookmark(id) { readerData.bookmarks = rd().bookmarks.filter(b => b.id !== id); saveData(); renderRead(); }

// scroll tracking + save when leaving
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && isReaderOpen()) { saveReaderPosition(); saveData(); } });
window.onThemeChanged = (prev => () => { try { prev && prev(); } catch (e) { } if (isReaderOpen() && (rv().theme || 'auto') === 'auto') applyReaderLook(); })(window.onThemeChanged);
Object.assign(window, { setWbw, toggleWbw, showWordCard, askAiWord, toggleArabicOnly, toggleReaderDark, toggleHighlighter, setHlColor, highlightSelectionSentence, closeReaderTips, setReaderOpt, goPage, nextPage, prevPage, markPageReadLater, toggleBookmarkHere, openBookFind, runBookFind, setNoteColor, toggleChrome, setReadView, renderSurahList, quranSearch, openQuran, closeReader, toggleReaderSettings, readerFont, setQuranTranslation, setReciter, toggleQuranBookmark, copyAyah, noteAyah, playFrom, toggleRecitation, openQuranLog, saveQuranLog, importBookFile, openPasteBook, savePastedBook, openBook, removeBook, renderBookChapter, bookmarkBookHere, markBookFinished, selAction, openReadNote, saveReadNote, deleteReadNote, openReadSource, renderReadNotes, removeBookmark, addToJournal, copyText, toggleQuranPause, skipAyah, stopRecitation, quranMiniOpen });

// ---------- Meanings, look-up and Ask Gemini (books and Quran) ----------
const TASHKEEL = /[ؐ-ًؚ-ٰٟۖ-ۭـ]/g;
const stripTags = h => { const d = document.createElement('div'); d.innerHTML = String(h || ''); return (d.textContent || '').replace(/\s+/g, ' ').trim(); };
const lookCache = new Map();
async function quickTranslate(text, to = 'en') {
    const key = 'tr:' + to + ':' + text; if (lookCache.has(key)) return lookCache.get(key);
    let out = '';
    try {
        const r = await fetch(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${to}&dt=t&q=${encodeURIComponent(text.slice(0, 1800))}`);
        if (r.ok) { const j = await r.json(); out = ((j && j[0]) || []).map(x => x && x[0] || '').join('').trim(); }
    } catch (e) { }
    if (!out) {
        try {
            const r = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(text.slice(0, 480))}&langpair=${isArabic(text) ? 'ar' : 'auto'}|${to}`);
            if (r.ok) { const j = await r.json(); out = (j.responseData && j.responseData.translatedText) || ''; }
        } catch (e) { }
    }
    if (out) lookCache.set(key, out);
    return out;
}
async function wiktionaryDefs(word, lang) {
    try {
        const r = await fetch(`https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(word)}`);
        if (!r.ok) return [];
        const j = await r.json();
        const groups = lang === 'ar' ? (j.ar || []).concat(...Object.values(j).flat().filter(g => g && /Arabic/.test(g.language || '') && !(j.ar || []).includes(g))) : (j.en || []);
        const out = [];
        for (const g of groups) for (const d of (g.definitions || [])) { const t = stripTags(d.definition); if (t && out.length < 4 && !out.some(o => o.t === t)) out.push({ pos: g.partOfSpeech || '', t }); }
        return out;
    } catch (e) { return []; }
}
// Arabic words carry prefixes (و ف ب ك ل ال) the dictionaries don't list: try the plain forms too.
function arabicCandidates(w) {
    const base = w.replace(TASHKEEL, '').replace(/ٱ/g, 'ا');
    const c = [base];
    const add = x => { if (x && x.length >= 2 && !c.includes(x)) c.push(x); };
    let x = base.replace(/^[وف]/, ''); add(x);
    for (const y of [base, x]) {
        add(y.replace(/^(بال|كال|فال|وال|لل|ال)/, ''));
        add(y.replace(/^[بكل]/, ''));
    }
    add(base.replace(/(ها|هم|هن|هما|كم|كن|نا|ه|ك|ي)$/, ''));
    return c.slice(0, 5);
}
// Wiktionary pages as plain lines: "#" lines are meanings, "#:" lines are examples.
function wikiClean(t) {
    return String(t || '')
        .replace(/\[\[(?:File|Image|ملف|صورة):[^\]]*\]\]/gi, '')
        .replace(/\{\{[^{}]*\}\}/g, '').replace(/\{\{[^{}]*\}\}/g, '')
        .replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, '$1').replace(/\[\[([^\]]*)\]\]/g, '$1')
        .replace(/'{2,}/g, '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').replace(/^[\s.،,;:]+/, '').trim();
}
async function wikiText(host, page) {
    try {
        const r = await fetch(`https://${host}/w/api.php?action=parse&page=${encodeURIComponent(page)}&prop=wikitext&format=json&origin=*&redirects=1`);
        if (!r.ok) return '';
        const j = await r.json(); return (j.parse && j.parse.wikitext && j.parse.wikitext['*']) || '';
    } catch (e) { return ''; }
}
// Simple English Wiktionary: meanings written for learners.
async function simpleEnglishDefs(word, hops = 0) {
    const txt = await wikiText('simple.wiktionary.org', word); if (!txt) return null;
    const defs = []; let pos = '';
    for (const line of txt.split('\n')) {
        const h = line.match(/^==+\s*([^=]+?)\s*==+/); if (h) { pos = h[1]; continue; }
        if (!/^#(?![:*])/.test(line)) continue;
        const of = line.match(/\{\{[^|}]*\bof\|([^|}]+)/i);
        if (of && hops < 1) { const base = await simpleEnglishDefs(of[1].trim(), hops + 1); if (base) return Object.assign(base, { note: `${wikiClean(line.slice(1).replace(/\{\{([^|}]*)\|([^|}]+)[^}]*\}\}/, '$1 $2')).replace(/\s+/g, ' ')}` }); continue; }
        const t = wikiClean(line.slice(1)); if (t && t.length > 2 && defs.length < 3 && !/^(Pronunciation|Related)/i.test(pos)) defs.push({ pos, t });
    }
    return defs.length ? { defs, word } : null;
}
// Arabic Wiktionary: meanings in Arabic. Follows the "see also" / list pages to the voweled entry.
async function arabicDefs(word, hops = 0) {
    let txt = await wikiText('ar.wiktionary.org', word); if (!txt) return null;
    const cut = txt.search(/==\s*\{\{اللغة\|(?!عربية)/); const arPart = cut > 0 ? txt.slice(0, cut) : txt;
    const defs = [];
    for (const line of arPart.split('\n')) { if (/^#(?![:*])/.test(line)) { const t = wikiClean(line.slice(1)); if (t && defs.length < 3) defs.push({ pos: '', t }); } }
    if (defs.length) return { defs, word };
    if (hops >= 2) return null;
    const plain = word.replace(TASHKEEL, '');
    const links = [...arPart.matchAll(/\{\{(?:أيضا|:)\|?([^|}]+)/g), ...arPart.matchAll(/^\*\s*\[\[([^\]|]+)/gm), ...arPart.matchAll(/\{\{:([^|}]+)\}\}/g)].map(m => m[1].trim()).filter(Boolean);
    const seen = new Set();
    for (const l of links.sort((a, b) => (b.replace(TASHKEEL, '') === plain) - (a.replace(TASHKEEL, '') === plain))) {
        if (seen.has(l) || l === word) continue; seen.add(l);
        const d = await arabicDefs(l, hops + 1); if (d) return d;
        if (seen.size >= 3) break;
    }
    return null;
}
function simpleStems(w) {
    const c = [];
    const add = x => { if (x && x.length > 2 && x !== w && !c.includes(x)) c.push(x); };
    if (/ies$/.test(w)) add(w.replace(/ies$/, 'y'));
    if (/es$/.test(w)) add(w.replace(/es$/, ''));
    if (/s$/.test(w)) add(w.replace(/s$/, ''));
    if (/ied$/.test(w)) add(w.replace(/ied$/, 'y'));
    if (/ed$/.test(w)) { add(w.replace(/d$/, '')); add(w.replace(/ed$/, '')); }
    if (/ing$/.test(w)) { add(w.replace(/ing$/, '')); add(w.replace(/ing$/, 'e')); }
    if (/ly$/.test(w)) add(w.replace(/ly$/, ''));
    return c.slice(0, 3);
}
async function lookupWord(word) {
    const ar = isArabic(word), w = ar ? word.replace(TASHKEEL, '') : word.toLowerCase();
    const key = (ar ? 'ar:' : 'en:') + w; if (lookCache.has(key)) return lookCache.get(key);
    const res = { word, gloss: '', ph: '', defs: [], src: '', simple: [], simpleSrc: '' };
    if (ar) {
        // simple Arabic meaning (Arabic Wiktionary), alongside the English one
        const simpleAr = (async () => { for (const c of arabicCandidates(w)) { const d = await arabicDefs(c); if (d) { res.simple = d.defs; res.simpleSrc = 'ويكاموس' + (d.word.replace(TASHKEEL, '') !== w ? ` · ${d.word}` : ''); return; } } })();

        const [gloss] = await Promise.all([quickTranslate(w), (async () => {
            for (const c of arabicCandidates(w)) { const d = await wiktionaryDefs(c, 'ar'); if (d.length) { res.defs = d; res.src = 'Wiktionary' + (c !== w ? ` (${c})` : ''); break; } }
        })()]);
        res.gloss = gloss;
        await simpleAr;
        if (!res.simple.length) { // no dictionary entry: the Arabic encyclopedia's first lines, in Arabic
            for (const c of arabicCandidates(w).slice(0, 2)) {
                try {
                    const r = await fetch(`https://ar.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(c)}`);
                    if (r.ok) { const j = await r.json(); if (j.extract && j.type !== 'disambiguation') { res.simple = [{ pos: '', t: j.extract.slice(0, 240) + (j.extract.length > 240 ? '…' : '') }]; res.simpleSrc = 'ويكيبيديا'; break; } }
                } catch (e) { }
            }
        }
    } else if (w.split(/\s+/).length === 1) {
        for (const c of [w, ...simpleStems(w)]) { const d = await simpleEnglishDefs(c); if (d) { res.simple = d.defs; res.simpleSrc = 'Simple English Wiktionary' + (d.word !== w ? ` · ${d.word}` : '') ; res.note = d.note || ''; break; } }
        try {
            const r = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(w)}`);
            if (r.ok) { const j = await r.json(), e = j[0] || {}; res.ph = e.phonetic || ((e.phonetics || []).find(p => p.text) || {}).text || ''; for (const m of (e.meanings || [])) for (const d of (m.definitions || []).slice(0, 2)) if (res.defs.length < 4) res.defs.push({ pos: m.partOfSpeech || '', t: d.definition || '' }); res.src = 'Dictionary'; }
        } catch (e) { }
        if (!res.defs.length) { res.defs = await wiktionaryDefs(w, 'en'); if (res.defs.length) res.src = 'Wiktionary'; }
    }
    if (!res.defs.length && !res.gloss && !res.simple.length) {
        try {
            const r = await fetch(`https://${ar ? 'ar' : 'en'}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(w.replace(/\s+/g, '_'))}`);
            if (r.ok) { const j = await r.json(); if (j.extract && j.type !== 'disambiguation') { res.defs = [{ pos: '', t: j.extract.slice(0, 260) + (j.extract.length > 260 ? '…' : '') }]; res.src = 'Wikipedia'; } }
        } catch (e) { }
    }
    if (!ar && !res.defs.length) res.gloss = '';
    if (!ar && res.simple.length) { res.defs = []; res.src = ''; } // the simple meaning is enough; the full dictionary is a tap away
    lookCache.set(key, res);
    return res;
}
let lookCtx = null; // { word, sentence, src, label }
function placeCard(card, rect) {
    const vw = window.innerWidth, vh = window.innerHeight, cw = card.offsetWidth, ch = card.offsetHeight;
    const tools = $r('sel-tools');
    if (tools && tools.style.display !== 'none') {
        // keep clear of the selection popup: above it if there's room, otherwise below it
        const t = tools.getBoundingClientRect();
        const top = t.top - ch - 8 > 56 ? t.top - ch - 8 : Math.min(vh - ch - 8, t.bottom + 8);
        card.style.top = Math.max(8, top) + 'px';
        card.style.left = Math.max(8, Math.min(vw - cw - 8, t.left + t.width / 2 - cw / 2)) + 'px';
        return;
    }
    let top = rect ? rect.bottom + 10 : vh / 3; if (top + ch > vh - 10) top = Math.max(56, (rect ? rect.top : vh) - ch - 10);
    card.style.top = top + 'px';
    card.style.left = Math.max(8, Math.min(vw - cw - 8, rect ? rect.left + rect.width / 2 - cw / 2 : (vw - cw) / 2)) + 'px';
}
// The meaning card, for a tapped word or a short selection.
async function showLookupCard(word, rect, ctx) {
    const card = $r('dict-card');
    const w = String(word || '').replace(/[^\p{L}\p{M}\s'’-]/gu, '').trim(); if (!w) { card.hidden = true; return; }
    const ar = isArabic(w);
    lookCtx = Object.assign({ word: w, sentence: '', src: null, label: '' }, ctx || {});
    card.classList.remove('wide');
    card.hidden = false; card.dataset.kind = lookCtx.fromSelection ? 'sel' : 'word'; // a selection's card goes when the selection does
    const links = ar ? arabicLookLinks(w) : `<a href="${ar ? `https://www.almaany.com/en/dict/ar-en/${encodeURIComponent(w.replace(TASHKEEL, ''))}/` : `https://www.google.com/search?q=${encodeURIComponent('define ' + w)}`}" target="_blank" rel="noopener">Dictionary ↗</a>${lookCtx.sentence && (ar || !/^[\x00-\x7F’‘“”—–…]*$/.test(lookCtx.sentence)) ? `<a href="#" onclick="translateLookSentence(); return false;">Sentence in English</a>` : ''}<a href="#" onclick="askAboutWord(); return false;">✨ Ask ${escapeHTML(siteLabel(lookCtx.sentence || lookCtx.word))}</a>`;
    card.innerHTML = `<div class="dc-word${ar ? ' dc-arw' : ''}" dir="auto">${escapeHTML(w)}</div><div class="dc-body muted">Looking up…</div><div class="dc-sent" hidden></div><div class="dc-links">${links}</div>`;
    placeCard(card, rect);
    const res = await lookupWord(w);
    if (card.hidden || lookCtx.word !== w) return;
    if (ar) { card.querySelector('.dc-body').outerHTML = arabicLookBody(res); placeCard(card, rect); return; }
    const simple = res.simple && res.simple.length ? `<div class="dc-simple" dir="${ar ? 'rtl' : 'auto'}" ${ar ? 'lang="ar"' : ''}>${res.simple.map(d => `<div class="dc-def">${d.pos && !ar ? `<i>${escapeHTML(d.pos.toLowerCase())}</i> ` : ''}${escapeHTML(d.t)}</div>`).join('')}<div class="dc-src">${escapeHTML(res.simpleSrc)}</div></div>` : '';
    const body = (res.ph ? `<div class="dc-ph">${escapeHTML(res.ph)}</div>` : '')
        + simple
        + (res.note ? `<div class="dc-src">${escapeHTML(res.note)}</div>` : '')
        + (res.gloss ? `${simple ? '<div class="dc-src" style="margin-top:6px;">In English</div>' : ''}<div class="dc-gloss">${escapeHTML(res.gloss)}</div>` : '')
        + (ar && res.simple.length ? [] : res.defs).map(d => `<div class="dc-def" dir="auto">${d.pos ? `<i>${escapeHTML(d.pos.toLowerCase())}</i> ` : ''}${escapeHTML(d.t)}</div>`).join('')
        + (res.src && !(ar && res.simple.length) ? `<div class="dc-src">${escapeHTML(res.src)}</div>` : '');
    if (!body && ctx && ctx.fromSelection && !ar && w.includes(' ')) { card.hidden = true; return; } // a short phrase with no entry: the popup is enough
    card.querySelector('.dc-body').outerHTML = body ? `<div class="dc-body">${body}</div>` : `<div class="dc-body muted">No meaning found. Try the dictionary or Ask Gemini.</div>`;
    placeCard(card, rect);
}
async function translateLookSentence() {
    const card = $r('dict-card'), box = card.querySelector('.dc-sent'); if (!box || !lookCtx || !lookCtx.sentence) return;
    card.dataset.kind = 'word'; clearTimeout(selHideTimer);
    box.hidden = false; box.innerHTML = `<span class="muted">Translating…</span>`;
    const t = await quickTranslate(lookCtx.sentence);
    box.innerHTML = t ? `<div class="dc-src">This sentence in English</div><div dir="auto">${escapeHTML(t)}</div>` : `<span class="muted">Couldn't translate right now.</span>`;
}
function askAboutWord() {
    if (!lookCtx) return;
    $r('dict-card').hidden = true;
    openAiAsk({ text: lookCtx.sentence || lookCtx.word, word: lookCtx.word, src: lookCtx.src, label: lookCtx.label, sentence: lookCtx.sentence, para: lookCtx.para });
}
// The word under a tap, with the sentence and paragraph around it.
function wordAtPoint(x, y) {
    const c = caretAt(x, y); if (!c || !c.node || c.node.nodeType !== 3) return null;
    const box = sentenceContainer(c.node), host = box && box.closest('[data-src]'); if (!box || !host) return null;
    const t = c.node.data, isW = ch => /[\p{L}\p{M}'’-]/u.test(ch || '');
    let s = c.offset, e = c.offset;
    if (!isW(t[s]) && isW(t[s - 1])) s = e = s - 1;
    if (!isW(t[s])) return null;
    while (s > 0 && isW(t[s - 1])) s--;
    while (e < t.length && isW(t[e])) e++;
    const word = t.slice(s, e).replace(/^['’-]+|['’-]+$/g, ''); if (!word) return null;
    let rect = null; try { const r = document.createRange(); r.setStart(c.node, s); r.setEnd(c.node, e); rect = r.getBoundingClientRect(); } catch (err) { }
    if (rect && (x < rect.left - 4 || x > rect.right + 4 || y < rect.top - 4 || y > rect.bottom + 4)) return null; // tapped beside the text
    const info = hostSrc(host) || {};
    return { word, rect, sentence: sentenceAround(box, c.node, s), para: paraText(host), src: info.src || null, label: info.label || '' };
}
function paraText(host) {
    if (!host) return '';
    const c = host.cloneNode(true); c.querySelectorAll('.ay-n, .tr-ref, .sajda, .ay-tools, button').forEach(x => x.remove());
    return (c.innerText || c.textContent || '').replace(/\s+/g, ' ').trim();
}
function bookTapOn() { return !!rv().bookTap; }
function toggleBookTap() {
    rv().bookTap = !rv().bookTap; saveData(); renderReaderFoot();
    showToast(rv().bookTap ? 'Double-tap any word to see its meaning' : 'Word meanings off', '📖');
}
// "Search" in the selection popup: answers in the app, the web stays one tap away.
async function showLookupPanel(info) {
    const t = info.text.slice(0, 600), ar = isArabic(t);
    const card = $r('dict-card');
    lookCtx = { word: '', sentence: t, src: info.src, label: info.label, para: info.para };
    card.classList.add('wide'); card.hidden = false; card.dataset.kind = 'word';
    const lang = ar ? 'ar' : 'en';
    card.innerHTML = `<div class="dc-quote" dir="auto">${escapeHTML(t.length > 160 ? t.slice(0, 160) + '…' : t)}</div>
        ${ar || !/^[\x00-\x7F’‘“”—–…]*$/.test(t) ? `<div class="dc-sent"><span class="muted">Translating…</span></div>` : ''}
        <div class="dc-wiki"><span class="muted">Searching Wikipedia…</span></div>
        <div class="dc-links"><a href="https://www.google.com/search?q=${encodeURIComponent(t.slice(0, 300))}" target="_blank" rel="noopener">Google ↗</a><a href="#" onclick="askAboutWord(); return false;">✨ Ask ${escapeHTML(siteLabel(lookCtx.sentence || lookCtx.word))}</a></div>`;
    placeCard(card, info.rect);
    const sent = card.querySelector('.dc-sent');
    if (sent) quickTranslate(t).then(tr => { if (card.contains(sent)) { sent.innerHTML = tr ? `<div class="dc-src">In English</div><div>${escapeHTML(tr)}</div>` : ''; placeCard(card, info.rect); } });
    let html = '';
    try {
        const r = await fetch(`https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(t.slice(0, 250))}&srlimit=3&format=json&origin=*`);
        if (r.ok) { const j = await r.json(); html = ((j.query && j.query.search) || []).map(x => `<a class="dc-res" href="https://${lang}.wikipedia.org/wiki/${encodeURIComponent(x.title.replace(/ /g, '_'))}" target="_blank" rel="noopener" dir="auto"><b>${escapeHTML(x.title)}</b><span>${escapeHTML(stripTags(x.snippet))}…</span></a>`).join(''); }
    } catch (e) { }
    const wk = card.querySelector('.dc-wiki'); if (!wk) return;
    wk.innerHTML = html ? `<div class="dc-src">Wikipedia</div>${html}` : `<div class="muted" style="font-size:12.5px;">Nothing on Wikipedia. Try Google or Ask Gemini.</div>`;
    placeCard(card, info.rect);
}

// ---------- Ask Gemini (or another AI) about a word, sentence or paragraph ----------
const AI_SITES = {
    gemini: { name: 'Gemini', url: q => `https://gemini.google.com/app?q=${encodeURIComponent(q)}` },
    chatgpt: { name: 'ChatGPT', url: q => `https://chatgpt.com/?q=${encodeURIComponent(q)}` },
    claude: { name: 'Claude', url: q => `https://claude.ai/new?q=${encodeURIComponent(q)}` }
};
let aiAsk = null;
// Your Gemini skills, used with a mention: "@english-helper <text>" ("/" works if you switch it). Arabic text goes to the Arabic one.
function skillMark() { return rv().skillMark === '/' ? '/' : '@'; }
const skillSlug = n => String(n || '').trim().replace(/^[\/@]+/, '').toLowerCase().replace(/[\s_]+/g, '-').replace(/[^\p{L}\p{N}-]/gu, '');
function mySkills() { const k = rv().skills || {}; return { en: k.en || '', ar: k.ar || '' }; }
function hasSkills() { const k = mySkills(); return !!(k.en || k.ar); }
function aiSite() { const a = rv().ai; if (a === 'skill' && hasSkills()) return 'skill'; return AI_SITES[a] ? a : 'gemini'; }
function skillFor(t) { const k = mySkills(); return isArabic(t) ? (k.ar || k.en) : (k.en || k.ar); }
function siteLabel(t) { const k = aiSite(); if (k === 'skill') return skillMark() + skillFor(t || ''); return AI_SITES[k].name; }
function selectionScopes() {
    const sel = window.getSelection(); if (!sel || sel.isCollapsed) return {};
    const r = sel.getRangeAt(0), box = sentenceContainer(r.startContainer), host = box && box.closest('[data-src]');
    if (!box) return {};
    const endBox = sentenceContainer(r.endContainer);
    return { sentence: endBox === box ? sentenceAround(box, r.startContainer, r.startOffset, r.endContainer, r.endOffset) : sentenceAround(box, r.startContainer, r.startOffset), para: paraText(host || box) };
}
function openAiAsk(o) {
    const sel = o.text || '';
    const scopes = [];
    const add = (k, label, t) => { t = String(t || '').replace(/\s+/g, ' ').trim(); if (t && !scopes.some(s => s.t === t)) scopes.push({ k, label, t }); };
    if (o.word) add('word', 'Word', o.word);
    add('sel', o.word ? 'Sentence' : 'Selected', sel);
    add('sentence', 'Sentence', o.sentence);
    add('para', o.src && o.src.type === 'quran' ? 'Whole ayah' : 'Paragraph', o.para);
    aiAsk = { scopes, scope: o.word && scopes.find(s => s.k === 'word') ? 'word' : scopes.find(s => s.k === 'sel') ? 'sel' : (scopes[0] || {}).k, task: o.word ? 'word' : 'detail', src: o.src, label: o.label, word: o.word };
    $r('ai-ask-q').value = '';
    renderAiAsk();
    try { window.getSelection().removeAllRanges(); } catch (e) { }
    hideSelTools(true);
    openModal('ai-ask-modal');
}
function aiAskText() { const s = aiAsk.scopes.find(x => x.k === aiAsk.scope) || aiAsk.scopes[0]; return s ? s.t : ''; }
function renderAiAsk() {
    if (!aiAsk) return;
    const t = aiAskText(), ar = isArabic(t), gem = aiSite() === 'skill', name = siteLabel(t);
    $r('ai-ask-title').innerText = 'Ask ' + name;
    $r('ai-ask-scopes').innerHTML = aiAsk.scopes.length > 1 ? aiAsk.scopes.map(s => `<button class="filter-pill ${s.k === aiAsk.scope ? 'active' : ''}" onclick="setAiScope('${s.k}')">${s.label}</button>`).join('') : '';
    $r('ai-ask-text').innerText = t.length > 700 ? t.slice(0, 700) + '…' : t;
    $r('ai-ask-text').dir = 'auto';
    $r('ai-ask-src').innerText = aiAsk.label || '';
    const tasks = [['detail', 'Explain in detail'], ...(ar ? [['simple-ar', 'عربي مبسط · Simple Arabic']] : []), ['simple', 'Simple English'], ...(ar ? [['translate', 'Translate'], ['words', 'Word by word']] : [['words', 'Hard words']])];
    if (aiAsk.scope === 'word') tasks.unshift(['word', ar ? 'معنى الكلمة · This word' : 'This word']);
    if (!tasks.some(x => x[0] === aiAsk.task)) aiAsk.task = tasks[0][0];
    $r('ai-ask-tasks').innerHTML = tasks.map(([k, l]) => `<button class="filter-pill ${k === aiAsk.task ? 'active' : ''}" onclick="setAiTask('${k}')">${l}</button>`).join('');
    $r('ai-ask-tasks-wrap').style.display = gem ? 'none' : '';
    $r('ai-ask-gemnote').hidden = !gem;
    if (gem) $r('ai-ask-gemnote').innerHTML = `Gemini gets <b>${escapeHTML(name)}</b> followed by the text, so your skill does the explaining.`;
    const k = mySkills();
    $r('ai-ask-site').innerHTML = (hasSkills() ? `<option value="skill">My skills (${[k.en, k.ar].filter(Boolean).map(x => skillMark() + escapeHTML(x)).join(' · ')})</option>` : '') + Object.entries(AI_SITES).map(([k2, v]) => `<option value="${k2}">${v.name}</option>`).join('');
    $r('ai-ask-site').value = aiSite();
    $r('ai-ask-go').innerText = gem ? `Open Gemini with ${name}` : 'Open in ' + name;
    const share = $r('ai-ask-share'); if (share) share.style.display = navigator.share && matchMedia('(pointer: coarse)').matches ? '' : 'none';
    const quick = $r('ai-ask-quick'); quick.hidden = true; quick.innerHTML = '';
    $r('ai-ask-trbtn').style.display = ar || !/^[\x00-\x7F’‘“”—–…]*$/.test(t) ? '' : 'none';
}
function setAiScope(k) { aiAsk.scope = k; renderAiAsk(); }
function setAiTask(k) { aiAsk.task = k; renderAiAsk(); }
function setAiSite(k) { if (AI_SITES[k] || k === 'skill') { rv().ai = k; saveData(); } renderAiAsk(); }
function toggleGemSetup(open) {
    const box = $r('ai-gem-setup'); const show = open === undefined ? box.hidden : open;
    box.hidden = !show;
    if (show) { $r('skill-mark').value = skillMark(); document.querySelectorAll('#ai-gem-setup .skill-row span').forEach(x => x.innerText = skillMark()); const k = mySkills(); $r('skill-en').value = k.en || (hasSkills() ? '' : 'english-helper'); $r('skill-ar').value = k.ar || (hasSkills() ? '' : 'arabic-helper'); }
}
function setSkillMark(m) { document.querySelectorAll('#ai-gem-setup .skill-row span').forEach(x => x.innerText = m === '/' ? '/' : '@'); }
function saveGems() {
    const en = skillSlug($r('skill-en').value), ar = skillSlug($r('skill-ar').value);
    rv().skills = { en, ar }; rv().skillMark = $r('skill-mark').value === '/' ? '/' : '@';
    rv().ai = hasSkills() ? 'skill' : (rv().ai === 'skill' ? 'gemini' : rv().ai);
    saveData(); toggleGemSetup(false); renderAiAsk();
    showToast(hasSkills() ? 'Skills saved. Text goes to the right skill by language.' : 'Skills cleared', '✨');
}
function aiPrompt() {
    const t = aiAskText().slice(0, 4000), ar = isArabic(t), quran = aiAsk.src && aiAsk.src.type === 'quran';
    const where = quran ? `the Quran (${aiAsk.label})` : aiAsk.label ? `"${aiAsk.label}"` : 'a book';
    const own = $r('ai-ask-q').value.trim();
    if (aiSite() === 'skill') return `${skillMark()}${skillFor(t)} ${own ? own + '\n\n' : ''}${t}`; // the skill has its own instructions
    const block = `\n\n"""\n${t}\n"""`;
    if (own) return `I'm reading ${where}. ${own}${block}`;
    switch (aiAsk.task) {
        case 'word': if (ar) return `أقرأ ${where}. ما معنى كلمة «${aiAsk.word}» في هذه الجملة؟ اذكر جذرها، ومعناها في هذا السياق بالعربية المبسطة، ومرادفًا لها، ومثالًا قصيرًا. الجملة:\n\n"""\n${(aiAsk.scopes.find(s => s.k !== 'word') || {}).t || t}\n"""`;
            return `I'm reading ${where}. Explain the word "${aiAsk.word}"${ar ? ': its root, its meaning here, and how it is used' : ': its meaning here, in simple English, with an example'}. It appears in this sentence:\n\n"""\n${(aiAsk.scopes.find(s => s.k !== 'word') || {}).t || t}\n"""`;
        case 'simple-ar': return `أقرأ ${where}. اشرح هذا النص بلغة عربية سهلة ومبسطة، في جمل قصيرة واضحة يفهمها المبتدئ، مع بيان معاني الكلمات الصعبة.${block}`;
        case 'simple': return `I'm reading ${where}. ${ar ? 'Translate this into English and then explain' : 'Explain'} it in simple, plain English, in a few short sentences that a beginner can follow. Avoid difficult words.${block}`;
        case 'translate': return `Translate this from ${where} into clear English. Then list the difficult words with their meanings.${block}`;
        case 'words': return `I'm reading ${where}. ${ar ? 'Give a word-by-word English meaning of this, then the meaning of the whole.' : 'List the difficult words and phrases in this and explain each one simply.'}${block}`;
        default: return `I'm reading ${where}. Explain this in detail: what it means, the key ideas${ar ? ', an English translation first' : ''}, and any background needed to understand it${quran ? ', with what the main tafsirs say' : ''}.${block}`;
    }
}
function aiAskGo() {
    const p = aiPrompt(), k = aiSite(), name = siteLabel(aiAskText());
    try { navigator.clipboard && navigator.clipboard.writeText(p).catch(() => { }); } catch (e) { }
    let url;
    url = AI_SITES[k === 'skill' ? 'gemini' : k].url(p);
    window.open(url, '_blank', 'noopener');
    closeModal('ai-ask-modal');
    showToast(k === 'skill' ? `Opening Gemini. "${name} …" is copied: paste it into the box and send.` : `Opening ${name}. The question is also copied, so paste it if the box is empty.`, '✨');
}
async function aiAskShare() {
    const p = aiPrompt();
    try { await navigator.share({ text: p }); closeModal('ai-ask-modal'); } catch (e) { }
}
function aiAskCopy() { copyText(aiPrompt()); }
async function aiQuickTranslate() {
    const q = $r('ai-ask-quick'); q.hidden = false; q.innerHTML = `<span class="muted">Translating…</span>`;
    const tr = await quickTranslate(aiAskText());
    q.innerHTML = tr ? `<div class="dc-src">Quick translation (Google)</div><div dir="auto">${escapeHTML(tr)}</div>` : `<span class="muted">Couldn't translate right now.</span>`;
}
Object.assign(window, { setSkillMark, toggleGemSetup, saveGems, toggleBookTap, translateLookSentence, askAboutWord, openAiAsk, setAiScope, setAiTask, setAiSite, aiAskGo, aiAskShare, aiAskCopy, aiQuickTranslate });
// Read-only snapshot of the reader's position (used by the automated tests).
window.__reader = () => ({ page: pager.page, rtl: !!pager.rtl, paged: isPaged(), s: qState ? qState.s : 0, open: isReaderOpen() });

// ---------- Daily surahs: your bookmarked surahs to read every day (or on Fridays) ----------
const DAILY_SUGGEST = [[36, 'Yaseen'], [67, 'Al-Mulk'], [56, "Al-Waqi'a"], [18, 'Al-Kahf', 'fri'], [55, 'Ar-Rahman'], [32, 'As-Sajda']];
const isFriday = () => new Date().getDay() === 5;
function dailyDue(d) { return d.when !== 'fri' || isFriday(); }
function dailyDoneToday(d) { return d.lastRead === toDateKey(Date.now()); }
function surahName(s) { const x = surahList && surahList[s - 1]; return x ? x.englishName : (DAILY_SUGGEST.find(y => y[0] === s) || [0, 'Surah ' + s])[1]; }
let dailyEditing = false;
function renderDailySurahs() {
    const box = document.getElementById('quran-daily'); if (!box) return;
    const list = rd().daily.slice().sort((a, b) => (a.order || 0) - (b.order || 0));
    const due = list.filter(dailyDue), done = due.filter(dailyDoneToday).length;
    const chip = d => {
        const sl = surahList && surahList[d.s - 1], ok = dailyDoneToday(d), off = !dailyDue(d);
        return `<div class="daily-chip ${ok ? 'done' : ''} ${off ? 'off' : ''}">
            <button class="dc-open" onclick="openQuran(${d.s}, 1)"><span class="dc-ar" dir="rtl">${sl ? escapeHTML(sl.name.replace(/^سُورَةُ\s*/, '')) : ''}</span><b>${escapeHTML(surahName(d.s))}</b><small>${off ? 'Fridays' : ok ? 'Read today' : d.when === 'fri' ? 'Friday' : sl ? sl.ayahs + ' ayahs' : 'Daily'}</small></button>
            ${dailyEditing
                ? `<div class="dc-edit"><button onclick="setDailyWhen('${d.id}')" title="Every day or Fridays">${d.when === 'fri' ? 'Fri' : 'Daily'}</button><button onclick="moveDaily('${d.id}', -1)" aria-label="Move up">↑</button><button onclick="toggleDailySurah(${d.s})" aria-label="Remove">✕</button></div>`
                : `<button class="dc-tick ${ok ? 'on' : ''}" onclick="toggleDailyDone('${d.id}')" aria-label="${ok ? 'Mark not read' : 'Mark read today'}">${ok ? '✓' : ''}</button>`}
        </div>`;
    };
    const have = new Set(list.map(d => d.s));
    const sugg = DAILY_SUGGEST.filter(x => !have.has(x[0]));
    box.innerHTML = `<div class="card">
        <div class="card-head"><h3>Daily surahs</h3>${list.length ? `<span class="muted" style="font-size:12.5px;">${done} of ${due.length} read today</span><button class="btn-sm btn-soft" onclick="toggleDailyEdit()">${dailyEditing ? 'Done' : 'Edit'}</button>` : ''}</div>
        ${list.length ? `<div class="daily-grid">${list.map(chip).join('')}</div>` : `<div class="muted" style="font-size:13px; margin-bottom:8px;">Keep the surahs you read every day here. Tap ☆ next to any surah below, or add one of these:</div>`}
        ${(!list.length || dailyEditing) && sugg.length ? `<div class="ai-pills" style="margin:8px 0 0;">${sugg.map(x => `<button class="filter-pill" onclick="toggleDailySurah(${x[0]}${x[2] ? ", 'fri'" : ''})">＋ ${escapeHTML(x[1])}${x[2] ? ' (Fri)' : ''}</button>`).join('')}</div>` : ''}
        ${list.length && !dailyEditing ? `<div class="field-hint">Ticks itself when you read to the end of the surah here. Tap ☆ beside a surah below to add more.</div>` : ''}
    </div>`;
}
function toggleDailySurah(s, when) {
    const R = rd(), i = R.daily.findIndex(d => d.s === s);
    if (i >= 0) { R.daily.splice(i, 1); showToast(`${surahName(s)} removed from daily surahs`, '☆'); }
    else { R.daily.push({ id: 'ds' + Date.now().toString(36) + s, s, when: when || 'daily', order: Math.max(0, ...R.daily.map(d => d.order || 0)) + 1, lastRead: '' }); showToast(`${surahName(s)} added to daily surahs`, '★'); }
    saveData(); renderDailySurahs(); renderSurahList();
}
function toggleDailyDone(id) {
    const d = rd().daily.find(x => x.id === id); if (!d) return;
    d.lastRead = dailyDoneToday(d) ? '' : toDateKey(Date.now());
    surahReadChanged(d.s, !!d.lastRead);
    if (typeof triggerHaptic === 'function') triggerHaptic(10);
    saveData(); renderDailySurahs();
}
function markDailyRead(s) {
    const d = rd().daily.find(x => x.s === s);
    if (!d) { if (surahReadChanged(s, true)) saveData(); return; } // not a daily surah, but a task may want it
    if (dailyDoneToday(d)) return;
    d.lastRead = toDateKey(Date.now()); surahReadChanged(s, true); saveData();
    showToast(`${surahName(s)} read today ✓`, '★');
    renderDailySurahs();
}
function toggleDailyEdit() { dailyEditing = !dailyEditing; renderDailySurahs(); }
function setDailyWhen(id) { const d = rd().daily.find(x => x.id === id); if (!d) return; d.when = d.when === 'fri' ? 'daily' : 'fri'; saveData(); renderDailySurahs(); }
function moveDaily(id, dir) {
    const list = rd().daily.slice().sort((a, b) => (a.order || 0) - (b.order || 0)), i = list.findIndex(d => d.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]]; list.forEach((d, k) => { if (d.order !== k + 1) d.order = k + 1; });
    saveData(); renderDailySurahs();
}
Object.assign(window, { toggleDailySurah, toggleDailyDone, toggleDailyEdit, setDailyWhen, moveDaily });

// Reaching the last ayah of a daily surah ticks it for today.
function checkDailyEnd(els) {
    if (!surahList || !(rd().daily.length || tasks.some(t => deenTaskKind(t) === 'surah'))) return;
    for (const el of els || []) { const sl = surahList[Number(el.dataset.s) - 1]; if (sl && Number(el.dataset.a) === sl.ayahs) markDailyRead(Number(el.dataset.s)); }
}

// ---------- Ayah pins: up to 6 named places (3 to start) to continue from next time ----------
const PIN_COLORS = ['green', 'blue', 'orange', 'pink', 'purple', 'teal'];
const PIN_DEFAULTS = ['Daily reading', 'Khatm', 'Study'];
function quranPins() {
    const R = rd();
    if (!Array.isArray(R.pins)) R.pins = [];
    if (!R.pins.length) {
        R.pins = PIN_DEFAULTS.map((name, i) => ({ id: 'pin' + (i + 1), name, color: PIN_COLORS[i], s: 0, a: 0, at: 0, order: i + 1 }));
        // the single mark from the first version becomes the first pin
        const m = R.quran && R.quran.mark;
        if (m && m.s) { Object.assign(R.pins[0], { s: m.s, a: m.a, at: m.at || Date.now() }); delete R.quran.mark; }
    }
    return R.pins.slice().sort((x, y) => (x.order || 0) - (y.order || 0));
}
function nextAyah(s, a) {
    const n = (surahList && surahList[s - 1] && surahList[s - 1].ayahs) || 0;
    if (n && a < n) return { s, a: a + 1 };
    if (s < 114) return { s: s + 1, a: 1 };
    return { s, a, end: true };
}
function markAge(t) {
    const d = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 86400000);
    return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d < 7 ? d + ' days ago' : new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}
function surahNm(s) { const x = surahList && surahList[s - 1]; return x ? x.englishName : 'Surah ' + s; }
function pinRow(p) {
    if (!p.s) return `<div class="pin-row empty"><span class="pin-dot pc-${p.color}">📍</span><span class="pin-info"><b>${escapeHTML(p.name)}</b><small>Not set yet — tap 📍 in the reader</small></span></div>`;
    const nx = nextAyah(p.s, p.a);
    return `<button class="pin-row" onclick="continueFromPin('${p.id}')"><span class="pin-dot pc-${p.color}">📍</span><span class="pin-info"><b>${escapeHTML(p.name)}</b><small>Stopped at ${escapeHTML(surahNm(p.s))} ${p.s}:${p.a} · ${markAge(p.at)}${nx.end ? ' · end of the Quran' : ''}</small></span><span class="pin-go">${nx.end ? 'Open' : `Continue ${nx.s}:${nx.a}`} ›</span></button>`;
}
let pinTarget = null; // {s, a} when pinning from a selection
function setPin(id, s, a) {
    const p = rd().pins.find(x => x.id === id); if (!p) return;
    const was = { s: p.s, a: p.a };
    Object.assign(p, { s, a, at: Date.now() });
    countPinReading(p, was);
    localStorage.setItem('hisab_last_pin', id);
    saveData();
    try { window.getSelection().removeAllRanges(); } catch (e) { }
    hideSelTools(true);
    closeModal('last-read-modal');
    showPins();
    if (isReaderOpen()) renderReaderFoot();
    if (typeof triggerHaptic === 'function') triggerHaptic(10);
    showToast(`📍 ${p.name}: ${quranLabel(s, a)}`, '📖');
    renderQuranHome();
}
// ---------- Moving a reading pin forward logs the hizb you read (and names any juz you finished) ----------
// Pins whose name says study / memorising / revision / tafsir don't count. Each pin remembers how far it was counted
// (countedG, a global ayah number), so small moves add up and the reader's own "Log reading" isn't counted twice.
const PIN_NOCOUNT_RE = /study|memor|hifz|hifdh|revis|tafs|tafsir|translat/i;
function pinCounts(p) { return !!p && !PIN_NOCOUNT_RE.test(p.name || ''); }
function quartersBetween(g0, g1) { // hizb quarters read from after ayah g0 up to and including g1
    const q = quranMeta.q; let sum = 0;
    for (let i = 0; i < 240; i++) {
        const lo = q[i], hi = (i < 239 ? q[i + 1] : 6237) - 1; // ayahs lo..hi
        const a = Math.max(lo, g0 + 1), b = Math.min(hi, g1);
        if (b >= a) sum += (b - a + 1) / (hi - lo + 1);
    }
    return sum;
}
function juzEndG(j) { return j < 30 ? quranMeta.q[j * 8] - 1 : 6236; }
function juzOfG(g) { const q = quranMeta.q; let lo = 0, hi = 239; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (q[mid] <= g) lo = mid; else hi = mid - 1; } return { juz: Math.floor(lo / 8) + 1, quarter: lo % 8 }; }
function countPinReading(p, was) {
    if (!quranMeta) try { const c = JSON.parse(localStorage.getItem('hisab_quran_meta') || 'null'); if (c && Array.isArray(c.q) && c.q.length === 240) quranMeta = c; } catch (e) { }
    if (!pinCounts(p) || !surahList || !quranMeta || !quranMeta.q || !p.s) return;
    const gNew = globalAyah(p.s, p.a);
    const start = Number(p.countedG) || (was && was.s ? globalAyah(was.s, was.a) : 0);
    if (!start) { p.countedG = gNew; return; } // first time this pin is set: nothing to count from
    if (gNew <= start) { if (gNew < start - 300) p.countedG = gNew; return; } // moved back a lot: start again from here
    if (gNew - start > 1600) { p.countedG = gNew; return; } // a jump (more than ~5 juz): not one reading, don't guess
    const hizb = Math.round(quartersBetween(start, gNew)) / 4; // to the nearest quarter
    if (hizb <= 0) return; // under ⅛ hizb: keep it and add the next move to it
    const juzDone = []; for (let j = 1; j <= 30; j++) { const e = juzEndG(j); if (e > start && e <= gNew) juzDone.push(j); }
    p.countedG = gNew;
    const from = surahFromG(start + 1);
    logHizbAmount(hizb, `Read Quran (📍 ${p.name}): ${quranLabel(from.s, from.a)} → ${quranLabel(p.s, p.a)}`, juzDone.length ? { juzDone } : undefined);
    showToast(`📍 ${p.name}: +${fmtNum(hizb)} hizb logged${juzDone.length ? ` · Juz ${juzDone.join(', ')} complete` : ''}`, '📖', 'gain');
}
function surahFromG(g) { let s = 1; while (s < 114 && g > ((surahList[s - 1] || {}).ayahs || 0)) { g -= (surahList[s - 1] || {}).ayahs || 0; s++; } return { s, a: g }; }
// The juz you most likely just finished, from your latest reading pin (null if the pin is mid-juz).
function juzHintFromPin() {
    if (!quranMeta || !quranMeta.q || !surahList) return null;
    const p = quranPins().filter(x => pinCounts(x) && x.s).sort((a, b) => (b.at || 0) - (a.at || 0))[0]; if (!p) return null;
    const { juz, quarter } = juzOfG(globalAyah(p.s, p.a));
    if (quarter === 7) return juz; if (quarter === 0) return juz > 1 ? juz - 1 : 30; return null;
}
function clearPin(id) { const p = rd().pins.find(x => x.id === id); if (!p) return; Object.assign(p, { s: 0, a: 0, at: Date.now() }); saveData(); showPins(); renderPinPicker(); renderQuranHome(); }
function renamePin(id) {
    const p = rd().pins.find(x => x.id === id); if (!p) return;
    const v = prompt('Name for this pin', p.name); if (v == null) return;
    p.name = v.trim().slice(0, 30) || p.name; saveData(); renderPinPicker(); renderQuranHome();
}
function addPin() {
    const R = rd(); quranPins();
    if (R.pins.length >= PIN_COLORS.length) { showToast(`Up to ${PIN_COLORS.length} pins`, '📍'); return; }
    const used = new Set(R.pins.map(p => p.color)), color = PIN_COLORS.find(c => !used.has(c)) || 'green';
    const v = prompt('Name for the new pin (e.g. Memorising, Family khatm)', 'Pin ' + (R.pins.length + 1)); if (v == null) return;
    const p = { id: 'pin' + Date.now().toString(36), name: v.trim().slice(0, 30) || 'Pin', color, s: 0, a: 0, at: 0, order: Math.max(0, ...R.pins.map(x => x.order || 0)) + 1 };
    R.pins.push(p); localStorage.setItem('hisab_last_pin', p.id); saveData(); renderPinPicker(); renderQuranHome();
}
function deletePin(id) {
    const R = rd(); if (R.pins.length <= 1) return;
    const p = R.pins.find(x => x.id === id); if (!p) return;
    showConfirmSheet(`Delete the pin "${p.name}"?`, { title: 'Delete pin', icon: '📍', okText: 'Delete', danger: true }).then(ok => { if (!ok) return; R.pins = R.pins.filter(x => x.id !== id); saveData(); showPins(); renderPinPicker(); renderQuranHome(); });
}
function showPins() {
    document.querySelectorAll('#page-flow .pinned').forEach(el => { el.classList.remove('pinned'); el.querySelectorAll('.ay-pins').forEach(x => x.remove()); });
    if (!qState) return;
    const by = {};
    quranPins().filter(p => p.s === qState.s).forEach(p => (by[p.a] = by[p.a] || []).push(p));
    for (const [a, ps] of Object.entries(by)) {
        const el = document.getElementById('ay-' + a); if (!el) continue;
        el.classList.add('pinned');
        const host = el.querySelector('.ar') || el;
        host.insertAdjacentHTML('beforeend', `<span class="ay-pins">${ps.map(p => `<span class="pin-dot pc-${p.color}" title="${escapeHTML(p.name)}">📍</span>`).join('')}</span>`);
    }
}
async function continueFromPin(id) {
    const p = rd().pins.find(x => x.id === id); if (!p || !p.s) return;
    await loadSurahList().catch(() => { });
    const nx = nextAyah(p.s, p.a);
    openQuran(nx.s, nx.a);
}
// 📍 in the reader: choose a pin, then the ayah you stopped at (the last one on the page is suggested).
// From a selection: the ayah is known, so just choose the pin.
let pinPick = null;
function openLastReadPicker(s, a) {
    if (!qState) return;
    quranPins();
    const last = localStorage.getItem('hisab_last_pin');
    pinPick = { id: rd().pins.some(p => p.id === last) ? last : quranPins()[0].id, s: s || 0, a: a || 0 };
    renderPinPicker();
    openModal('last-read-modal');
}
function renderPinPicker() {
    if (!pinPick || !$r('last-read-list')) return;
    const pins = quranPins();
    if (!pins.some(p => p.id === pinPick.id)) pinPick.id = pins[0].id;
    $r('pin-tabs').innerHTML = pins.map(p => `<button class="pin-tab ${p.id === pinPick.id ? 'on' : ''}" onclick="pickPinTab('${p.id}')"><span class="pin-dot pc-${p.color}">📍</span>${escapeHTML(p.name)}</button>`).join('') + (pins.length < PIN_COLORS.length ? `<button class="pin-tab add" onclick="addPin()">＋ Pin</button>` : '');
    const cur = pins.find(p => p.id === pinPick.id);
    $r('last-read-current').innerHTML = `${cur.s ? `Now: ${escapeHTML(quranLabel(cur.s, cur.a))} (${markAge(cur.at)})` : 'Not set yet'} · <button class="link-btn" onclick="renamePin('${cur.id}')">Rename</button>${cur.s ? ` · <button class="link-btn" onclick="clearPin('${cur.id}')">Clear</button>` : ''}${pins.length > 1 ? ` · <button class="link-btn" onclick="deletePin('${cur.id}')">Delete pin</button>` : ''}`;
    if (pinPick.s) {
        $r('last-read-list').innerHTML = `<button class="lr-chip suggest" onclick="setPin('${cur.id}', ${pinPick.s}, ${pinPick.a})"><b>${pinPick.s}:${pinPick.a}</b><span>Pin "${escapeHTML(cur.name)}" here</span><small>the ayah you selected</small></button>`;
        return;
    }
    const on = elementsOnPage().filter(el => el.dataset.src === 'quran'), lastEl = on[on.length - 1];
    $r('last-read-list').innerHTML = on.map(el => {
        const s = Number(el.dataset.s), a = Number(el.dataset.a), x = ayahObj(a);
        const words = x ? x.ar.split(/\s+/).slice(0, 4).join(' ') : '';
        const here = pins.filter(p => p.s === s && p.a === a);
        return `<button class="lr-chip ${el === lastEl ? 'suggest' : ''} ${here.some(p => p.id === cur.id) ? 'cur' : ''}" onclick="setPin('${cur.id}', ${s}, ${a})"><b>${s}:${a}</b><span dir="rtl" lang="ar">${escapeHTML(words)}…</span><small>${here.map(p => `<span class="pin-dot pc-${p.color}">📍</span>`).join('')}${el === lastEl ? ' last on this page' : ''}</small></button>`;
    }).join('');
}
function pickPinTab(id) { if (pinPick) { pinPick.id = id; renderPinPicker(); } }
Object.assign(window, { setPin, clearPin, renamePin, addPin, deletePin, continueFromPin, openLastReadPicker, pickPinTab });
// For the automated tests: treat the next selection as a long press.
window.__longPress = () => { longPressAt = Date.now(); };

// ---------- Scanned books: PDFs whose pages are pictures, shown page by page as printed ----------
const scan = { doc: null, docId: '', cache: new Map(), token: 0 };
async function addScanBook(title, bytes, pages) {
    title = (title || 'Scanned book').trim();
    const lang = isArabic(title) ? 'ar' : 'en';
    const id = deenItemId('bk', `scan|${title.toLowerCase()}|${bytes.length}|${pages}`);
    await bookPut({ id, title, lang, kind: 'scan', pdf: bytes, pages, chapters: [] });
    const R = rd();
    let meta = R.books.find(b => b.id === id);
    if (!meta) { meta = { id, title, lang, kind: 'scan', chapters: pages, words: 0, addedAt: Date.now(), pos: { ch: 0, p: 0 }, source: 'pdf' }; R.books.unshift(meta); }
    localBookIds && localBookIds.add(id);
    saveData();
    return meta;
}
async function scanDoc() {
    if (scan.doc && scan.docId === bState.id) return scan.doc;
    await loadScriptOnce('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js');
    const lib = window.pdfjsLib; lib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    if (scan.doc) { try { scan.doc.destroy(); } catch (e) { } }
    scan.cache.clear();
    const src = bState.book.pdf, data = src instanceof Uint8Array ? src.slice() : new Uint8Array(src instanceof ArrayBuffer ? src.slice(0) : await new Blob([src]).arrayBuffer());
    scan.doc = await lib.getDocument({ data }).promise; scan.docId = bState.id;
    return scan.doc;
}
function openScanBook(id, book, meta, ch) {
    const n = book.pages || (meta && meta.chapters) || 1;
    const pos = meta && meta.pos || { ch: 0 };
    bState = { id, book, meta, scan: true, pages: n, zoom: 1, ch: Math.max(0, Math.min(n - 1, ch != null ? ch : pos.ch || 0)) };
    pager.rtl = book.lang === 'ar'; // Arabic books turn right to left, like a printed Arabic book
    $r('reader-title').innerText = book.title;
    $r('reader-sub').innerText = 'Scanned book';
    setFlow(`<div class="scan-page" data-src="book" data-p="0"><div class="scan-scroll" id="scan-scroll"><canvas id="scan-canvas"></canvas><div class="scan-load" id="scan-load">Opening page…</div></div></div>`);
    flowEl().classList.add('scan'); flowEl().style.transform = '';
    pager.pages = n; pager.page = bState.ch;
    scanRender(bState.ch);
    if (meta && meta.drive && meta.drive.ocrId) fetchOcrOnline(meta);
    if (ch == null && pos.ch) setTimeout(() => showToast(`Back where you left off · page ${bState.ch + 1}`, '📖'), 400);
}
async function scanRender(p) {
    if (!scanMode()) return;
    const tok = ++scan.token;
    const canvas = $r('scan-canvas'), box = $r('scan-scroll'), load = $r('scan-load'); if (!canvas || !box) return;
    try {
        const doc = await scanDoc(); if (tok !== scan.token) return;
        const W = $r('reader-body').clientWidth, H = $r('reader-body').clientHeight, z = bState.zoom || 1;
        const key = `${p}|${W}x${H}|${z.toFixed(2)}`;
        let img = scan.cache.get(key);
        if (!img) { if (load) load.hidden = false; img = await scanPaint(doc, p, W, H, z); if (tok !== scan.token) return; }
        canvas.width = img.width; canvas.height = img.height;
        canvas.style.width = img.cssW + 'px'; canvas.style.height = img.cssH + 'px';
        canvas.getContext('2d').drawImage(img.bmp, 0, 0);
        if (load) load.hidden = true;
        box.classList.toggle('zoomed', z > 1.02);
        // get the next and previous pages ready, so turning feels instant
        for (const q of [p + 1, p - 1]) if (q >= 0 && q < bState.pages && !scan.cache.has(`${q}|${W}x${H}|${z.toFixed(2)}`)) scanPaint(doc, q, W, H, z).catch(() => { });
    } catch (e) { console.warn(e); if (load) { load.hidden = false; load.innerText = "Couldn't show this page."; } }
    if (bState.textView) showPageText(p); else onPageShown();
}
async function scanPaint(doc, p, W, H, z) {
    const key = `${p}|${W}x${H}|${z.toFixed(2)}`;
    if (scan.cache.has(key)) return scan.cache.get(key);
    const page = await doc.getPage(p + 1);
    const v1 = page.getViewport({ scale: 1 });
    const fit = Math.min(W / v1.width, H / v1.height) * z;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const vp = page.getViewport({ scale: fit * dpr });
    const c = document.createElement('canvas'); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
    await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    const out = { bmp: c, width: c.width, height: c.height, cssW: Math.round(vp.width / dpr), cssH: Math.round(vp.height / dpr) };
    scan.cache.set(key, out);
    if (scan.cache.size > 8) scan.cache.delete(scan.cache.keys().next().value); // keep memory low on phones
    return out;
}
function scanGo(p) {
    if (!scanMode()) return;
    if (p >= bState.pages) { if (bState.ch >= bState.pages - 1) offerFinishBook(); return; }
    if (p < 0) return;
    bState.ch = p; pager.page = p;
    if (bState.zoom > 1.02) bState.zoom = 1; // a new page starts fitted to the screen
    scanRender(p);
}
let scanScrubT = 0;
function scanScrubTo(p) { const st = $r('reader-status'); if (st) st.innerHTML = `<span></span><span>Page ${p + 1} of ${bState.pages}</span>`; clearTimeout(scanScrubT); scanScrubT = setTimeout(() => scanGo(p), 250); }
function scanZoom(f) {
    if (!scanMode()) return;
    const box = $r('scan-scroll'), old = bState.zoom || 1;
    const z = f === 0 ? 1 : Math.max(1, Math.min(5, old * f));
    if (Math.abs(z - old) < 0.01) return;
    // keep the middle of what you're looking at in the middle
    const cx = box ? (box.scrollLeft + box.clientWidth / 2) / Math.max(1, box.scrollWidth) : 0.5, cy = box ? (box.scrollTop + box.clientHeight / 2) / Math.max(1, box.scrollHeight) : 0.5;
    bState.zoom = z;
    scanRender(bState.ch).then(() => { if (box) { box.scrollLeft = cx * box.scrollWidth - box.clientWidth / 2; box.scrollTop = cy * box.scrollHeight - box.clientHeight / 2; } renderReaderFoot(); renderReaderStatus(); });
}
function scanZoomAt(x, y) {
    const box = $r('scan-scroll'); if (!box) return;
    if ((bState.zoom || 1) > 1.02) { scanZoom(0); return; }
    const r = box.getBoundingClientRect(), fx = (x - r.left + box.scrollLeft) / Math.max(1, box.scrollWidth), fy = (y - r.top + box.scrollTop) / Math.max(1, box.scrollHeight);
    bState.zoom = 2.5;
    scanRender(bState.ch).then(() => { box.scrollLeft = fx * box.scrollWidth - box.clientWidth / 2; box.scrollTop = fy * box.scrollHeight - box.clientHeight / 2; renderReaderStatus(); });
}
// Upload a large file (a scanned book's PDF) to the Hisab books folder in Drive.
async function driveUploadBytes(name, bytes, mime, props) {
    const folder = await driveFolder();
    const start = await driveFetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,size', {
        method: 'POST', headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': mime },
        body: JSON.stringify({ name, parents: [folder], mimeType: mime, appProperties: props || {} })
    });
    const url = start.headers.get('Location');
    if (!url) throw new Error('Drive did not accept the upload.');
    const r = await fetch(url, { method: 'PUT', headers: { 'Content-Type': mime }, body: bytes });
    if (!r.ok) throw await driveError(r);
    return r.json();
}
Object.assign(window, { scanGo, scanZoom, scanScrubTo });

// ---------- OCR: turn a scanned page's picture into text, on this device ----------
// Uses Tesseract (open-source OCR) in the browser; the language data is downloaded once (Arabic ≈ 3 MB).
const OCR_CDN = 'https://cdn.jsdelivr.net/npm/';
let ocrWorker = null, ocrLang = '', ocrProgressCb = null;
async function ocrEngine(lang) {
    if (ocrWorker && ocrLang === lang) return ocrWorker;
    await loadScriptOnce(OCR_CDN + 'tesseract.js@5.1.1/dist/tesseract.min.js');
    if (ocrWorker) { try { await ocrWorker.terminate(); } catch (e) { } ocrWorker = null; }
    ocrWorker = await window.Tesseract.createWorker(lang, 1, {
        workerPath: OCR_CDN + 'tesseract.js@5.1.1/dist/worker.min.js',
        corePath: OCR_CDN + 'tesseract.js-core@5.1.1',
        langPath: OCR_CDN + `@tesseract.js-data/${lang}/4.0.0_best_int`,
        logger: m => { if (ocrProgressCb) ocrProgressCb(m); }
    });
    ocrLang = lang;
    return ocrWorker;
}
function ocrDb() { return new Promise((res, rej) => { const r = indexedDB.open('hisab-ocr', 1); r.onupgradeneeded = () => r.result.createObjectStore('pages'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
async function ocrGet(bookId, p) { try { const db = await ocrDb(); return await new Promise(r => { const g = db.transaction('pages').objectStore('pages').get(bookId + '|' + p); g.onsuccess = () => r(g.result == null ? null : g.result); g.onerror = () => r(null); }); } catch (e) { return null; } }
async function ocrPut(bookId, p, text) { const db = await ocrDb(); return new Promise((res, rej) => { const tx = db.transaction('pages', 'readwrite'); tx.objectStore('pages').put(text, bookId + '|' + p); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); }
async function ocrAll(bookId) {
    try {
        const db = await ocrDb();
        return await new Promise(r => { const out = {}; const rq = db.transaction('pages').objectStore('pages').openCursor(IDBKeyRange.bound(bookId + '|', bookId + '|￿')); rq.onsuccess = () => { const c = rq.result; if (!c) return r(out); out[Number(String(c.key).split('|')[1])] = c.value; c.continue(); }; rq.onerror = () => r(out); });
    } catch (e) { return {}; }
}
// Tesseract gives one line per printed line: join them back into paragraphs.
function ocrToParas(text) {
    return String(text || '').replace(/\r/g, '').split(/\n\s*\n+/).map(par => {
        let out = '';
        for (const line of par.split('\n').map(l => l.trim()).filter(Boolean)) {
            if (out && /[a-z]-$/i.test(out) && /^[a-z]/.test(line)) out = out.slice(0, -1) + line;
            else out = out ? out + ' ' + line : line;
        }
        return out.replace(/\s+/g, ' ').trim();
    }).filter(t => t && /[\p{L}\p{N}]/u.test(t));
}
async function ocrPage(book, bookId, p, onProgress) {
    const cached = await ocrGet(bookId, p); if (cached != null) return cached;
    const doc = await scanDoc();
    const page = await doc.getPage(p + 1);
    const v1 = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: Math.min(4, 1800 / v1.width) }); // about the scan's own resolution
    const c = document.createElement('canvas'); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
    await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    ocrProgressCb = onProgress || null;
    const w = await ocrEngine(book.lang === 'ar' ? 'ara' : 'eng');
    const { data } = await w.recognize(c);
    ocrProgressCb = null;
    const text = ocrToParas(data.text).join('\n\n');
    await ocrPut(bookId, p, text);
    return text;
}
function toggleScanText() {
    if (!scanMode()) return;
    bState.textView = !bState.textView;
    if (bState.textView) { if (bState.zoom > 1.02) bState.zoom = 1; showPageText(bState.ch); }
    else { const t = $r('scan-text'); if (t) t.remove(); hideSelTools(true); onPageShown(); }
    renderReaderFoot();
}
async function showPageText(p) {
    if (!scanMode() || !bState.textView) return;
    const flow = flowEl(), rtl = bState.book.lang === 'ar';
    let box = $r('scan-text');
    if (!box) { flow.querySelector('.scan-page').insertAdjacentHTML('beforeend', `<div class="scan-text book-text ${rtl ? 'ar' : ''}" id="scan-text" ${rtl ? 'dir="rtl" lang="ar"' : ''}></div>`); box = $r('scan-text'); }
    box.innerHTML = `<div class="ocr-wait"><b>Reading page ${p + 1}…</b><span id="ocr-pct">Getting ready (the first time downloads the ${rtl ? 'Arabic' : 'English'} reading data)</span></div>`;
    try {
        const text = await ocrPage(bState.book, bState.id, p, m => {
            const el = $r('ocr-pct'); if (!el) return;
            el.innerText = m.status === 'recognizing text' ? `Recognising the words… ${Math.round(m.progress * 100)}%` : /load|initializ/i.test(m.status || '') ? 'Getting ready…' : '';
        });
        if (!scanMode() || bState.ch !== p || !bState.textView) return;
        const paras = text ? text.split('\n\n') : [];
        box.innerHTML = paras.length
            ? paras.map((t, i) => `<p class="bk-p" id="bp-${i}" data-src="book" data-p="${i}">${escapeHTML(t)}</p>`).join('') + `<div class="ocr-note">Text recognised from the picture — it may have mistakes. <button class="link-btn" onclick="redoPageText()">Read again</button>${ocrRun.on ? '' : ' · <button class="link-btn" onclick="convertBookOcr()">Convert the whole book</button>'}</div>`
            : `<div class="ocr-wait"><b>No text found on this page.</b></div>`;
        box.scrollTop = 0;
        applyHighlights();
    } catch (e) {
        console.warn(e);
        box.innerHTML = `<div class="ocr-wait"><b>Couldn't read this page.</b><span>${navigator.onLine ? 'Try again in a moment.' : 'The first time needs internet to download the reading data.'}</span></div>`;
    }
    onPageShown();
}
async function redoPageText() {
    try { const db = await ocrDb(); db.transaction('pages', 'readwrite').objectStore('pages').delete(bState.id + '|' + bState.ch); } catch (e) { }
    setTimeout(() => showPageText(bState.ch), 100);
}
// Whole book, in the background while the book is open (stop any time; it carries on from where it got to).
const ocrRun = { on: false, bookId: '', done: 0 };
async function convertBookOcr() {
    if (!scanMode() || ocrRun.on) return;
    const id = bState.id, book = bState.book, n = bState.pages;
    ocrRun.on = true; ocrRun.bookId = id;
    const have = await ocrAll(id); ocrRun.done = Object.keys(have).length;
    renderReaderFoot();
    let sinceUpload = 0;
    for (let p = 0; p < n && ocrRun.on; p++) {
        if (have[p] != null) continue;
        if (!scanMode() || bState.id !== id) break;
        try { await ocrPage(book, id, p); ocrRun.done++; sinceUpload++; } catch (e) { console.warn('OCR page', p, e); }
        if (ocrRun.done % 5 === 0) renderReaderFoot();
        if (sinceUpload >= 40) { sinceUpload = 0; shareOcrOnline(id).catch(() => { }); }
    }
    const finished = ocrRun.done >= n;
    ocrRun.on = false; renderReaderFoot();
    if (sinceUpload || finished) shareOcrOnline(id).catch(() => { });
    showToast(finished ? 'The whole book is now text: search it with 🔍.' : `Converted ${ocrRun.done} of ${n} pages. Open the book again to carry on.`, '📝');
}
function stopBookOcr() { ocrRun.on = false; }
// The book's text goes to Drive next to its PDF, so your other device doesn't have to convert it again.
async function shareOcrOnline(bookId) {
    const meta = rd().books.find(b => b.id === bookId); if (!meta || !meta.drive || !meta.drive.id) return;
    const pages = await ocrAll(bookId); if (!Object.keys(pages).length) return;
    const body = JSON.stringify({ v: 1, bookId, pages });
    if (meta.drive.ocrId) {
        try { await driveFetch(`https://www.googleapis.com/upload/drive/v3/files/${meta.drive.ocrId}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body }); meta.drive.ocrAt = Date.now(); saveData(); return; }
        catch (e) { if (e.status !== 404) throw e; }
    }
    const up = await driveUpload(`${meta.title.replace(/[\\/:*?"<>|]/g, ' ').slice(0, 80)}.text.json`, body, { hisabBookId: bookId, hisabKind: 'ocr' });
    meta.drive.ocrId = up.id; meta.drive.ocrAt = Date.now(); saveData();
}
async function fetchOcrOnline(meta) {
    if (!meta || !meta.drive || !meta.drive.ocrId) return;
    const have = await ocrAll(meta.id);
    try {
        const data = await (await driveFetch(`https://www.googleapis.com/drive/v3/files/${meta.drive.ocrId}?alt=media`)).json();
        for (const [p, t] of Object.entries((data && data.pages) || {})) if (have[p] == null) await ocrPut(meta.id, Number(p), t);
    } catch (e) { console.warn('Could not get the book text from Drive', e); }
}
// Search the pages that have been turned into text.
async function openScanFind() {
    const el = $r('reader-find'); el.hidden = false; $r('reader-settings').hidden = true; setChrome(true);
    const have = await ocrAll(bState.id), n = Object.keys(have).length;
    el.innerHTML = `<div class="inline-form"><input type="search" id="book-find-q" placeholder="Search in this book" onkeydown="if(event.key==='Enter') runScanFind()"><button onclick="runScanFind()"><svg class="icon icon-sm"><use href="#i-search"/></svg></button></div>
        <div class="field-hint" style="margin:6px 2px;">${n >= bState.pages ? 'Searching all pages.' : `${n} of ${bState.pages} pages are text so far; only those can be searched.`} ${ocrRun.on ? '' : n < bState.pages ? `<button class="link-btn" onclick="convertBookOcr()">Convert the whole book to text</button> (keeps going while the book is open)` : ''}</div>
        <div id="book-find-res"></div>`;
    focusSoon('book-find-q');
}
async function runScanFind() {
    const q = ($r('book-find-q').value || '').trim(); const box = $r('book-find-res'); if (!q || !box) return;
    const norm = t => String(t).replace(TASHKEEL, '').replace(/[أإآٱ]/g, 'ا').toLowerCase();
    const nq = norm(q), have = await ocrAll(bState.id), hits = [];
    for (const [p, t] of Object.entries(have)) {
        const nt = norm(t); let i = nt.indexOf(nq);
        if (i >= 0) hits.push({ p: Number(p), s: t.slice(Math.max(0, i - 40), i + q.length + 60).replace(/\s+/g, ' ') });
        if (hits.length >= 60) break;
    }
    hits.sort((a, b) => a.p - b.p);
    box.innerHTML = hits.length ? hits.map(h => `<button class="search-hit" onclick="document.getElementById('reader-find').hidden = true; bState.textView = true; scanGo(${h.p});"><span class="sh-ref">Page ${h.p + 1}</span><span class="sh-t" dir="auto">…${escapeHTML(h.s)}…</span></button>`).join('') : `<div class="muted" style="font-size:13px; padding:8px 2px;">No matches in the pages that are text so far.</div>`;
}
Object.assign(window, { toggleScanText, redoPageText, convertBookOcr, stopBookOcr, openScanFind, runScanFind });

// While reading, a pinch changes the text size (or zooms a scanned page) — never the whole app.
// Turning the browser's own zoom off also puts the screen back to normal if it was zoomed in.
const VIEWPORT_NORMAL = 'width=device-width, initial-scale=1.0, viewport-fit=cover';
function lockPageZoom(on) {
    const m = document.querySelector('meta[name="viewport"]'); if (!m) return;
    m.setAttribute('content', on ? VIEWPORT_NORMAL + ', maximum-scale=1.0, user-scalable=no' : VIEWPORT_NORMAL);
    if (on) { try { window.scrollTo(0, 0); } catch (e) { } }
}

// ---------- Ayah action bar: long-press an ayah to select all of it ----------
const ayahBar = { el: null, s: 0, a: 0 };
function openAyahBar(el) {
    if (!el || !qState) return;
    try { window.getSelection().removeAllRanges(); } catch (e) { }
    hideSelTools(true); $r('dict-card').hidden = true;
    closeAyahBar();
    const s = Number(el.dataset.s), a = Number(el.dataset.a);
    ayahBar.el = el; ayahBar.s = s; ayahBar.a = a;
    el.classList.add('ay-picked');
    const bm = rd().bookmarks.some(b => b.type === 'quran' && b.s === s && b.a === a);
    const bar = $r('ayah-bar');
    bar.innerHTML = `<div class="ab-ref">${escapeHTML(quranLabel(s, a))}</div><div class="ab-row">
        <button onclick="ayahAction('play')" aria-label="Play from here"><span>▶</span><small>Play</small></button>
        <button onclick="ayahAction('bookmark')" class="${bm ? 'on' : ''}" aria-label="Bookmark"><span>🔖</span><small>${bm ? 'Saved' : 'Bookmark'}</small></button>
        <button onclick="ayahAction('pin')" aria-label="Pin"><span>📍</span><small>Pin</small></button>
        <button onclick="ayahAction('meaning')" aria-label="Meaning"><span>📖</span><small>Meaning</small></button>
        <button onclick="ayahAction('share')" aria-label="Share"><span>↗</span><small>Share</small></button>
        <button onclick="ayahAction('web')" aria-label="Search the web"><span>🌐</span><small>Web</small></button>
        <button onclick="ayahAction('copy')" aria-label="Copy"><span>⧉</span><small>Copy</small></button>
        <button onclick="ayahAction('highlight')" aria-label="Highlight"><span>🖍</span><small>Highlight</small></button>
        <button onclick="ayahAction('note')" aria-label="Note"><span>📝</span><small>Note</small></button>
        <button onclick="ayahAction('ai')" aria-label="Ask Gemini"><span>✨</span><small>${escapeHTML(siteLabel(ayahText(a)))}</small></button>
    </div>`;
    bar.hidden = false;
    // above the ayah if there's room, otherwise below it
    const rects = [...el.getClientRects()].filter(r => r.width > 2), stage = $r('reader-stage').getBoundingClientRect();
    const top = Math.min(...rects.map(r => r.top)), bottom = Math.max(...rects.map(r => r.bottom));
    const bh = bar.offsetHeight, y = top - bh - 10 > stage.top + 4 ? top - bh - 10 : Math.min(bottom + 10, stage.bottom - bh - 4);
    bar.style.top = Math.max(stage.top + 4, y) + 'px';
    bar.classList.toggle('below', !(top - bh - 10 > stage.top + 4));
    if (typeof triggerHaptic === 'function') triggerHaptic(12);
}
function closeAyahBar() {
    document.querySelectorAll('#page-flow .ay-picked').forEach(x => x.classList.remove('ay-picked'));
    ayahBar.el = null;
    const bar = $r('ayah-bar'); if (bar) bar.hidden = true;
}
function ayahText(a) { const x = ayahObj(a); return x ? x.ar : ''; }
async function ayahTranslation(s, a) {
    const x = qState && qState.s === s ? ayahObj(a) : null;
    if (x && x.tr) return x.tr;
    const ed = rd().quran.lastTr || rd().quran.tr || 'en.sahih';
    try { const d = await getJSON(`${QURAN_API}/ayah/${s}:${a}/${ed}`); return (d && d.text) || ''; } catch (e) { return ''; }
}
async function ayahAction(kind) {
    const { s, a, el } = ayahBar; if (!s) return;
    const ar = ayahText(a), label = quranLabel(s, a);
    if (kind !== 'meaning') closeAyahBar();
    if (kind === 'play') playFrom(a);
    else if (kind === 'bookmark') toggleQuranBookmark(s, a);
    else if (kind === 'pin') openLastReadPicker(s, a);
    else if (kind === 'copy') copyText(`${ar}\n\n— ${label}`);
    else if (kind === 'web') window.open(`https://www.google.com/search?q=${encodeURIComponent(`Quran ${s}:${a} tafsir meaning`)}`, '_blank', 'noopener');
    else if (kind === 'highlight') { if (el) { const host = $r('ay-' + a); const q = host && (host.querySelector('.ar') || host).textContent.replace(/\s+/g, ' ').trim(); if (host && q) { addHighlight(host, q.slice(0, 600), rv().hlColor || 'yellow'); applyHighlights(); showToast('Ayah highlighted', '🖍'); } } }
    else if (kind === 'note') openReadNote({ quote: ar, src: { type: 'quran', s, a }, label, color: 'yellow' });
    else if (kind === 'ai') openAiAsk({ text: ar, src: { type: 'quran', s, a }, label });
    else if (kind === 'share') {
        const tr = await ayahTranslation(s, a);
        const text = `${ar}\n\n${tr ? tr + '\n\n' : ''}— ${label}`;
        if (navigator.share) { try { await navigator.share({ text }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
        copyText(text); showToast('Ayah copied: paste it to share', '↗');
    }
    else if (kind === 'meaning') {
        const bar = $r('ayah-bar'); const rect = bar.getBoundingClientRect();
        closeAyahBar();
        const card = $r('dict-card');
        card.classList.add('wide'); card.hidden = false; card.dataset.kind = 'word';
        card.innerHTML = `<div class="dc-quote" dir="rtl" lang="ar" style="font-family:'Amiri Quran','Amiri',serif;font-style:normal;font-size:19px;line-height:1.9;">${escapeHTML(ar)}</div><div class="dc-sent"><span class="muted">Getting the meaning…</span></div>
            <div class="dc-links"><a href="https://quran.com/${s}:${a}/tafsirs" target="_blank" rel="noopener">Tafsir ↗</a><a href="https://quran.com/${s}/${a}" target="_blank" rel="noopener">Word by word ↗</a><a href="#" onclick="openAiAsk({ text: ${escapeHTML(JSON.stringify(ar))}, src: { type: 'quran', s: ${s}, a: ${a} }, label: ${escapeHTML(JSON.stringify(label))} }); document.getElementById('dict-card').hidden = true; return false;">✨ Ask ${escapeHTML(siteLabel(ar))}</a></div>`;
        placeCard(card, rect);
        const tr = await ayahTranslation(s, a);
        const box = card.querySelector('.dc-sent'); if (!box) return;
        box.innerHTML = tr ? `<div class="dc-src">${escapeHTML(label)}</div><div dir="auto">${escapeHTML(tr)}</div>` : `<span class="muted">Couldn't get the translation (no internet?). Try Tafsir.</span>`;
        placeCard(card, rect);
    }
}
Object.assign(window, { ayahAction, closeAyahBar });

// ---------- Last ayah recited ----------
function showPlayedMark() {
    document.querySelectorAll('#page-flow .last-played').forEach(x => x.classList.remove('last-played'));
    const p = rd().quran.played;
    if (!p || !qState || p.s !== qState.s) return;
    const el = $r('ay-' + p.a); if (el && !el.classList.contains('playing')) el.classList.add('last-played');
}
async function continueListening() {
    const p = rd().quran.played; if (!p) return;
    await openQuran(p.s, p.a);
    playFrom(p.a);
}
window.continueListening = continueListening;

// ---------- Juz / Hizb / quarter notices ----------
// Shown every time you come to a quarter start (reading or reciting); only a repeat
// within a few seconds (same spot reported by both the page and the recitation) is skipped.
let milestoneLast = { i: -1, at: 0 };
let milestoneT = 0;
function quarterInfo(i) { // i = 0..239
    const hizb = Math.floor(i / 4) + 1, part = i % 4, juz = Math.floor(i / 8) + 1;
    const arNum = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
    if (i % 8 === 0) return { en: `Juz ${juz} begins · Hizb ${hizb}`, ar: `الجزء ${arNum(juz)}`, big: true };
    if (part === 0) return { en: `Hizb ${hizb} begins · Juz ${juz}`, ar: `الحزب ${arNum(hizb)}` };
    return { en: `${['', '¼', '½', '¾'][part]} of Hizb ${hizb}`, ar: `${['', 'ربع', 'نصف', 'ثلاثة أرباع'][part]} الحزب ${arNum(hizb)}` };
}
async function milestoneAt(s, a, recitation) {
    const meta = quranMeta || await loadQuranMeta(); if (!meta || !qState || qState.s !== s) return;
    const x = ayahObj(a); if (!x) return;
    const i = meta.q.indexOf(x.g); if (i < 0) return;
    if (milestoneLast.i === i && Date.now() - milestoneLast.at < 8000) return;
    milestoneLast = { i, at: Date.now() };
    showMilestone(quarterInfo(i));
}
// While reading: whenever you arrive at a page that holds the start of a quarter,
// in either direction and every time you come back to it. Re-laying out the same page
// (font size, theme) doesn't count as arriving.
let lastMilestonePage = '';
function checkMilestonesOnPage() {
    if (!qState || recite.playing) return;
    const els = elementsOnPage().filter(el => el.dataset.src === 'quran');
    const key = els.length ? `${els[0].dataset.s}:${els[0].dataset.a}` : '';
    if (key === lastMilestonePage) return;
    lastMilestonePage = key;
    for (const el of els) milestoneAt(Number(el.dataset.s), Number(el.dataset.a), false);
}
function showMilestone(m) {
    const el = $r('reader-milestone'); if (!el || !isReaderOpen()) return;
    el.innerHTML = `<b>${escapeHTML(m.en)}</b><span dir="rtl" lang="ar">${escapeHTML(m.ar)}</span>`;
    el.classList.toggle('big', !!m.big);
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    clearTimeout(milestoneT); milestoneT = setTimeout(() => el.classList.remove('show'), 3500);
}
window.openAyahBar = openAyahBar; // for tests too

// ---------- Swalath and Hizb logged anywhere also tick your daily Swalath / Hizb task ----------
// Sources: the Swalath box (general or "for" an intention), a Swalath dhikr intention, email replies,
// the Hizb box, the Quran reader, and the task's own tick (which logs to Deen first).
// Each source entry ticks a task once (fixed id), so two devices or a reload can't count it twice.
// A task is a Hizb task when its title says hizb, juz or khatm; "Juz" tasks count in juz (2 hizb each).
const HIZB_TASK_RE = /hizb|ḥizb|juz|juzu|khatm|حزب|جزء/i;
// Which Deen item a task is linked to, from its title:
//  swalath · qada (Qada counter) · hizb (Quran count) · prayer (prayer tracker) · surah (daily surahs / reader) · dhikr (a commitment).
const QADA_TASK_RE = /qada|qadha|qaza|qaḍā|قضاء/i;
const PRAYER_ALIASES = { fajr: 'Fajr', subh: 'Fajr', subah: 'Fajr', dhuhr: 'Dhuhr', zuhr: 'Dhuhr', duhr: 'Dhuhr', luhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', magrib: 'Maghrib', isha: 'Isha', esha: 'Isha', ishaa: 'Isha' };
function taskPrayer(t) {
    const m = String(t.title || '').toLowerCase().match(/\b(fajr|subh|subah|dhuhr|zuhr|duhr|luhr|asr|maghrib|magrib|isha|esha|ishaa)\b/);
    return m ? PRAYER_ALIASES[m[1]] : null;
}
// Surah names as people write them in a task title ("Mulk", "Surah Waqia", "Read Kahf").
const SURAH_ALIASES = { fatiha: 1, fatihah: 1, baqara: 2, baqarah: 2, kahf: 18, yasin: 36, yaseen: 36, yasen: 36, dukhan: 44, rahman: 55, waqia: 56, waqiah: 56, waqiya: 56, waqiyah: 56, waqiaa: 56, waqi: 56, hadid: 57, mulk: 67, tabarak: 67, sajda: 32, sajdah: 32, muzzammil: 73, muzammil: 73, naba: 78, ikhlas: 112 };
function surahKey(x) {
    return String(x || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
        .replace(/\b(surah|surat|sura|soorah|read|recite|daily|friday|fri|every|day|the)\b/g, ' ')
        .replace(/\b(al|an|ar|as|at|ad|ash|az|adh)[-\s']+/g, '').replace(/[^a-z]/g, '').replace(/(.)\1+/g, '$1');
}
function taskSurah(t) {
    const k = surahKey(t.title); if (!k || k.length < 3) return 0;
    const alias = Object.keys(SURAH_ALIASES).find(n => surahKey(n) === k); if (alias) return SURAH_ALIASES[alias];
    if (surahList) { const i = surahList.findIndex(x => surahKey(x.englishName) === k); if (i >= 0) return i + 1; }
    return 0;
}
function dhikrKey(x) { return String(x || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z\u0600-\u06ff]/g, ''); }
// Commitments a task's title names (e.g. task "Istighfar 100" ↔ commitment "Istighfar").
function taskDhikrMatches(t, openOnly) {
    const k = dhikrKey(t.title); if (!k) return [];
    return (deenData.dhikr || []).map((d, i) => ({ d, i })).filter(({ d }) => {
        if (!d || SWALATH_RE.test(d.name || '') || (openOnly && d.completed)) return false;
        const n = dhikrKey(d.name); return n.length >= 3 && (k.includes(n) || n.includes(k) && k.length >= 4);
    });
}
function deenTaskKind(t) {
    if (!t || t.type === 'once') return null;
    if (SWALATH_RE.test(t.title || '')) return 'swalath';
    if (QADA_TASK_RE.test(t.title || '')) return 'qada';
    if (HIZB_TASK_RE.test(t.title || '')) return 'hizb';
    if (taskPrayer(t)) return 'prayer';
    if (taskSurah(t)) return 'surah';
    if (taskDhikrMatches(t, false).length) return 'dhikr';
    return null;
}
function hizbTaskUnit(t) { return /hizb|ḥizb|حزب/i.test(t.title || '') ? 'hizb' : 'juz'; }
function swalathTasks() { return tasks.filter(t => deenTaskKind(t) === 'swalath'); }
function hizbTasks() { return tasks.filter(t => deenTaskKind(t) === 'hizb'); }
function isSwalathSource(h) {
    if (!h || h.category !== 'deen') return false;
    if (h.actionType === 'deen_swalath') return true;
    return isDhikrLog(h) && SWALATH_RE.test(h.title || '');
}
function isHizbSource(h) { return !!h && h.category === 'deen' && h.actionType === 'deen_hizb'; }
function isQadaSource(h) { return !!h && h.category === 'deen' && h.actionType === 'deen_qada_done'; }
// Does this Deen log feed this task?
function feedsTask(kind, t, h) {
    if (kind === 'swalath') return isSwalathSource(h);
    if (kind === 'hizb') return isHizbSource(h);
    if (kind === 'qada') return isQadaSource(h);
    if (kind === 'dhikr') return isDhikrLog(h) && !SWALATH_RE.test(h.title || '') && taskDhikrMatches(t, false).some(x => x.d.id === h.dhikrId || dhikrKey(x.d.name) === dhikrKey(String(h.title).replace(/^Dhikr:\s*/i, '')));
    return false;
}
function feedSwalathTasks() { return ensureDeenGoalTasks() + ['swalath', 'hizb', 'qada', 'dhikr'].reduce((n, k) => n + feedDeenTasks(k), 0); }
// Your daily Hizb and Swalath (the Deen tab's daily goals) also live in Tasks as daily tasks, unless you already
// have one or deleted it. Fixed ids, so two devices never make two of them.
const DEEN_GOAL_TASKS = [['deen-hizb', 'hizb', 'Hizb', 'hizb', 1], ['deen-swalath', 'swalath', 'Swalath', 'swalath', 100]];
function ensureDeenGoalTasks() {
    let n = 0; const g = (extraData && extraData.goals) || {};
    const all = tasks.concat(archivedTasks || []);
    for (const [id, kind, title, goalKey, def] of DEEN_GOAL_TASKS) {
        if (isDeleted(id) || all.some(t => t && (t.id === id || deenTaskKind(t) === kind))) continue;
        const base = Number(g[goalKey]) || def, now = Date.now(), total = getPeriodsLeft('daily', now) * base;
        tasks.push({ id, createdAt: now, title, type: 'daily', subtasks: [], tags: [], baseTarget: base, totalYearlyTarget: total, currentTarget: total, donationPenalty: 0, isMaxOnceDaily: false, missedCount: 0, sortOrder: tasks.length, penaltyCheckDate: new Date().toDateString(), lastEvaluatedDateKey: toDateKey(new Date(now - 86400000)), isCompleted: false, legacyMigrated: true, fromDeenGoal: kind });
        n++;
    }
    return n;
}
// Changing a daily goal in Deen changes the daily amount of its task.
function syncGoalTasks() {
    const g = (extraData && extraData.goals) || {};
    for (const [id, , , goalKey] of DEEN_GOAL_TASKS) {
        const t = tasks.find(x => x.id === id); const base = Number(g[goalKey]) || 0;
        if (!t || !base || t.baseTarget === base) continue;
        const left = getPeriodsLeft('daily', Date.now());
        t.currentTarget = Math.max(0, (t.currentTarget || 0) + (base - t.baseTarget) * left);
        t.totalYearlyTarget = Math.max(0, (t.totalYearlyTarget || 0) + (base - t.baseTarget) * left);
        t.baseTarget = base;
    }
}
function feedDeenTasks(kind) {
    const list = tasks.filter(t => deenTaskKind(t) === kind); if (!list.length) return 0;
    const todayKey = toDateKey(Date.now());
    const today = activityHistory.filter(h => h && h.category === 'deen' && !isDeleted(h.id) && (h.fulfilledDateKey || toDateKey(h.timestamp)) === todayKey).sort((a, b) => a.timestamp - b.timestamp);
    const tag = { swalath: 'sw', hizb: 'hz', qada: 'qd', dhikr: 'dh' }[kind];
    let made = 0;
    for (const t of list) {
        if (typeof isTaskActiveOn === 'function' && t.type === 'daily' && !isTaskActiveOn(t, new Date())) continue;
        for (const src of today) {
            if (!feedsTask(kind, t, src)) continue;
            const id = `${tag}-${src.id}-${t.id}`;
            if (isDeleted(id) || activityHistory.some(h => h.id === id)) continue;
            const st = getTaskStatus(t), target = t.baseTarget || 1, done = st.doneAmt != null ? st.doneAmt : (st.isDone ? target : 0);
            if (st.isDone) break;
            const amt = Number(src.amount) || 0; if (amt <= 0) continue;
            const left = Math.max(0, target - done);
            // A 1-a-day task is ticked by any amount; a counted task (e.g. 1000 swalath, 2 qada) takes the count.
            // Hizb: counted in the task's own unit (hizb, or juz = 2 hizb), so ½ a juz is half done.
            const units = kind === 'hizb' ? (hizbTaskUnit(t) === 'juz' ? amt / 2 : amt) : amt;
            const credit = kind !== 'hizb' && target <= 1 ? (left > 0 ? 1 : 0) : Math.round(Math.min(units, left) * 1000) / 1000;
            if (credit <= 0) break;
            const note = { swalath: 'From swalath logged in Deen', hizb: 'From Quran logged in Deen', qada: 'From the Qada counter', dhikr: 'From your dhikr commitment' }[kind];
            const log = { id, taskId: t.id, category: 'tasks', taskType: t.type, timestamp: src.timestamp, fulfilledDateKey: todayKey, title: 'Completed: ' + t.title, actionType: 'complete', amount: credit, note, auto: kind, linkedLogId: src.id };
            activityHistory.push(log); syncToGoogleSheets(log);
            t.currentTarget = Math.max(0, (t.currentTarget || 0) - credit);
            t.lastCompletedDay = new Date().toDateString();
            made++;
        }
    }
    if (made && !feedQuiet) showToast({ swalath: 'Daily Swalath task updated', hizb: 'Daily Quran task updated', qada: 'Qada task updated', dhikr: 'Dhikr task updated' }[kind], kind === 'hizb' ? '📖' : '📿');
    return made;
}
let feedQuiet = false;

// ---------- Links without a Deen log: prayer tracker and daily surahs ----------
// A tick made from (or making) one of these carries linkKey, e.g. "prayer:2026-12-20:Fajr" or "surah:2026-12-20:67".
// Clearing the Deen side takes the tick back; undoing the tick clears the Deen side.
function linkedTasks(kind, match) { return tasks.filter(t => deenTaskKind(t) === kind && match(t)); }
function linkTick(t, linkKey, note) {
    if (activityHistory.some(h => h.taskId === t.id && h.linkKey === linkKey && h.actionType === 'complete')) return false;
    if (typeof isTaskActiveOn === 'function' && t.type === 'daily' && !isTaskActiveOn(t, new Date())) return false;
    const st = getTaskStatus(t); if (st.isDone) return false;
    const target = t.baseTarget || 1, done = st.doneAmt || 0, credit = target <= 1 ? 1 : Math.min(1, Math.max(0, target - done));
    if (credit <= 0) return false;
    const todayKey = toDateKey(Date.now());
    const log = { id: `lk-${Date.now()}-${t.id}`, taskId: t.id, category: 'tasks', taskType: t.type, timestamp: Date.now(), fulfilledDateKey: todayKey, title: 'Completed: ' + t.title, actionType: 'complete', amount: credit, note, auto: 'link', linkKey };
    activityHistory.push(log); syncToGoogleSheets(log);
    t.currentTarget = Math.max(0, (t.currentTarget || 0) - credit);
    t.lastCompletedDay = new Date().toDateString();
    return true;
}
function unlinkTicks(linkKey, exceptId) {
    const gone = activityHistory.filter(h => h.linkKey === linkKey && h.actionType === 'complete' && h.id !== exceptId);
    for (const h of gone) {
        const t = tasks.find(x => x.id === h.taskId);
        if (t) { t.currentTarget = (t.currentTarget || 0) + (Number(h.amount) || 1); t.isCompleted = false; }
        syncToGoogleSheets({ actionType: 'undo', id: h.id }); markDeleted(h.id);
    }
    if (gone.length) activityHistory = activityHistory.filter(h => !gone.includes(h));
    return gone.length;
}
// The tick is being undone: clear what it stands for on the Deen side (and other tasks ticked by the same thing).
function onLinkedTickUndone(entry) {
    const key = entry && entry.linkKey; if (!key) return;
    const [kind, day, what] = key.split(':');
    if (kind === 'prayer') { const rec = (extraData.prayerLog || {})[day]; if (rec && (rec[what] === 'on' || rec[what] === 'late')) { rec[what] = ''; touchExtra && touchExtra(); } }
    else if (kind === 'surah') { const d = (rd().daily || []).find(x => x.s === Number(what)); if (d && d.lastRead === day) d.lastRead = ''; }
    unlinkTicks(key, entry.id);
}
function prayerStateChanged(day, prayer, state) {
    if (day !== toDateKey(Date.now())) return;
    const key = `prayer:${day}:${prayer}`;
    if (state === 'on' || state === 'late') { if (linkedTasks('prayer', t => taskPrayer(t) === prayer).map(t => linkTick(t, key, 'From the prayer tracker')).some(Boolean)) showToast(`${prayer} task ticked`, '🕌'); }
    else unlinkTicks(key);
}
function surahReadChanged(s, read) {
    const key = `surah:${toDateKey(Date.now())}:${s}`;
    if (read) { if (linkedTasks('surah', t => taskSurah(t) === s).map(t => linkTick(t, key, 'Read in the Quran reader')).some(Boolean)) { showToast(`${surahName(s)} task ticked`, '📖'); return true; } return false; }
    return unlinkTicks(key) > 0;
}
// Ticking a prayer / surah task in Tasks marks it on the Deen side too.
function markLinkFromTask(t) {
    const day = toDateKey(Date.now());
    const kind = deenTaskKind(t);
    if (kind === 'prayer') {
        const p = taskPrayer(t);
        extraData.prayerLog = extraData.prayerLog || {};
        const rec = extraData.prayerLog[day] || (extraData.prayerLog[day] = {});
        if (rec[p] !== 'on' && rec[p] !== 'late') { rec[p] = 'on'; touchExtra && touchExtra(); }
        return `prayer:${day}:${p}`;
    }
    if (kind === 'surah') {
        const s = taskSurah(t);
        const d = (rd().daily || []).find(x => x.s === s); if (d) d.lastRead = day;
        return `surah:${day}:${s}`;
    }
    return null;
}

// ---------- Ticking a Swalath / Hizb task logs it in Deen ----------
function openDeenTaskSheet(taskId, suggested) {
    const t = tasks.find(x => x.id === taskId); if (!t) return;
    const kind = deenTaskKind(t); if (!kind) return;
    let m = document.getElementById('deen-task-sheet');
    if (!m) {
        m = document.createElement('div');
        m.id = 'deen-task-sheet'; m.className = 'modal-overlay';
        m.onclick = e => { if (e.target === m) closeModal('deen-task-sheet'); };
        m.innerHTML = '<div class="modal-content" style="max-width:440px;"><div class="modal-head"><h2 id="dts-title"></h2><button class="btn-icon" onclick="closeModal(\'deen-task-sheet\')" aria-label="Close"><svg class="icon"><use href="#i-x"/></svg></button></div><div id="dts-body"></div></div>';
        document.body.appendChild(m);
    }
    const goals = (extraData || {}).goals || {};
    const todayKey = toDateKey(Date.now());
    const today = dailyDeenMap()[todayKey] || {};
    const target = t.baseTarget || 1;
    let html;
    if (kind === 'swalath') {
        // A 1-a-day task: suggest the daily goal (or 100). A counted task: suggest what's left.
        const def = target > 1 ? Math.max(1, Math.round(suggested || target)) : (Number(goals.swalath) || 100);
        const commits = (deenData.dhikr || []).map((d, i) => ({ d, i })).filter(x => x.d && !x.d.completed && SWALATH_RE.test(x.d.name || ''));
        const last = localStorage.getItem('hisab_sw_for') || '';
        const pick = commits.some(x => x.d.id === last) ? last : '';
        html = `<div class="field-hint" style="margin:0 0 10px;">Counts in Deen and ticks <b>${escapeHTML(t.title)}</b>. Today so far: ${(today.swalath || 0).toLocaleString('en-IN')}${goals.swalath ? ' / ' + Number(goals.swalath).toLocaleString('en-IN') : ''}.</div>
            <label class="dts-l" for="dts-n">How many swalath?</label>
            <div class="inline-form"><input type="number" id="dts-n" inputmode="numeric" min="1" value="${def}" onkeydown="if(event.key==='Enter') deenTaskSheetLog()"></div>
            <div class="ql-chips" style="margin:8px 0 4px;">${[100, 313, 1000].map(n => `<button class="btn-sm btn-soft" onclick="document.getElementById('dts-n').value=${n}">${n}</button>`).join('')}</div>
            ${commits.length ? `<div class="dts-l" style="margin-top:12px;">Add it to</div>
            <div class="dts-for" role="radiogroup">
                <label class="dts-opt"><input type="radio" name="dts-for" value="" ${pick ? '' : 'checked'}><span>General swalath</span></label>
                ${commits.map(({ d }) => `<label class="dts-opt"><input type="radio" name="dts-for" value="${escapeHTML(d.id)}" ${pick === d.id ? 'checked' : ''}><span dir="auto">For ${escapeHTML(d.intention || d.name)}<small>${(d.current || 0).toLocaleString('en-IN')} / ${(d.target || 0).toLocaleString('en-IN')}</small></span></label>`).join('')}
            </div>` : ''}`;
    } else if (kind === 'qada') {
        const q = deenData.qada || {};
        const ps = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha', 'Witr'];
        const owed = ps.filter(p => (q[p] || 0) > 0);
        const pick = owed.sort((a, b) => (q[b] || 0) - (q[a] || 0))[0] || 'Fajr';
        const total = ps.reduce((a, p) => a + (q[p] || 0), 0);
        html = `<div class="field-hint" style="margin:0 0 10px;">Takes it off your Qada counter in Deen and ticks <b>${escapeHTML(t.title)}</b>. ${total ? `${total} still to make up.` : 'Your counter shows nothing owed.'}</div>
            <div class="dts-l">Which prayer did you make up?</div>
            <div class="dts-for dts-grid" role="radiogroup">${ps.map(p => `<label class="dts-opt"><input type="radio" name="dts-for" value="${p}" ${p === pick ? 'checked' : ''}><span>${p}<small>${q[p] || 0} owed</small></span></label>`).join('')}</div>
            <label class="dts-l" for="dts-n" style="margin-top:12px;">How many?</label>
            <div class="inline-form"><input type="number" id="dts-n" inputmode="numeric" min="1" value="${target > 1 ? Math.max(1, Math.round(suggested || 1)) : 1}" onkeydown="if(event.key==='Enter') deenTaskSheetLog()"></div>`;
    } else if (kind === 'dhikr') {
        const list = taskDhikrMatches(t, true);
        if (!list.length) { closeModal('deen-task-sheet'); logProgress(taskId, suggested, { direct: true }); return; }
        const def = target > 1 ? Math.max(1, Math.round(suggested || target)) : (Number(localStorage.getItem('hisab_dh_n_' + t.id)) || 100);
        html = `<div class="field-hint" style="margin:0 0 10px;">Adds to your commitment in Deen and ticks <b>${escapeHTML(t.title)}</b>.</div>
            <label class="dts-l" for="dts-n">How many?</label>
            <div class="inline-form"><input type="number" id="dts-n" inputmode="numeric" min="1" value="${def}" onkeydown="if(event.key==='Enter') deenTaskSheetLog()"></div>
            <div class="ql-chips" style="margin:8px 0 4px;">${[33, 100, 313, 1000].map(n => `<button class="btn-sm btn-soft" onclick="document.getElementById('dts-n').value=${n}">${n}</button>`).join('')}</div>
            <div class="dts-l" style="margin-top:12px;">Add it to</div>
            <div class="dts-for" role="radiogroup">${list.map(({ d }, k) => `<label class="dts-opt"><input type="radio" name="dts-for" value="${escapeHTML(d.id)}" ${k === 0 ? 'checked' : ''}><span dir="auto">${escapeHTML(d.name)}${d.intention ? ' for ' + escapeHTML(d.intention) : ''}<small>${(d.current || 0).toLocaleString('en-IN')} / ${(d.target || 0).toLocaleString('en-IN')}</small></span></label>`).join('')}</div>`;
    } else {
        const unit = hizbTaskUnit(t);
        const toHizb = unit === 'juz' ? 2 : 1;
        const def = target > 1 ? (suggested || target) * toHizb : Math.max(Number(goals.hizb) || 0, toHizb);
        const total = Number((deenData.quranStats || {}).totalHizb) || 0;
        const toNext = 2 - (total % 2 || 0);
        const open = (deenData.quran || []).filter(q => q && !q.completed).length;
        html = `<div class="field-hint" style="margin:0 0 10px;">Counts in Deen and ticks <b>${escapeHTML(t.title)}</b>. Today so far: ${fmtNum(today.hizb || 0)} hizb. ${fmtNum(toNext)} more hizb finishes your next juz${open ? ` (${open} juz intention${open === 1 ? '' : 's'} waiting for a dua)` : ''}.</div>
            <label class="dts-l" for="dts-n">How many hizb?</label>
            <div class="inline-form"><input type="number" id="dts-n" inputmode="decimal" step="0.5" min="0.25" value="${def}" onkeydown="if(event.key==='Enter') deenTaskSheetLog()"></div>
            <div class="ql-chips" style="margin:8px 0 4px;">${[[0.5, '½ hizb'], [1, '1 hizb'], [2, '1 juz'], [4, '2 juz']].map(([n, l]) => `<button class="btn-sm btn-soft" onclick="document.getElementById('dts-n').value=${n}">${l}</button>`).join('')}</div>`;
    }
    html += `<div class="dts-actions"><button onclick="deenTaskSheetLog()">Log and tick</button><button class="btn-soft" onclick="deenTaskSheetTickOnly()" title="Tick the task without adding to the Deen count">Tick only</button></div>`;
    m.dataset.task = taskId;
    document.getElementById('dts-title').innerText = { swalath: 'Log Swalath', hizb: 'Log Quran', qada: 'Log a Qada prayer', dhikr: 'Log ' + t.title }[kind];
    document.getElementById('dts-body').innerHTML = html;
    openModal('deen-task-sheet');
    setTimeout(() => document.getElementById('dts-n')?.select(), 60);
}
function deenTaskSheetLog() {
    const m = document.getElementById('deen-task-sheet'); if (!m) return;
    const t = tasks.find(x => x.id === m.dataset.task); if (!t) return closeModal('deen-task-sheet');
    const kind = deenTaskKind(t);
    const n = parseFloat(document.getElementById('dts-n')?.value);
    if (!(n > 0)) { showToast('Type how many', '⚠️'); return; }
    closeModal('deen-task-sheet');
    const extra = { viaTask: t.id };
    const before = activityHistory.length;
    if (kind === 'swalath') {
        const amt = Math.round(n);
        const forId = document.querySelector('input[name="dts-for"]:checked')?.value || '';
        try { localStorage.setItem('hisab_sw_for', forId); } catch (e) { }
        const idx = forId ? (deenData.dhikr || []).findIndex(d => d.id === forId) : -1;
        if (idx >= 0) {
            const d = deenData.dhikr[idx];
            feedQuiet = true; try { logDhikrAmount(idx, amt, extra); } finally { feedQuiet = false; }
            showToast(`${t.title} done. +${amt.toLocaleString('en-IN')} for ${d.intention || d.name}`, sealIcon(), 'gain');
        } else {
            feedQuiet = true; try { logSwalathAmount(amt, extra); } finally { feedQuiet = false; }
            showToast(`${t.title} done. +${amt.toLocaleString('en-IN')} swalath in Deen`, sealIcon(), 'gain');
        }
    } else if (kind === 'qada') {
        const p = document.querySelector('input[name="dts-for"]:checked')?.value || 'Fajr', amt = Math.max(1, Math.round(n));
        feedQuiet = true; try { logQadaDone(p, amt, extra); } finally { feedQuiet = false; }
        showToast(`${t.title} done. ${p} qada −${amt}`, sealIcon(), 'gain');
    } else if (kind === 'dhikr') {
        const forId = document.querySelector('input[name="dts-for"]:checked')?.value || '', amt = Math.round(n);
        const idx = (deenData.dhikr || []).findIndex(d => d.id === forId); if (idx < 0) return;
        try { localStorage.setItem('hisab_dh_n_' + t.id, String(amt)); } catch (e) { }
        const d = deenData.dhikr[idx];
        feedQuiet = true; try { logDhikrAmount(idx, amt, extra); } finally { feedQuiet = false; }
        showToast(`${t.title} done. +${amt.toLocaleString('en-IN')} to ${d.name}${d.intention ? ' for ' + d.intention : ''}`, sealIcon(), 'gain');
    } else {
        feedQuiet = true; try { logHizbAmount(n, 'From task ' + t.title, extra); } finally { feedQuiet = false; }
        showToast(`${t.title} done. +${fmtNum(n)} hizb in Deen`, sealIcon(), 'gain');
    }
    // The task wasn't ticked by the Deen log (e.g. it isn't due today): tick it here, without counting twice.
    const src = activityHistory.slice(before).find(h => h.viaTask === t.id);
    if (src && !activityHistory.some(h => h.linkedLogId === src.id && h.taskId === t.id) && !getTaskStatus(t).isDone) logProgress(t.id, null, { direct: true, noDeen: true });
}
function deenTaskSheetTickOnly() {
    const m = document.getElementById('deen-task-sheet'); if (!m) return;
    const t = tasks.find(x => x.id === m.dataset.task); closeModal('deen-task-sheet'); if (!t) return;
    const st = getTaskStatus(t);
    logProgress(t.id, Math.max(0, st.target - st.doneAmt) || t.baseTarget || 1, { direct: true, noDeen: true });
    showToast(`${t.title} ticked (not added to Deen)`, sealIcon(), 'gain');
}
// Undoing a tick that came from the task itself also takes back the Deen entry it logged.
function reverseTaskSource(tick) {
    const src = activityHistory.find(h => h.id === tick.linkedLogId);
    if (!src || src.viaTask !== tick.taskId) return;
    if (src.actionType === 'deen_swalath') {
        deenData.swalathStats = deenData.swalathStats || { total: 0 };
        deenData.swalathStats.total = Math.max(0, (deenData.swalathStats.total || 0) - (Number(src.amount) || 0));
    } else if (src.actionType === 'deen_hizb') {
        const q = deenData.quranStats || (deenData.quranStats = { totalHizb: 0, totalJuz: 0, totalKhatm: 0 });
        q.totalHizb = Math.max(0, (q.totalHizb || 0) - (Number(src.amount) || 0)); q.totalJuz = Math.floor(q.totalHizb / 2); q.totalKhatm = Math.floor(q.totalHizb / 60);
    } else if (src.actionType === 'deen_qada_done') {
        const pr = String(src.title || '').replace(/^Qada prayed:\s*/i, '').trim();
        if (deenData.qada && deenData.qada[pr] !== undefined) deenData.qada[pr] += Number(src.amount) || 1;
    } else if (isDhikrLog(src)) {
        const dk = (src.dhikrId && (deenData.dhikr || []).find(x => x.id === src.dhikrId));
        if (dk) { dk.current = Math.max(0, (dk.current || 0) - (Number(src.amount) || 0)); dk.completed = dk.current >= dk.target; applyDeenAutomation(dk.name, -(Number(src.amount) || 0)); }
    } else return;
    // Other tasks this entry ticked lose that tick too.
    for (const h of activityHistory.filter(x => x.linkedLogId === src.id && x.id !== tick.id)) {
        const t = tasks.find(x => x.id === h.taskId);
        if (t) { t.currentTarget = (t.currentTarget || 0) + (Number(h.amount) || 1); t.isCompleted = false; }
        syncToGoogleSheets({ actionType: 'undo', id: h.id }); markDeleted(h.id);
    }
    activityHistory = activityHistory.filter(x => !(x.linkedLogId === src.id && x.id !== tick.id) && x.id !== src.id);
    syncToGoogleSheets({ actionType: 'undo', id: src.id }); markDeleted(src.id);
}

// ---------- A finished juz: make the dua for a committed juz ----------
let juzPromptT = null;
function noteJuzProgress(juzBefore) {
    const after = Math.floor(((deenData.quranStats || {}).totalHizb || 0) / 2);
    if (after <= juzBefore) return;
    clearTimeout(juzPromptT);
    juzPromptT = setTimeout(() => openJuzDuaSheet(after), 700);
}
function openJuzDuaSheet(juzCount, juzList) {
    const open = (deenData.quran || []).map((q, i) => ({ q, i })).filter(x => x.q && !x.q.completed);
    // Which juz: from your reading pin (where it stopped), else the running hizb count read as a place in the mushaf.
    const hint = juzList && juzList.length ? juzList : [juzHintFromPin() || (juzCount ? ((juzCount - 1) % 30) + 1 : 0)].filter(Boolean);
    const fromPin = !!(juzList && juzList.length) || (hint.length && hint[0] === juzHintFromPin());
    const n = hint[hint.length - 1] || 0;
    if (!open.length) { showToast(`${n ? 'Juz ' + n : 'A juz'} is complete. Alhamdulillah.`, '📖', 'gain'); return; }
    const isHit = q => hint.includes(q.juz);
    open.sort((a, b) => isHit(b.q) - isHit(a.q) || a.q.juz - b.q.juz);
    let m = document.getElementById('juz-dua-sheet');
    if (!m) {
        m = document.createElement('div');
        m.id = 'juz-dua-sheet'; m.className = 'modal-overlay';
        m.onclick = e => { if (e.target === m) closeModal('juz-dua-sheet'); };
        m.innerHTML = '<div class="modal-content" style="max-width:440px;"><div class="modal-head"><h2>A juz is complete</h2><button class="btn-icon" onclick="closeModal(\'juz-dua-sheet\')" aria-label="Close"><svg class="icon"><use href="#i-x"/></svg></button></div><div id="juz-dua-body"></div></div>';
        document.body.appendChild(m);
    }
    document.getElementById('juz-dua-body').innerHTML = `
        <div class="field-hint" style="margin:0 0 10px;">You have juz you committed to someone. Make your dua for the one you just read, then mark it.${hint.length ? ` ${fromPin ? 'Your reading pin says' : 'By your running count'} you finished Juz ${hint.join(', ')}.` : ''}</div>
        ${open.map(({ q, i }) => `<div class="sw-row" id="jd-${escapeHTML(q.id || String(i))}"><span class="sw-l" dir="auto">Juz ${q.juz}${isHit(q) ? ' <small class="jd-match">just finished</small>' : ''}<small>${q.intention ? 'For ' + escapeHTML(q.intention) : 'No intention written'}</small></span><button class="btn-sm" onclick="juzDuaMade('${escapeHTML(q.id || '')}', ${i})">Dua made</button></div>`).join('')}
        <div class="dts-actions"><button class="btn-soft" onclick="closeModal('juz-dua-sheet')">Later</button></div>`;
    openModal('juz-dua-sheet');
}
function juzDuaMade(id, i) {
    const idx = id ? (deenData.quran || []).findIndex(q => q.id === id) : i;
    const q = (deenData.quran || [])[idx]; if (!q || q.completed) return;
    completeJuz(idx);
    showToast(`Juz ${q.juz} marked done${q.intention ? ' for ' + q.intention : ''}. May Allah accept it.`, '🤲', 'gain');
    document.getElementById('jd-' + (q.id || String(i)))?.remove();
    if (!(deenData.quran || []).some(x => x && !x.completed)) closeModal('juz-dua-sheet');
    render();
}
// A dhikr commitment (e.g. swalath for someone) reached its target: a reminder to make the dua.
function promptDhikrDua(d) {
    setTimeout(() => showConfirmSheet(`<b>${escapeHTML(d.name)}</b>${d.intention ? ` for <b>${escapeHTML(d.intention)}</b>` : ''} reached ${Number(d.target || 0).toLocaleString('en-IN')}. Make your dua${d.intention ? ' for ' + escapeHTML(d.intention) : ''} now.`, { title: 'Commitment complete', icon: '🤲', okText: 'Dua made', cancelText: 'Later' }).then(ok => { if (ok) showToast('May Allah accept it.', '🤲', 'gain'); }), 500);
}
Object.assign(window, { openDeenTaskSheet, deenTaskSheetLog, deenTaskSheetTickOnly, openJuzDuaSheet, juzDuaMade });
// Undoing a swalath entry also takes back the task tick it made.
function undoLinkedTicks(sourceId) {
    for (const h of activityHistory.filter(x => x.linkedLogId === sourceId)) {
        const t = tasks.find(x => x.id === h.taskId);
        if (t) { t.currentTarget = (t.currentTarget || 0) + (Number(h.amount) || 1); t.isCompleted = false; }
        syncToGoogleSheets({ actionType: 'undo', id: h.id });
        markDeleted(h.id);
    }
    activityHistory = activityHistory.filter(x => x.linkedLogId !== sourceId);
}
// Test hook (read-only): today's state of a task and the Swalath counters.
window.__swalathState = (id) => {
    const t = tasks.find(x => x.id === id); const s = t ? getTaskStatus(t) : {};
    return { done: s.doneAmt, isDone: !!s.isDone, hist: activityHistory.length, dhikr: (deenData.dhikr || []).map(d => d.current), today: (dailyDeenMap()[toDateKey(Date.now())] || {}).swalath || 0 };
};

// ---------- Where your pins are: Juz grid, Hizbs and surahs ----------
const PIN_HEX = { green: '#22c55e', blue: '#3b82f6', orange: '#f59e0b', pink: '#ec4899', purple: '#a855f7', teal: '#14b8a6' };
function pinPlaces(meta) {
    if (!meta || !surahList) return [];
    return quranPins().filter(p => p.s && p.a).map(p => {
        const g = globalAyah(p.s, p.a);
        let lo = 0, hi = 239; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (meta.q[mid] <= g) lo = mid; else hi = mid - 1; }
        return { pin: p, q: lo, hizb: Math.floor(lo / 4) + 1, juz: Math.floor(lo / 8) + 1, color: PIN_HEX[p.color] || PIN_HEX.green };
    });
}
async function markPinnedJuz() {
    const jg = document.getElementById('quran-juz-grid'); if (!jg) return;
    await loadSurahList().catch(() => { });
    const meta = await loadQuranMeta(); const places = pinPlaces(meta);
    jg.querySelectorAll(':scope > button[data-juz]').forEach(b => {
        const here = places.filter(x => x.juz === +b.dataset.juz);
        b.classList.toggle('pinned', !!here.length);
        if (here.length) { b.style.setProperty('--pc', here[0].color); b.title = here.map(x => `${x.pin.name}: ${x.pin.s}:${x.pin.a}`).join(' · '); b.innerHTML = `${b.dataset.juz}<span class="jz-dots">${here.map(x => `<i style="background:${x.color}"></i>`).join('')}</span>`; }
        else { b.style.removeProperty('--pc'); b.removeAttribute('title'); b.textContent = b.dataset.juz; }
    });
    let leg = document.getElementById('juz-pin-legend');
    if (!leg) { leg = document.createElement('div'); leg.id = 'juz-pin-legend'; leg.className = 'juz-pin-legend'; jg.after(leg); }
    const part = q => ['', ' ¼', ' ½', ' ¾'][q % 4];
    leg.innerHTML = places.map(x => `<button class="jpl" style="--pc:${x.color}" onclick="openJuzPanel(${x.juz})"><i></i><b>${escapeHTML(x.pin.name)}</b><span>Juz ${x.juz} · Hizb ${x.hizb}${part(x.q)} · ${escapeHTML(surahNm(x.pin.s))} ${x.pin.s}:${x.pin.a}</span></button>`).join('');
    const op = document.getElementById('juz-panel'); if (op && openJuz) markPinnedHizbs(op, openJuz, places);
}
function markPinnedHizbs(panel, j, places) {
    places = places || pinPlaces(quranMeta);
    panel.querySelectorAll('.jp-hizb[data-hizb]').forEach(h => {
        const here = places.filter(x => x.hizb === +h.dataset.hizb);
        h.classList.toggle('pinned', !!here.length);
        if (here.length) h.style.setProperty('--pc', here[0].color);
        let tag = h.querySelector('.jp-pins'); if (tag) tag.remove();
        if (here.length) { tag = document.createElement('div'); tag.className = 'jp-pins'; tag.innerHTML = here.map(x => `<span class="pin-tag" style="--pc:${x.color}">📍 ${escapeHTML(x.pin.name)} · ${x.pin.s}:${x.pin.a}</span>`).join(''); h.querySelector('.jp-hname').appendChild(tag); }
    });
    panel.querySelectorAll('.jp-qs button[data-q]').forEach(b => {
        const here = places.find(x => x.q === +b.dataset.q);
        b.classList.toggle('pinned', !!here);
        if (here) b.style.setProperty('--pc', here.color); else b.style.removeProperty('--pc');
    });
}
window.__pinPlaces = () => pinPlaces(quranMeta).map(x => ({ name: x.pin.name, juz: x.juz, hizb: x.hizb, q: x.q }));

// ---------- Islamic Library (المكتبة الإسلامية) books ----------
// That app keeps each book as <id>.sqlite: info(name,value), pages(id, partnumber, pagenumber, page HTML)
// and titles(id, parentid, pageid, title). Footnotes are elements with class "comment" and the note in title="…".
let sqlJs = null;
async function loadSqlJs() {
    if (sqlJs) return sqlJs;
    const base = 'https://cdn.jsdelivr.net/npm/sql.js@1.10.3/dist/';
    await loadScriptOnce(base + 'sql-wasm.js');
    sqlJs = await window.initSqlJs({ locateFile: f => base + f });
    return sqlJs;
}
function ilPageBlocks(html) {
    const notes = [];
    const src = String(html || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|h\d|li)>/gi, '\n');
    const doc = new DOMParser().parseFromString(`<div>${src}</div>`, 'text/html');
    doc.querySelectorAll('.comment').forEach(el => {
        const t = (el.getAttribute('title') || '').trim();
        if (t) { notes.push(t); el.replaceWith(doc.createTextNode(`(${notes.length})`)); } else el.remove();
    });
    const lines = (doc.body.textContent || '').split('\n').map(x => x.replace(/[ \t ]+/g, ' ').trim()).filter(Boolean);
    const blocks = []; let inNotes = false;
    for (const l of lines) {
        if (/^[_ـ\-–—]{5,}$/.test(l)) { inNotes = true; continue; } // Shamela's footnote line
        blocks.push(inNotes ? { t: l, fn: 1 } : { t: l });
    }
    notes.forEach((t, i) => blocks.push({ t: `(${i + 1}) ${t}`, fn: 1 }));
    return blocks;
}
async function parseIslamicLibrary(buf) {
    let u8 = new Uint8Array(buf);
    if (u8[0] === 0x50 && u8[1] === 0x4b) { // a .zip holding the .sqlite
        await loadScriptOnce('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js');
        const zip = await window.JSZip.loadAsync(u8);
        const f = Object.values(zip.files).find(x => !x.dir && /\.(sqlite|db)$/i.test(x.name));
        if (!f) throw new Error('no book (.sqlite) inside this zip.');
        u8 = await f.async('uint8array');
    }
    const SQL = await loadSqlJs();
    const db = new SQL.Database(u8);
    try {
        const q = (sql) => { try { const r = db.exec(sql)[0]; return r ? r.values : []; } catch (e) { return null; } };
        const tables = (q("SELECT name FROM sqlite_master WHERE type IN ('table','view')") || []).map(r => String(r[0]).toLowerCase());
        if (!tables.includes('pages')) throw new Error("this isn't an Islamic Library book (no pages in it).");
        const info = {}; for (const [k, v] of (q('SELECT name, value FROM info') || [])) info[String(k)] = String(v || '');
        const rows = q('SELECT id, partnumber, pagenumber, page FROM pages ORDER BY id') || [];
        const parts = new Set(rows.map(r => r[1]));
        const chapters = [], chOfPage = new Map();
        const titles = q('SELECT id, parentid, pageid, title FROM titles ORDER BY id') || [];
        const titlesOn = new Map(); for (const t of titles) { const k = t[2]; if (!titlesOn.has(k)) titlesOn.set(k, []); titlesOn.get(k).push(String(t[3] || '').trim()); }
        for (const [id, part, pg, html] of rows) {
            let blocks = ilPageBlocks(html);
            const heads = titlesOn.get(id) || [];
            for (const h of heads.slice().reverse()) {
                const i = blocks.findIndex(b => !b.fn && b.t.replace(/\s+/g, ' ') === h);
                if (i >= 0) blocks[i].h = 1; else if (h) blocks.unshift({ t: h, h: 1 });
            }
            chOfPage.set(id, chapters.length);
            if (!blocks.some(b => !b.fn)) blocks.unshift({ t: '…' });
            chapters.push({ title: parts.size > 1 && part ? `ج ${part} · ص ${pg}` : `ص ${pg}`, part: part || 0, page: pg || 0, blocks });
        }
        if (!chapters.length) throw new Error('the book has no pages.');
        // contents: nested headings → level, page → chapter index
        const parentOf = new Map(titles.map(t => [t[0], t[1]]));
        const level = id => { let n = 0, p = parentOf.get(id); while (p && parentOf.has(p) && n < 8) { n++; p = parentOf.get(p); } return n; };
        const pageIds = rows.map(r => r[0]);
        const chFor = pid => { if (chOfPage.has(pid)) return chOfPage.get(pid); let lo = 0, hi = pageIds.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (pageIds[m] < pid) lo = m + 1; else hi = m; } return lo; };
        const toc = titles.filter(t => String(t[3] || '').trim()).map(t => ({ t: String(t[3]).trim(), l: level(t[0]), ch: chFor(t[2]) }));
        return { title: info.booktitle || '', author: info.author0name || '', lang: 'ar', chapters, toc };
    } finally { db.close(); }
}
// Hide/show tashkeel in Arabic books (the Quran keeps it).
const TASHKEEL_RE = /[ؐ-ًؚ-ٰٟۖ-ۭ]/g;
function bookText(t, ar) { t = String(t || ''); if (ar && rv().noTashkeel) t = t.replace(TASHKEEL_RE, ''); return escapeHTML(t); }
function toggleTashkeel() {
    const anchor = currentAnchor(), p = anchor && anchor.dataset.p != null ? Number(anchor.dataset.p) : 0;
    rv().noTashkeel = !rv().noTashkeel; saveData();
    if (bState) renderBookChapter(bState.ch, p);
    showToast(rv().noTashkeel ? 'Tashkeel hidden' : 'Tashkeel shown', 'ع');
}
function tocTitleFor(book, ch) {
    if (!book.toc || !book.toc.length) return '';
    let best = null; for (const x of book.toc) { if (x.ch <= ch) best = x; else break; }
    return best ? best.t.slice(0, 50) : '';
}
// Contents (الفهرس): every heading, indented by level, searchable; tap to open.
function openBookToc() {
    if (!bState) return;
    const el = $r('reader-find'); el.hidden = false; $r('reader-settings').hidden = true; setChrome(true);
    el.innerHTML = `<div class="inline-form"><input type="search" id="book-toc-q" placeholder="ابحث في الفهرس · Filter contents" oninput="renderBookToc()" dir="auto"></div><div id="book-toc-list" class="book-toc"></div>`;
    renderBookToc();
    const cur = el.querySelector('.toc-row.cur'); if (cur) cur.scrollIntoView({ block: 'center' });
}
function renderBookToc() {
    const box = $r('book-toc-list'); if (!box || !bState) return;
    const book = bState.book, f = ($r('book-toc-q')?.value || '').trim();
    const norm = t => t.replace(TASHKEEL_RE, '').replace(/[أإآ]/g, 'ا').toLowerCase();
    const items = book.toc && book.toc.length ? book.toc : book.chapters.map((c, i) => ({ t: c.title || `Part ${i + 1}`, l: 0, ch: i }));
    let curIdx = -1; items.forEach((x, i) => { if (x.ch <= bState.ch) curIdx = i; });
    const list = items.map((x, i) => ({ x, i })).filter(({ x }) => !f || norm(x.t).includes(norm(f)));
    const shown = list.slice(0, 600);
    box.innerHTML = shown.map(({ x, i }) => `<button class="toc-row ${i === curIdx ? 'cur' : ''}" style="padding-inline-start:${10 + Math.min(x.l, 6) * 14}px" onclick="goBookToc(${x.ch})" dir="auto"><span>${escapeHTML(x.t)}</span><small>${escapeHTML((book.chapters[x.ch] || {}).title || '')}</small></button>`).join('')
        + (list.length > shown.length ? `<div class="muted" style="font-size:12.5px;padding:8px;">${list.length - shown.length} more — type to filter</div>` : '')
        || `<div class="muted" style="font-size:13px;padding:8px;">Nothing found.</div>`;
}
function goBookToc(ch) { $r('reader-find').hidden = true; renderBookChapter(ch, 0); }
// Go to a printed volume (ج) and page (ص).
function openBookGoto() {
    if (!bState) return;
    const book = bState.book, c = book.chapters[bState.ch] || {}, parts = [...new Set(book.chapters.map(x => x.part))];
    const el = $r('reader-find'); el.hidden = false; $r('reader-settings').hidden = true; setChrome(true);
    el.innerHTML = `<div class="inline-form book-goto">${parts.length > 1 ? `<label>ج <select id="bg-part">${parts.map(p => `<option value="${p}" ${p === c.part ? 'selected' : ''}>${p}</option>`).join('')}</select></label>` : ''}<label>ص <input type="number" id="bg-page" min="1" value="${c.page || 1}" onkeydown="if(event.key==='Enter') goBookPage()"></label><button onclick="goBookPage()">Go</button></div>`;
    focusSoon('bg-page');
}
function goBookPage() {
    const book = bState.book, part = $r('bg-part') ? Number($r('bg-part').value) : null, pg = Number($r('bg-page').value) || 1;
    let best = -1;
    book.chapters.forEach((c, i) => { if ((part == null || c.part === part) && c.page <= pg && (best < 0 || c.page >= book.chapters[best].page)) best = i; });
    if (best < 0) best = book.chapters.findIndex(c => part == null || c.part === part);
    $r('reader-find').hidden = true; renderBookChapter(Math.max(0, best), 0);
}
Object.assign(window, { openBookToc, renderBookToc, goBookToc, openBookGoto, goBookPage, toggleTashkeel });
window.__parseIslamicLibrary = parseIslamicLibrary;

// Share a passage to any app (Gemini, Keep, NotebookLM, WhatsApp…) via the phone's share sheet.
function quoteWithSource(t, label) { return `“${String(t).trim()}”${label ? `\n— ${label}` : ''}`; }
async function shareQuote(t, label) {
    const text = quoteWithSource(t, label);
    if (navigator.share) { try { await navigator.share({ text }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    copyText(text); showToast('Copied with its source: paste it in any app', '📋');
}
// NotebookLM has no way for other sites to add a source directly, so: copy the passage with its source and open
// NotebookLM, where "Add source → Copied text" takes it. On a phone the share sheet also lists the NotebookLM app.
function sendToNotebookLM(t, label) {
    const text = quoteWithSource(t, label);
    copyText(text);
    window.open('https://notebooklm.google.com/', '_blank', 'noopener');
    showToast('Copied. In NotebookLM: open a notebook → Add source → Copied text → paste', '📒');
}
Object.assign(window, { shareQuote, sendToNotebookLM });

// ---------- Arabic words: the meaning in Arabic ----------
function arabicLookLinks(w) {
    const plain = encodeURIComponent(w.replace(TASHKEEL, ''));
    return `<a href="https://www.almaany.com/ar/dict/ar-ar/${plain}/" target="_blank" rel="noopener">معجم المعاني ↗</a>`
        + `<a href="https://arabiclexicon.hawramani.com/?s=${plain}" target="_blank" rel="noopener" title="لسان العرب، القاموس المحيط، تاج العروس وغيرها">المعاجم القديمة ↗</a>`
        + `<a href="#" onclick="askAboutWord(); return false;">✨ معناها هنا</a>`
        + `<a href="#" onclick="lookShowEnglish(this); return false;">English</a>`;
}
function arabicLookBody(res) {
    const ar = (res.simple || []).map(d => `<div class="dc-def">${escapeHTML(d.t)}</div>`).join('');
    const en = [res.gloss ? `<div class="dc-gloss">${escapeHTML(res.gloss)}</div>` : '', ...(res.defs || []).slice(0, 2).map(d => `<div class="dc-def" dir="auto">${escapeHTML(d.t)}</div>`)].join('');
    if (!ar && en) return `<div class="dc-body"><div class="dc-src" dir="rtl">لا يوجد معنى عربي مجاني لهذه الكلمة · English meaning:</div><div class="dc-en">${en}${lookCtx && lookCtx.sentence ? `<div class="dc-links"><a href="#" onclick="translateLookSentence(); return false;">Sentence in English</a></div>` : ''}</div></div>`;
    return `<div class="dc-body"><div class="dc-simple" dir="rtl" lang="ar">${ar ? `<div class="dc-src">المعنى</div>${ar}<div class="dc-src">${escapeHTML(res.simpleSrc || '')}</div>` : `<div class="muted">لم أجد معناها في ويكاموس. افتح «معجم المعاني» أو «المعاجم القديمة»، أو اضغط «✨ معناها هنا» لشرحها في سياق الجملة.</div>`}</div>`
        + `<div class="dc-en" hidden><div class="dc-src">In English</div>${en || '<div class="muted">No English meaning found.</div>'}${lookCtx && lookCtx.sentence ? `<div class="dc-links"><a href="#" onclick="translateLookSentence(); return false;">Sentence in English</a></div>` : ''}</div></div>`;
}
function lookShowEnglish(a) { const box = $r('dict-card').querySelector('.dc-en'); if (!box) return; box.hidden = !box.hidden; a.textContent = box.hidden ? 'English' : 'عربي فقط'; placeCard($r('dict-card'), null); }
window.lookShowEnglish = lookShowEnglish;

// Quran word card: the meaning in Arabic (dictionary) and the ayah's التفسير الميسر.
const muyassarCache = new Map();
async function muyassar(s, a) {
    const k = s + ':' + a; if (muyassarCache.has(k)) return muyassarCache.get(k);
    let t = '';
    try { const d = await getJSON(`${QURAN_API}/ayah/${s}:${a}/ar.muyassar`); t = (d && d.text) || ''; } catch (e) { }
    muyassarCache.set(k, t); return t;
}
async function fillQuranWordArabic(card, word, s, a) {
    const [res, tf] = await Promise.all([lookupWord(String(word)).catch(() => ({ simple: [] })), muyassar(s, a)]);
    const box = card.querySelector('.qw-ar'); if (!box || card.hidden) return;
    const defs = (res.simple || []).slice(0, 2).map(d => `<div class="dc-def">${escapeHTML(d.t)}</div>`).join('');
    box.innerHTML = (defs ? `<div class="dc-src">المعنى</div>${defs}` : '')
        + (tf ? `<div class="dc-src">التفسير الميسر للآية</div><div class="dc-def qw-tf">${escapeHTML(tf.length > 320 ? tf.slice(0, 320) + '…' : tf)}</div>` : '')
        || `<div class="muted" style="font-size:13px;">افتح «معجم المعاني» أو اضغط «✨ معناها هنا».</div>`;
    const r = card.getBoundingClientRect(); if (r.bottom > window.innerHeight - 8) card.style.top = Math.max(56, window.innerHeight - card.offsetHeight - 8) + 'px';
}

// ---------- Reading goals for books ----------
// A "page" is a printed page for Islamic Library and scanned books, and 250 words for other books
// (counted in 50-word steps, so only what was actually on screen for a few seconds counts).
const PAGE_WORDS = 250, STEP_WORDS = 50;
function wc(t) { return String(t || '').split(/\s+/).filter(Boolean).length; }
function ensureBookWords() {
    if (!bState || bState.scan || bState.cw) return;
    const cw = [0]; for (const c of bState.book.chapters) cw.push(cw[cw.length - 1] + c.blocks.reduce((a, b) => a + (b.fn ? 0 : wc(b.t)), 0));
    bState.cw = cw; bState.bw = {};
}
function bookWordAt(ch, p) {
    ensureBookWords(); if (!bState.cw) return 0;
    let bw = bState.bw[ch];
    if (!bw) { bw = [0]; for (const b of bState.book.chapters[ch].blocks) bw.push(bw[bw.length - 1] + (b.fn ? 0 : wc(b.t))); bState.bw[ch] = bw; }
    return bState.cw[ch] + (bw[Math.min(p, bw.length - 1)] || 0);
}
function bookIsPaged(m) { return m.kind === 'scan' || m.pagesBook || m.source === 'islamic-library'; }
function bookTotalPages(m) { return bookIsPaged(m) ? (m.chapters || 1) : Math.max(1, Math.ceil((m.words || 0) / PAGE_WORDS)); }
function bookCurrentPage(m) { const pos = m.pos || {}; return bookIsPaged(m) ? (pos.ch || 0) + 1 : Math.floor((pos.w || 0) / PAGE_WORDS) + 1; }
function bookPagesOn(m, key) { const d = m.days && m.days[key]; if (!d || !d.u) return 0; return bookIsPaged(m) ? d.u.length : Math.floor(d.u.length * STEP_WORDS / PAGE_WORDS); }
function noteBookReading() {
    const m = rd().books.find(b => b.id === bState.id); if (!m) return;
    const units = [];
    if (bState.scan || bState.book.pagesBook) units.push(bState.ch);
    else {
        const on = elementsOnPage().filter(e => e.dataset.p != null); if (!on.length) return;
        const f = Number(on[0].dataset.p), l = Number(on[on.length - 1].dataset.p);
        const w0 = bookWordAt(bState.ch, f), w1 = bookWordAt(bState.ch, l + 1);
        for (let u = Math.floor(w0 / STEP_WORDS); u * STEP_WORDS < w1; u++) units.push(u);
    }
    const key = toDateKey(Date.now());
    m.days = m.days || {};
    const d = m.days[key] || (m.days[key] = { u: [] });
    const before = bookPagesOn(m, key), had = new Set(d.u);
    let added = 0; for (const u of units) if (!had.has(u)) { d.u.push(u); added++; }
    if (!added) return;
    // keep two months of history
    const keys = Object.keys(m.days).sort(); while (keys.length > 62) delete m.days[keys.shift()];
    const now = bookPagesOn(m, key);
    if (m.goal && before < m.goal && now >= m.goal) showToast(`Today's goal done for "${m.title}": ${now} pages 🎯`, '🎉');
    savePlaceSoon(); renderReaderStatus();
}
function bookGoalBadge() {
    const m = bState && rd().books.find(b => b.id === bState.id); if (!m || !m.goal) return '';
    const n = bookPagesOn(m, toDateKey(Date.now()));
    return `🎯 ${n}/${m.goal}${n >= m.goal ? ' ✓' : ''}`;
}
function bookGoalStats(m) {
    const today = toDateKey(Date.now()), goal = Number(m.goal) || 0;
    const done = bookPagesOn(m, today);
    let streak = 0, k = done >= goal && goal ? today : addDaysToKey(today, -1);
    if (goal) for (let i = 0; i < 400; i++) { if (bookPagesOn(m, k) >= goal) { streak++; k = addDaysToKey(k, -1); } else break; }
    const total = bookTotalPages(m), cur = Math.min(total, bookCurrentPage(m)), left = Math.max(0, total - cur);
    const fmt = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: d.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined }); };
    let finish = '';
    if (goal && left) {
        if (done >= goal) finish = fmt(Math.ceil(left / goal)); // today's share is read: the rest starts tomorrow
        else { const after = left - (goal - done); finish = fmt(after <= 0 ? 0 : Math.ceil(after / goal)); }
    }
    let sum = 0; for (let i = 0; i < 7; i++) sum += bookPagesOn(m, addDaysToKey(today, -i));
    const avg = sum / 7, pace = avg > 0 && left ? fmt(Math.ceil(left / avg)) : '';
    return { goal, done, streak, total, cur, left, finish, pace, avg };
}
let bookGoalEditing = '';
function bookGoalRow(m) {
    const s = bookGoalStats(m);
    if (bookGoalEditing === m.id) return `<div class="book-goal edit"><label>Pages a day <input type="number" id="bg-${m.id}" min="1" max="500" value="${s.goal || (bookIsPaged(m) ? 10 : 20)}" onkeydown="if(event.key==='Enter') saveBookGoal('${m.id}')"></label><button class="btn-sm" onclick="saveBookGoal('${m.id}')">Save</button>${s.goal ? `<button class="btn-sm btn-secondary" onclick="saveBookGoal('${m.id}', 0)">No goal</button>` : ''}<button class="link-btn" onclick="editBookGoal('')">Cancel</button></div>`;
    if (!s.goal) return `<div class="book-goal"><button class="link-btn" onclick="editBookGoal('${m.id}')">🎯 Set a daily goal</button>${s.pace ? `<span class="muted">At your pace you'll finish by ${s.pace}</span>` : ''}</div>`;
    const pct = Math.min(100, Math.round(s.done / s.goal * 100));
    return `<div class="book-goal"><button class="bg-ring" onclick="editBookGoal('${m.id}')" title="Change the goal" style="--p:${pct}"><span>${s.done}/${s.goal}</span></button>
        <div class="bg-info"><b>${s.done >= s.goal ? 'Today\'s goal done ✓' : `${s.goal - s.done} pages to go today`}</b>
        <small>${s.streak ? `🔥 ${s.streak} day${s.streak === 1 ? '' : 's'} · ` : ''}page ${s.cur} of ${s.total}${s.finish ? ` · on pace to finish by <b>${s.finish}</b>` : s.left ? '' : ' · last page'}</small></div></div>`;
}
function editBookGoal(id) { bookGoalEditing = id; renderBookList(); if (id) focusSoon('bg-' + id); }
function saveBookGoal(id, val) {
    const m = rd().books.find(b => b.id === id); if (!m) return;
    const v = val != null ? val : Math.max(0, Math.min(500, Math.round(Number(($r('bg-' + id) || document.getElementById('bg-' + id) || {}).value) || 0)));
    if (v) m.goal = v; else delete m.goal;
    bookGoalEditing = ''; saveData(); renderBookList();
    if (v) showToast(`Goal: ${v} pages a day`, '🎯');
}

// ---------- Search all your books ----------
const AR_NORM = [[/[ؐ-ًؚ-ٰٟۖ-ۭـ]/g, ''], [/[أإآٱ]/g, 'ا'], [/ى/g, 'ي'], [/ة/g, 'ه'], [/ؤ/g, 'و'], [/ئ/g, 'ي']];
function stripTashkeel(t) { return String(t || '').replace(AR_NORM[0][0], ''); }
function normSearch(t) { let x = stripTashkeel(t); for (const [re, to] of AR_NORM.slice(1)) x = x.replace(re, to); return x.toLowerCase(); }
let allBooksRun = 0;
async function searchAllBooks() {
    const q = ($r('all-books-q') || document.getElementById('all-books-q')).value.trim(), box = document.getElementById('all-books-res');
    if (!q) { box.innerHTML = ''; return; }
    const run = ++allBooksRun, nq = normSearch(q);
    if (!localBookIds) await refreshLocalBookIds();
    const books = rd().books.filter(b => localBookIds.has(b.id));
    box.innerHTML = `<div class="muted" style="font-size:13px; padding:8px 2px;">Searching ${books.length} book${books.length === 1 ? '' : 's'}…</div>`;
    const groups = []; let total = 0;
    for (const m of books) {
        const book = await bookGet(m.id).catch(() => null); if (!book || run !== allBooksRun) continue;
        const hits = [];
        const scanText = book.kind === 'scan' ? await ocrAll(m.id) : null;
        const chapters = book.kind === 'scan' ? Object.entries(scanText || {}).map(([p, t]) => ({ ch: Number(p), title: `Page ${Number(p) + 1}`, blocks: String(t).split(/\n+/).map(x => ({ t: x })) })) : book.chapters.map((c, ch) => ({ ch, title: c.title, blocks: c.blocks }));
        let count = 0;
        for (const c of chapters) {
            c.blocks.forEach((b, p) => {
                const plain = stripTashkeel(b.t), n = normSearch(b.t);
                let i = n.indexOf(nq);
                while (i >= 0) { count++; if (hits.length < 30) hits.push({ ch: c.ch, p, where: c.title || '', plain, i }); i = n.indexOf(nq, i + nq.length); }
            });
            if (count > 2000) break;
        }
        if (count) { groups.push({ m, hits, count, scan: book.kind === 'scan' }); total += count; }
        await new Promise(r => setTimeout(r, 0)); // keep the page responsive on big books
    }
    if (run !== allBooksRun) return;
    const snip = (h) => { const a = Math.max(0, h.i - 60), b = Math.min(h.plain.length, h.i + nq.length + 60); return (a ? '…' : '') + escapeHTML(h.plain.slice(a, h.i)) + '<mark>' + escapeHTML(h.plain.slice(h.i, h.i + nq.length)) + '</mark>' + escapeHTML(h.plain.slice(h.i + nq.length, b)) + (b < h.plain.length ? '…' : ''); };
    box.innerHTML = groups.length ? `<div class="muted" style="font-size:12.5px; margin:10px 2px 6px;">${total} result${total === 1 ? '' : 's'} in ${groups.length} book${groups.length === 1 ? '' : 's'}</div>`
        + groups.map(g => `<div class="ab-group"><div class="ab-book" dir="auto"><b>${escapeHTML(g.m.title)}</b> <span class="muted">${g.count}${g.count > g.hits.length ? ` · first ${g.hits.length}` : ''}</span></div>`
            + g.hits.map(h => `<button class="search-hit" onclick="openBookAt('${g.m.id}', ${h.ch}, ${g.scan ? 0 : h.p})"><span class="sh-ref" dir="auto">${escapeHTML(h.where)}</span><span class="sh-t" dir="auto">${snip(h)}</span></button>`).join('') + `</div>`).join('')
        : `<div class="muted" style="font-size:13px; padding:8px 2px;">Not found in your books on this device.${rd().books.length > books.length ? ' Books on your other device aren\'t searched until they\'re here.' : ''}</div>`;
}
async function openBookAt(id, ch, p) {
    await openBook(id, ch, p);
    setTimeout(() => { const el = $r('bp-' + p); if (el) { el.classList.add('find-flash'); setTimeout(() => el.classList.remove('find-flash'), 2500); } }, 700);
}

// ---------- Export a book's notes & highlights ----------
function bookNotes(id) { return (rd().notes || []).filter(n => n.src && n.src.type === 'book' && n.src.bookId === id); }
function bookNotesSorted(id) { return bookNotes(id).slice().sort((a, b) => (a.src.ch - b.src.ch) || ((a.src.p || 0) - (b.src.p || 0)) || (a.at - b.at)); }
function bookPlaceOf(n) { const l = String(n.label || ''); const i = l.indexOf(' · '); return i >= 0 ? l.slice(i + 3) : l; }
function bookSummaryText(m) {
    const list = bookNotesSorted(m.id);
    return `${m.title}${m.author ? ' — ' + m.author : ''}\nNotes & highlights (${list.length})\n\n` + list.map(n => `• “${String(n.quote).trim()}”${bookPlaceOf(n) ? ` (${bookPlaceOf(n)})` : ''}${n.note ? `\n   ↳ ${n.note}` : ''}`).join('\n\n');
}
function bookSummaryHTML(m) {
    const list = bookNotesSorted(m.id), ar = m.lang === 'ar';
    return `<html><head><meta charset="utf-8"><title>${escapeHTML(m.title)}</title></head><body dir="${ar ? 'rtl' : 'ltr'}">`
        + `<h1>${escapeHTML(m.title)}</h1>${m.author ? `<p><i>${escapeHTML(m.author)}</i></p>` : ''}<p>Notes &amp; highlights (${list.length}) · ${new Date().toLocaleDateString()}</p>`
        + list.map(n => `<blockquote><p>“${escapeHTML(String(n.quote).trim())}”</p>${bookPlaceOf(n) ? `<p><small>${escapeHTML(bookPlaceOf(n))}</small></p>` : ''}</blockquote>${n.note ? `<p>↳ ${escapeHTML(n.note)}</p>` : ''}`).join('')
        + `</body></html>`;
}
function openBookExport(id) {
    const m = rd().books.find(b => b.id === id); if (!m) return;
    const list = bookNotesSorted(id);
    const body = document.getElementById('book-export-body');
    body.innerHTML = list.length ? `<div class="field-hint" style="margin-top:0;" dir="auto"><b>${escapeHTML(m.title)}</b> · ${list.length} note${list.length === 1 ? '' : 's'} and highlight${list.length === 1 ? '' : 's'}, in reading order.</div>
        <div class="be-actions">
            <button class="btn-sm" onclick="exportBookNotes('${id}', 'notebooklm')">📒 NotebookLM</button>
            <button class="btn-sm" onclick="exportBookNotes('${id}', 'gdoc')">📄 Google Docs</button>
            <button class="btn-sm" onclick="exportBookNotes('${id}', 'journal')">📓 Journal</button>
            <button class="btn-sm btn-secondary" onclick="exportBookNotes('${id}', 'share')">Share…</button>
            <button class="btn-sm btn-secondary" onclick="exportBookNotes('${id}', 'copy')">Copy</button>
        </div>
        <div class="be-list">${list.map(n => `<div class="be-item hl-${escapeHTML(n.color || 'yellow')}" dir="auto">“${escapeHTML(String(n.quote).trim().slice(0, 220))}${String(n.quote).length > 220 ? '…' : ''}”${n.note ? `<div class="be-note">↳ ${escapeHTML(n.note)}</div>` : ''}<small>${escapeHTML(bookPlaceOf(n))}</small></div>`).join('')}</div>`
        : `<div class="field-hint" style="margin-top:0;">No notes or highlights in "${escapeHTML(m.title)}" yet. While reading, long-press a sentence and pick a colour or Note.</div>`;
    openModal('book-export-modal');
}
async function exportBookNotes(id, how) {
    const m = rd().books.find(b => b.id === id); if (!m) return;
    const text = bookSummaryText(m);
    if (how === 'copy') { copyText(text); return; }
    if (how === 'share') { if (navigator.share) { try { await navigator.share({ title: m.title, text }); return; } catch (e) { if (e && e.name === 'AbortError') return; } } copyText(text); showToast('Copied: paste it in any app', '📋'); return; }
    if (how === 'journal') {
        const k = toDateKey(Date.now());
        journalData[k] = journalData[k] && journalData[k].trim() ? journalData[k].replace(/\s+$/, '') + '\n\n' + text : text;
        saveData(); closeModal('book-export-modal'); showToast("Added to today's journal", '📓'); return;
    }
    if (how === 'notebooklm') { copyText(text); window.open('https://notebooklm.google.com/', '_blank', 'noopener'); showToast('Copied. In NotebookLM: open a notebook → Add source → Copied text → paste', '📒'); return; }
    if (how === 'gdoc') {
        const win = window.open('about:blank', '_blank'); // opened now, so the browser doesn't block it after the upload
        try {
            const folder = await driveFolder();
            const meta = { name: `${m.title} — notes & highlights`, parents: [folder], mimeType: 'application/vnd.google-apps.document' };
            const boundary = 'hisab' + Math.random().toString(36).slice(2);
            const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: text/html; charset=UTF-8\r\n\r\n${bookSummaryHTML(m)}\r\n--${boundary}--`;
            const doc = await (await driveFetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink', { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + boundary }, body })).json();
            const url = doc.webViewLink || `https://docs.google.com/document/d/${doc.id}/edit`;
            if (win) win.location.href = url; else window.open(url, '_blank', 'noopener');
            showToast('Saved as a Google Doc in your "Hisab books" folder', '📄');
        } catch (e) { if (win) win.close(); driveFail(e, "Couldn't make the Google Doc"); }
    }
}
Object.assign(window, { editBookGoal, saveBookGoal, searchAllBooks, openBookAt, openBookExport, exportBookNotes });
window.__bookGoal = id => { const m = rd().books.find(b => b.id === id); return m ? Object.assign(bookGoalStats(m), { days: m.days }) : null; };

// ---------- What's counted in zakat (so every entry can be checked) ----------
function zakatLedger() {
    const z = zakatData(), start = z.startKey; if (!start) return [];
    const rows = [];
    const okDate = ms => { const k = toDateKey(ms); return /^\d{4}-\d{2}-\d{2}$/.test(k) ? k : ''; };
    const add = (kind, desc, amount, ms, why, open) => { const k = okDate(ms); rows.push({ kind, desc, amount: Number(amount) || 0, key: k, counted: !why && !!k && k >= start, why: why || (!k ? 'its date can\'t be read' : k < start ? `before your start date (${gl(start)})` : ''), open }); };
    for (const i of budgetData.income || []) add('in', i.desc || 'Income', i.amount, i.date, !(Number(i.amount) > 0) ? 'amount is 0' : '', `openIncomeModal({ editId: '${i.id}' })`);
    for (const x of budgetData.expenses || []) add('out', x.desc || 'Expense', x.amount, x.date, !(Number(x.amount) > 0) ? 'amount is 0' : '', `openExpenseModal('${x.id}')`);
    for (const p of z.payments || []) add('zakat', 'Zakat paid' + (p.to ? ' · ' + p.to : ''), p.amount, p.date, '', `openZakatPay(null, '${p.id}')`);
    for (const d of budgetData.debts || []) add(d.type === 'lent' ? 'lent' : 'borrowed', (d.type === 'lent' ? 'Lent to ' : 'Borrowed from ') + (d.desc || ''), d.amount, d.date, d.forName ? `someone else's money (for ${d.forName})` : '', `openDebtModal(null, null, '${d.id}')`);
    return rows.sort((a, b) => (b.key || '').localeCompare(a.key || ''));
}
let zakatCheckOpen = false;
function zakatCheckCard() {
    const z = zakatData(), rows = zakatLedger(); if (!rows.length) return '';
    const sum = (k, c) => rows.filter(r => r.kind === k && r.counted === c);
    const tot = a => inrD(Math.round(a.reduce((s, r) => s + r.amount, 0)));
    const line = (label, k) => { const a = sum(k, true); return a.length ? `<span>${label} <b>${a.length}</b> · ${tot(a)}</span>` : ''; };
    const skipped = rows.filter(r => !r.counted), recentSkipped = skipped.filter(r => r.why && !/before your start/.test(r.why));
    const tag = r => ({ in: '↓ Income', out: '↑ Expense', zakat: '🕌 Zakat', lent: '🤝 Lent', borrowed: '🤝 Borrowed' })[r.kind];
    const list = rows.slice(0, zakatCheckOpen ? 400 : 0).map(r => `<button class="zk-chk ${r.counted ? '' : 'off'}" onclick="${r.open}"><span class="t">${tag(r)}</span><span class="d" dir="auto">${escapeHTML(r.desc)}<small>${r.key ? gl(r.key) : '—'}${r.counted ? '' : ' · not counted: ' + escapeHTML(r.why)}</small></span><span class="a">${inrD(Math.round(r.amount))}</span></button>`).join('');
    return `<div class="card"><div class="card-head"><h3>What's counted</h3><button class="btn-sm btn-ghost" onclick="toggleZakatCheck()" style="margin:0;">${zakatCheckOpen ? 'Hide list' : 'Show every entry'}</button></div>
        <div class="zk-chk-sum">${[line('Income', 'in'), line('Expenses', 'out'), line('Zakat paid', 'zakat'), line('Lent', 'lent'), line('Borrowed', 'borrowed')].filter(Boolean).join('')}</div>
        <div class="field-hint">Everything from ${hl(z.startKey)} (${gl(z.startKey)}) is counted. ${skipped.length ? `${skipped.length} older entr${skipped.length === 1 ? 'y is' : 'ies are'} not counted because ${skipped.length === recentSkipped.length ? 'of the reasons shown' : 'your starting balance already includes them'}.` : ''} If your starting balance was entered later than the money really came in, use <a href="#" onclick="resetZakatStart(); return false;">Change start date</a>.</div>
        ${recentSkipped.length ? `<div class="zk-note warn">${recentSkipped.length} entr${recentSkipped.length === 1 ? 'y' : 'ies'} after your start date ${recentSkipped.length === 1 ? 'is' : 'are'} not counted: ${recentSkipped.slice(0, 3).map(r => `${escapeHTML(r.desc)} (${escapeHTML(r.why)})`).join('; ')}.</div>` : ''}
        ${list ? `<div class="zk-chk-list">${list}</div>` : ''}</div>`;
}
function toggleZakatCheck() { zakatCheckOpen = !zakatCheckOpen; renderZakat(); }
window.toggleZakatCheck = toggleZakatCheck;

// Both ways side by side: what is strictly due (each amount on its own Hijri year)
// and what you'd pay if you pay everything on one date (newer money in advance).
function zakatBothWays(primary) {
    const strict = zakatEngine('strict'), single = zakatEngine('single');
    if (!strict || !single) return '';
    const gl2 = k => new Date(k + 'T12:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
    const credit = e => Math.max(0, -e.outstanding);
    const sN = strict.upcoming[0], oN = single.upcoming[0];
    const mine = primary.mode;
    const strictBody = strict.outstanding > 0.5
        ? `<div class="zw-big">${inrD(strict.outstanding)} <small>due now</small></div><div class="zw-sub">${strict.dues.length ? `Money that completed its year. ` : ''}${sN ? `Then ${sN.hijri}: about ${inrD(Math.round(sN.zakat))} on ${inrD(sN.base)}.` : ''}</div>`
        : sN ? `<div class="zw-big">${inrD(Math.round(Math.max(0, sN.zakat - credit(strict))))} <small>on ${escapeHTML(sN.hijri)}</small></div><div class="zw-sub">${gl2(sN.key)} · only the ${inrD(sN.base)} that completes its year then${credit(strict) > 0.5 ? ` · after ${inrD(credit(strict))} paid in advance` : ''}.${strict.upcoming.length > 1 ? ` ${strict.upcoming.length - 1} more date${strict.upcoming.length > 2 ? 's' : ''} for newer money (see Coming up).` : ''}</div>`
        : `<div class="zw-sub">Nothing on its way to a full year yet.</div>`;
    const singleBody = single.outstanding > 0.5
        ? `<div class="zw-big">${inrD(single.outstanding)} <small>due now</small></div><div class="zw-sub">2.5% of everything you held on your zakat date.</div>`
        : oN ? `<div class="zw-big">${inrD(Math.round(Math.max(0, oN.zakat - credit(single))))} <small>on ${escapeHTML(oN.hijri)}</small></div><div class="zw-sub">${gl2(oN.key)} · 2.5% of all ${inrD(oN.base)} you hold today${oN.early > 0 ? `, of which ${inrD(oN.early)} is newer money paid early (valid in the Shafi'i school once you hold the nisab)` : ''}${credit(single) > 0.5 ? ` · after ${inrD(credit(single))} paid in advance` : ''}. Changes with every income and expense.</div>`
        : `<div class="zw-sub">Nothing on its way to a full year yet.</div>`;
    return `<div class="zk-both">
        <div class="zk-way ${mine === 'strict' ? 'on' : ''}"><div class="zw-l">Pay when each amount is due${mine === 'strict' ? ' <span class="badge">reminders</span>' : ''}</div>${strictBody}</div>
        <div class="zk-way ${mine === 'single' ? 'on' : ''}"><div class="zw-l">Pay all on one date (with advance)${mine === 'single' ? ' <span class="badge">reminders</span>' : ''}</div>${singleBody}</div>
    </div>${zakatDuplicateNote()}`;
}
// Two payments of the same amount a few days apart are usually one payment saved twice.
function zakatDuplicateNote() {
    const ps = [...zakatData().payments].sort((a, b) => a.date - b.date);
    for (let i = 1; i < ps.length; i++) {
        const a = ps[i - 1], b = ps[i];
        if (Number(a.amount) === Number(b.amount) && Math.abs(b.date - a.date) <= 7 * 86400000)
            return `<div class="zk-note warn">Two zakat payments of ${inrD(a.amount)} on ${new Date(a.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} and ${new Date(b.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}. If it was one payment saved twice, <a href="#" onclick="deleteZakatPay('${b.id}'); return false;">delete the ${new Date(b.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} one</a>.</div>`;
    }
    return '';
}

// ---------- Copy a month's expenses (date, reason, amount, total) ----------
function copyMonthExpenses(withIncome) {
    const now = new Date(), sel = new Date(now.getFullYear(), now.getMonth() + expenseMonthOffset, 1);
    const ym = `${sel.getFullYear()}-${String(sel.getMonth() + 1).padStart(2, '0')}`;
    const inYm = ms => toDateKey(ms).slice(0, 7) === ym;
    const fmt = n => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');
    const day = ms => new Date(ms).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
    const ex = (budgetData.expenses || []).filter(e => inYm(e.date)).sort((a, b) => a.date - b.date);
    const month = sel.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    const total = ex.reduce((t, e) => t + (Number(e.amount) || 0), 0);
    const lines = [`Expenses — ${month}`, ''];
    ex.forEach((e, i) => lines.push(`${i + 1}. ${day(e.date)} · ${String(e.desc || 'Expense').trim()} · ${fmt(e.amount)}`));
    if (!ex.length) lines.push('No expenses this month.');
    lines.push('', `Total spent: ${fmt(total)} (${ex.length} item${ex.length === 1 ? '' : 's'})`);
    if (withIncome) {
        const inc = (budgetData.income || []).filter(i => inYm(i.date)).sort((a, b) => a.date - b.date);
        const ti = inc.reduce((t, i) => t + (Number(i.amount) || 0), 0);
        lines.push('', `Income — ${month}`, '');
        inc.forEach((i, n) => lines.push(`${n + 1}. ${day(i.date)} · ${String(i.desc || 'Income').trim()} · ${fmt(i.amount)}`));
        if (!inc.length) lines.push('No income logged this month.');
        lines.push('', `Total income: ${fmt(ti)}`, `Saved: ${fmt(ti - total)}`);
    }
    copyText(lines.join('\n'));
    showToast(`${month}: ${ex.length} expense${ex.length === 1 ? '' : 's'} copied`, '📋');
}
window.copyMonthExpenses = copyMonthExpenses;

// Copy the viewed month: all transactions, only expenses, or only income.
function copyMonth(what) {
    const now = new Date(), sel = new Date(now.getFullYear(), now.getMonth() + expenseMonthOffset, 1);
    const ym = `${sel.getFullYear()}-${String(sel.getMonth() + 1).padStart(2, '0')}`;
    const inYm = ms => toDateKey(ms).slice(0, 7) === ym;
    const fmt = n => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');
    const day = ms => new Date(ms).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
    const month = sel.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    if (what === 'out') return copyMonthExpenses(false);
    const { rows } = moneyRows(inYm);
    const pick = what === 'in' ? rows.filter(r => r.k === 'in') : rows;
    pick.sort((a, b) => a.date - b.date);
    const kind = r => r.k === 'in' ? 'Income' : r.k === 'out' ? 'Expense' : r.k === 'zakat' ? 'Zakat' : r.kind === 'repay' ? 'Repayment' : r.kind === 'lent' ? 'Lent' : 'Borrowed';
    const lines = [`${what === 'in' ? 'Income' : 'Transactions'} — ${month}`, ''];
    pick.forEach((r, i) => lines.push(`${i + 1}. ${day(r.date)} · ${what === 'in' ? '' : kind(r) + ' · '}${String(r.desc || '').trim()} · ${r.sign > 0 ? '+' : '−'}${fmt(r.amount)}`));
    if (!pick.length) lines.push(what === 'in' ? 'No income logged this month.' : 'Nothing logged this month.');
    const sum = k => rows.filter(r => r.k === k).reduce((t, r) => t + r.amount, 0);
    const inc = sum('in'), out = sum('out');
    lines.push('');
    if (what === 'in') lines.push(`Total income: ${fmt(inc)} (${pick.length} item${pick.length === 1 ? '' : 's'})`);
    else {
        lines.push(`Income: ${fmt(inc)}`, `Expenses: ${fmt(out)}`, `Saved: ${fmt(inc - out)}`);
        const z = sum('zakat'); if (z) lines.push(`Zakat paid: ${fmt(z)}`);
        const ppl = rows.filter(r => r.k === 'people');
        if (ppl.length) lines.push(`Lend/borrow & repayments: ${ppl.length} (not counted as income or spending)`);
    }
    copyText(lines.join('\n'));
    showToast(`${month}: ${pick.length} ${what === 'in' ? 'income entr' + (pick.length === 1 ? 'y' : 'ies') : 'transaction' + (pick.length === 1 ? '' : 's')} copied`, '📋');
}
window.copyMonth = copyMonth;

// ==========================================
// READING TRACKER (Read → Tracker)
// Every book you read — paper, e-book, audio, or a book in this app — with highlights typed in
// (or photographed) from paper books, and key ideas brought back by spaced repetition.
// Synced per item: readerData.shelf (books outside the app), readerData.cards (key ideas),
// readerData.reviewLog { 'YYYY-MM-DD': reviews } and readerData.yearGoal { year: books }.
// Highlights from paper books are ordinary notes with src { type: 'shelf', bookId, page }.
// ==========================================
const TR_STATUS = { reading: 'Reading', want: 'Want to read', finished: 'Finished', dropped: 'Stopped' };
const TR_FORMAT = { paper: { icon: '📕', name: 'Paper book' }, ebook: { icon: '📱', name: 'E-book / Kindle' }, audio: { icon: '🎧', name: 'Audiobook' } };
let trOpen = null;            // { kind: 'shelf' | 'app', id } shown in the book sheet
let trShowAllFinished = false, trShowDropped = false, trGoalEdit = false;
let rvState = null;           // review session

function trToday() { return toDateKey(Date.now()); }
function shelfList() { const R = rd(); if (!Array.isArray(R.shelf)) R.shelf = []; return R.shelf; }
function cardList() { const R = rd(); if (!Array.isArray(R.cards)) R.cards = []; return R.cards; }
function reviewLog() { const R = rd(); if (!R.reviewLog || typeof R.reviewLog !== 'object' || Array.isArray(R.reviewLog)) R.reviewLog = {}; return R.reviewLog; }
function trNewId(p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }
function trFmtDate(ms, withYear) { try { return new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: withYear ? 'numeric' : undefined }); } catch (e) { return ''; } }
function trJs(v) { return escapeHTML(JSON.stringify(v)); } // safe inside onclick="…"

// One list of every book: the ones you track by hand and the ones in your library here.
function trBooks() {
    const out = shelfList().map(b => {
        const pct = b.unit === 'percent';
        const total = pct ? 100 : Math.max(0, Number(b.pages) || 0);
        return { kind: 'shelf', id: b.id, title: b.title || 'Untitled', author: b.author || '', status: TR_STATUS[b.status] ? b.status : 'want', format: TR_FORMAT[b.format] ? b.format : 'paper', unit: pct ? 'percent' : 'page', cur: Math.max(0, Number(b.page) || 0), total, finishedAt: b.finishedAt || 0, startedAt: b.startedAt || 0, rating: Number(b.rating) || 0, at: b.at || 0, ref: b };
    });
    for (const m of rd().books) {
        if (m.trHide) continue;
        const total = bookTotalPages(m), started = !!(m.pos && (m.pos.ch || m.pos.p || m.pos.w)) || !!(m.days && Object.keys(m.days).length);
        out.push({ kind: 'app', id: m.id, title: m.title || 'Untitled', author: m.author || '', status: m.finishedAt ? 'finished' : started ? 'reading' : 'want', format: 'app', unit: 'page', cur: started ? Math.min(total, bookCurrentPage(m)) : 0, total, finishedAt: m.finishedAt || 0, startedAt: 0, rating: Number(m.rating) || 0, at: m.at || 0, ref: m, lang: m.lang });
    }
    return out;
}
function trFind(kind, id) { return trBooks().find(b => b.kind === kind && b.id === id) || (kind === 'app' ? (() => { const m = rd().books.find(x => x.id === id); return m ? { kind: 'app', id, title: m.title, author: m.author || '', status: m.finishedAt ? 'finished' : 'reading', format: 'app', unit: 'page', cur: 0, total: bookTotalPages(m), rating: Number(m.rating) || 0, ref: m, lang: m.lang } : null; })() : null); }
function trHighlights(b) {
    if (!b) return [];
    if (b.kind === 'app') return bookNotesSorted(b.id);
    return rd().notes.filter(n => n.src && n.src.type === 'shelf' && n.src.bookId === b.id).sort((x, y) => ((Number(x.src.page) || 0) - (Number(y.src.page) || 0)) || (x.at - y.at));
}
function trIdeas(b) { return b ? cardList().filter(c => c.book && c.book.kind === b.kind && c.book.id === b.id) : []; }
function trPagesOn(key) {
    let n = 0;
    for (const b of shelfList()) if (b.unit !== 'percent' && b.days) n += Number(b.days[key]) || 0;
    for (const m of rd().books) n += bookPagesOn(m, key) || 0;
    return n;
}
function trReviewStreak() {
    const log = reviewLog(), today = trToday();
    let k = (Number(log[today]) || 0) > 0 ? today : addDaysToKey(today, -1), n = 0;
    while ((Number(log[k]) || 0) > 0 && n < 3650) { n++; k = addDaysToKey(k, -1); }
    return n;
}
function trDueCards() {
    const today = trToday();
    // Overdue first, then the ones due today, then new ones (oldest first).
    return Core.srsDueCards(rd(), today).sort((a, b) => ((a.reps ? 0 : 1) - (b.reps ? 0 : 1)) || String(a.due || '').localeCompare(String(b.due || '')) || ((a.at || 0) - (b.at || 0)));
}

// ---------- Tracker page ----------
function renderTracker() {
    const el = $r('tracker-body'); if (!el) return;
    const today = trToday(), due = trDueCards(), all = cardList().filter(c => !c.suspended);
    const books = trBooks(), yr = new Date().getFullYear();
    const finYr = books.filter(b => b.status === 'finished' && b.finishedAt && new Date(b.finishedAt).getFullYear() === yr);
    const goal = Number((rd().yearGoal || {})[yr]) || 0;
    let week = 0; for (let i = 0; i < 7; i++) week += trPagesOn(addDaysToKey(today, -i));
    const streak = trReviewStreak();
    const later = all.filter(c => c.due && c.due > today).map(c => c.due).sort();
    const nextKey = later[0], nextN = nextKey ? later.filter(k => k === nextKey).length : 0;
    const nextTxt = nextKey ? (Core.daysBetweenKeys(today, nextKey) === 1 ? 'tomorrow' : trFmtDate(new Date(nextKey + 'T12:00:00').getTime())) : '';
    const pc = $r('rview-tracker-count'); if (pc) pc.innerText = due.length || '';

    const review = `<div class="card tr-review ${due.length ? 'due' : ''}">
        <div class="tr-rev-main"><span class="tr-brain" aria-hidden="true">🧠</span>
            <div class="tr-rev-txt"><b>${due.length ? `${due.length} key idea${due.length === 1 ? '' : 's'} to review` : all.length ? 'All caught up' : 'Remember what you read'}</b>
            <small>${all.length ? `${all.length} idea${all.length === 1 ? '' : 's'} saved${streak ? ` · 🔥 ${streak} day${streak === 1 ? '' : 's'}` : ''}${!due.length && nextTxt ? ` · next: ${nextTxt} (${nextN})` : ''}` : 'Save the ideas worth keeping from each book. Each one comes back just before you would forget it — a minute or two a day.'}</small></div></div>
        ${due.length ? `<button onclick="startReview()">Review now</button>` : `<button class="btn-secondary" onclick="openIdea({})">+ Key idea</button>`}
    </div>`;

    const goalBox = trGoalEdit
        ? `<div class="stat-box tr-goal-edit"><div class="l">Books in ${yr}</div><div class="tr-goal-in"><input type="number" id="tr-goal-in" min="0" max="365" value="${goal || 12}" onkeydown="if(event.key==='Enter') saveYearGoal()"><button class="btn-sm" onclick="saveYearGoal()">Save</button></div></div>`
        : `<button class="stat-box tr-stat-btn" onclick="editYearGoal()" title="Set a goal for the year"><div class="l">Books in ${yr}</div><div class="v">${finYr.length}${goal ? `<small>/${goal}</small>` : ''}</div>${goal ? `<span class="mini-bar"><span style="width:${Math.min(100, Math.round(finYr.length / goal * 100))}%"></span></span>` : `<div class="tr-stat-hint">Set a goal</div>`}</button>`;
    const stats = `<div class="tr-stats">${goalBox}
        <div class="stat-box"><div class="l">Pages · 7 days</div><div class="v">${week.toLocaleString()}</div></div>
        <div class="stat-box"><div class="l">Highlights</div><div class="v">${rd().notes.filter(n => n.src && (n.src.type === 'book' || n.src.type === 'shelf')).length}</div></div></div>`;

    const card = b => {
        const ideas = trIdeas(b).length, hls = trHighlights(b).length;
        const pct = b.total ? Math.min(100, Math.round(b.cur / b.total * 100)) : 0;
        const cover = b.kind === 'app' ? (b.lang === 'ar' ? 'ع' : 'Aa') : TR_FORMAT[b.format].icon;
        let line;
        if (b.status === 'reading') line = b.unit === 'percent' ? `${pct}%` : b.total ? `p. ${b.cur} of ${b.total}` : b.cur ? `p. ${b.cur}` : 'started';
        else if (b.status === 'finished') line = (b.rating ? '★'.repeat(b.rating) + ' · ' : '') + (b.finishedAt ? 'finished ' + trFmtDate(b.finishedAt, new Date(b.finishedAt).getFullYear() !== yr) : 'finished');
        else if (b.status === 'dropped') line = 'stopped';
        else line = b.kind === 'app' ? 'in your library' : 'on your list';
        const meta = [b.author && escapeHTML(b.author), line, hls ? `🖍 ${hls}` : '', ideas ? `🧠 ${ideas}` : ''].filter(Boolean).join(' · ');
        return `<div class="book-card tr-book ${b.kind === 'app' && b.lang === 'ar' ? 'ar' : ''}"><button class="book-main" onclick="openTrackerBook('${b.kind}','${b.id}')"><span class="book-cover ${b.kind === 'shelf' ? 'emo' : ''}">${cover}</span><span class="book-info"><b dir="auto">${escapeHTML(b.title)}</b><small dir="auto">${meta}</small>${b.status === 'reading' && b.total ? `<span class="mini-bar"><span style="width:${pct}%"></span></span>` : ''}</span></button>
            ${b.status === 'reading' ? (b.kind === 'app' ? `<button class="btn-sm btn-soft" onclick="openBook('${b.id}')">Read</button>` : `<button class="btn-sm btn-soft" onclick="openTrackerBook('shelf','${b.id}', true)">${b.unit === 'percent' ? 'Update' : 'Page'}</button>`) : ''}</div>`;
    };
    const sec = (title, list, extra = '') => list.length ? `<div class="book-sec"><h4>${title} <span class="muted">${list.length}</span></h4>${list.map(card).join('')}${extra}</div>` : '';
    const reading = books.filter(b => b.status === 'reading').sort((a, b) => trLastTouch(b) - trLastTouch(a));
    const want = books.filter(b => b.status === 'want').sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'shelf' ? -1 : 1) || (b.at - a.at));
    const fin = books.filter(b => b.status === 'finished').sort((a, b) => (b.finishedAt || 0) - (a.finishedAt || 0));
    const finShown = trShowAllFinished ? fin : fin.filter(b => b.finishedAt && new Date(b.finishedAt).getFullYear() === yr);
    const dropped = books.filter(b => b.status === 'dropped');
    const finMore = fin.length > finShown.length || trShowAllFinished ? `<button class="book-sec-toggle" onclick="trShowAllFinished=!trShowAllFinished; renderTracker()">${trShowAllFinished ? `▾ Only ${yr}` : `▸ All finished books (${fin.length})`}</button>` : '';

    el.innerHTML = review + stats
        + `<div class="tr-add-row"><button class="btn-sm" onclick="openShelfBook()"><svg class="icon icon-sm"><use href="#i-plus"/></svg>Add a book</button><span class="muted">Paper, Kindle or audio. Books you open here are tracked on their own.</span></div>`
        + (books.length ? '' : `<div class="empty-state">No books yet. Add the book you're reading now — even a paper one — and log your page as you go.</div>`)
        + sec('Reading now', reading)
        + sec('Want to read', want)
        + (finShown.length ? sec(trShowAllFinished ? 'Finished' : `Finished in ${yr}`, finShown, finMore) : finMore ? `<div class="book-sec">${finMore}</div>` : '')
        + (dropped.length ? `<div class="book-sec"><button class="book-sec-toggle" onclick="trShowDropped=!trShowDropped; renderTracker()">${trShowDropped ? '▾' : '▸'} Stopped (${dropped.length})</button>${trShowDropped ? dropped.map(card).join('') : ''}</div>` : '');
}
Object.defineProperty(window, 'trShowAllFinished', { get: () => trShowAllFinished, set: v => { trShowAllFinished = v; } });
Object.defineProperty(window, 'trShowDropped', { get: () => trShowDropped, set: v => { trShowDropped = v; } });
function trLastTouch(b) {
    const d = b.ref.days;
    const keys = d ? Object.keys(d).filter(k => k !== '_stamps').sort() : [];
    return keys.length ? new Date(keys[keys.length - 1] + 'T12:00:00').getTime() : (b.ref.pos && b.ref.pos.at) || b.startedAt || b.at || 0;
}
function editYearGoal() { trGoalEdit = true; renderTracker(); focusSoon('tr-goal-in'); }
function saveYearGoal() {
    const yr = new Date().getFullYear(), v = Math.max(0, Math.min(365, Math.round(Number(($r('tr-goal-in') || {}).value) || 0)));
    const R = rd(); R.yearGoal = Object.assign({}, R.yearGoal || {}); if (v) R.yearGoal[yr] = v; else delete R.yearGoal[yr];
    trGoalEdit = false; saveData(); renderTracker();
    if (v) showToast(`Goal: ${v} book${v === 1 ? '' : 's'} in ${yr}`, '🎯');
}

// ---------- Add / edit a book you track by hand ----------
function openShelfBook(id) {
    const b = id ? shelfList().find(x => x.id === id) : null;
    $r('shelf-id').value = b ? b.id : '';
    $r('shelf-title').value = b ? b.title || '' : '';
    $r('shelf-author').value = b ? b.author || '' : '';
    $r('shelf-format').value = b ? b.format || 'paper' : 'paper';
    $r('shelf-status').value = b ? b.status || 'want' : 'reading';
    $r('shelf-unit').value = b ? (b.unit === 'percent' ? 'percent' : 'page') : 'page';
    $r('shelf-pages').value = b && b.pages ? b.pages : '';
    $r('shelf-lang').value = b ? b.lang || 'en' : 'en';
    $r('shelf-modal-title').innerText = b ? 'Edit book' : 'Add a book';
    $r('shelf-delete').style.display = b ? '' : 'none';
    shelfUnitChanged();
    openModal('shelf-modal'); if (!b) focusSoon('shelf-title');
}
function shelfFormatChanged() { if (!$r('shelf-id').value) { $r('shelf-unit').value = $r('shelf-format').value === 'audio' ? 'percent' : 'page'; shelfUnitChanged(); } }
function shelfUnitChanged() { const pct = $r('shelf-unit').value === 'percent'; $r('shelf-pages-wrap').style.display = pct ? 'none' : ''; }
function saveShelfBook() {
    const title = $r('shelf-title').value.trim(); if (!title) { alert('Type the book’s title.'); return; }
    const id = $r('shelf-id').value, list = shelfList();
    const f = { title, author: $r('shelf-author').value.trim(), format: $r('shelf-format').value, unit: $r('shelf-unit').value === 'percent' ? 'percent' : 'page', lang: $r('shelf-lang').value };
    const pages = Math.max(0, Math.round(Number($r('shelf-pages').value) || 0));
    if (f.unit === 'page') f.pages = pages || 0;
    const status = $r('shelf-status').value;
    let b = id ? list.find(x => x.id === id) : null;
    if (b) Object.assign(b, f);
    else { b = Object.assign({ id: trNewId('sb'), at: Date.now(), page: 0, days: {} }, f); list.unshift(b); }
    trSetStatus(b, status, true);
    closeModal('shelf-modal'); saveData(); renderTracker();
    if (trOpen && trOpen.kind === 'shelf' && trOpen.id === b.id) renderTrackerBook();
    showToast(id ? 'Book updated' : `Added "${title}"`, TR_FORMAT[b.format].icon);
}
function trSetStatus(b, status, quiet) {
    if (!TR_STATUS[status] || b.status === status) { if (!b.status) b.status = status || 'want'; return; }
    b.status = status;
    if (status === 'reading' && !b.startedAt) b.startedAt = Date.now();
    if (status === 'finished') {
        b.finishedAt = Date.now();
        const total = b.unit === 'percent' ? 100 : Number(b.pages) || 0;
        if (total) b.page = total; // jump to the end without counting the skipped pages as read today
    } else delete b.finishedAt;
    if (!quiet && status === 'finished') showToast('Finished — well done! Now save the 3 ideas you want to keep.', '🎉');
}
function deleteShelfBook() {
    const id = $r('shelf-id').value, b = shelfList().find(x => x.id === id); if (!b) return;
    const hl = rd().notes.filter(n => n.src && n.src.type === 'shelf' && n.src.bookId === id).length, ideas = cardList().filter(c => c.book && c.book.id === id).length;
    showConfirmSheet(`Remove "${b.title}" from your tracker?${hl || ideas ? ` Its ${hl} highlight${hl === 1 ? '' : 's'} and ${ideas} key idea${ideas === 1 ? '' : 's'} stay (in Notes and Review).` : ''}`, { title: 'Remove book', icon: '📕', okText: 'Remove', danger: true }).then(ok => {
        if (!ok) return;
        rd().shelf = shelfList().filter(x => x.id !== id);
        closeModal('shelf-modal'); closeModal('tr-book-modal'); trOpen = null; saveData(); renderRead();
    });
}
// Record progress: the pages gained today count toward "Pages · 7 days" and your pace.
function trLogPage(b, page) {
    const total = b.unit === 'percent' ? 100 : Number(b.pages) || 0;
    page = Math.max(0, Math.round(Number(page) || 0)); if (total) page = Math.min(total, page);
    const prev = Number(b.page) || 0, k = trToday();
    b.days = Object.assign({}, b.days || {});
    if (page > prev) b.days[k] = (Number(b.days[k]) || 0) + (page - prev);
    b.page = page;
    return page - prev;
}

// ---------- Book sheet: progress, rating, highlights, key ideas ----------
function openTrackerBook(kind, id, focusPage) {
    trOpen = { kind, id };
    renderTrackerBook();
    openModal('tr-book-modal');
    if (focusPage) focusSoon('tr-page-in');
}
function renderTrackerBook() {
    const box = $r('tr-book-body'); if (!box || !trOpen) return;
    const b = trFind(trOpen.kind, trOpen.id);
    if (!b) { closeModal('tr-book-modal'); return; }
    const hls = trHighlights(b), ideas = trIdeas(b), today = trToday();
    $r('tr-book-title').innerText = b.title;
    const pct = b.total ? Math.min(100, Math.round(b.cur / b.total * 100)) : 0;
    let html = `<div class="tr-sub" dir="auto">${[b.author && escapeHTML(b.author), b.kind === 'app' ? 'In your library' : TR_FORMAT[b.format].name].filter(Boolean).join(' · ')}
        ${b.kind === 'shelf' ? `<button class="link-btn" onclick="openShelfBook('${b.id}')">Edit</button>` : `<button class="link-btn" onclick="closeModal('tr-book-modal'); openBook('${b.id}')">Open book</button>`}</div>`;
    if (b.kind === 'shelf') {
        html += `<div class="seg-toggle tr-status">${Object.entries(TR_STATUS).map(([k, v]) => `<button class="${b.status === k ? 'active' : ''}" onclick="setShelfStatus('${b.id}','${k}')">${v}</button>`).join('')}</div>`;
        if (b.status === 'reading' || b.status === 'dropped') {
            const read = Number((b.ref.days || {})[today]) || 0;
            let sum = 0; for (let i = 0; i < 7; i++) sum += Number((b.ref.days || {})[addDaysToKey(today, -i)]) || 0;
            const left = b.total ? b.total - b.cur : 0, avg = sum / 7;
            const pace = avg > 0 && left > 0 ? trFmtDate(Date.now() + Math.ceil(left / avg) * 864e5) : '';
            html += `<div class="tr-progress"><label class="tr-page">${b.unit === 'percent' ? 'Progress' : 'I’m on page'} <input type="number" id="tr-page-in" inputmode="numeric" min="0" ${b.total ? `max="${b.total}"` : ''} value="${b.cur || ''}" placeholder="0" onkeydown="if(event.key==='Enter') saveShelfPage('${b.id}')">${b.unit === 'percent' ? '%' : b.total ? `of ${b.total}` : ''}</label><button class="btn-sm" onclick="saveShelfPage('${b.id}')">Save</button></div>
                ${b.total ? `<span class="mini-bar"><span style="width:${pct}%"></span></span>` : ''}
                <div class="field-hint">${read ? `${read} ${b.unit === 'percent' ? '%' : 'pages'} today · ` : ''}${pace ? `at your pace you’ll finish by <b>${pace}</b>` : b.unit === 'page' && !b.total ? 'Add the number of pages (Edit) to see your pace.' : 'Log your page after each sitting to see your pace.'}</div>`;
        }
    } else {
        html += b.status === 'reading' && b.total ? `<span class="mini-bar"><span style="width:${pct}%"></span></span><div class="field-hint">Page ${b.cur} of ${b.total} — your place updates as you read here.</div>` : '';
    }
    if (b.status === 'finished') html += `<div class="tr-rate"><span class="muted">Your rating</span>${[1, 2, 3, 4, 5].map(i => `<button class="${i <= b.rating ? 'on' : ''}" onclick="rateTrackerBook(${i})" aria-label="${i} star${i === 1 ? '' : 's'}">★</button>`).join('')}</div>`;

    // Key ideas
    html += `<div class="tr-h"><h3>🧠 Key ideas <span class="muted">${ideas.length}</span></h3><button class="btn-sm btn-soft" onclick="openIdea({ book: ${trJs({ kind: b.kind, id: b.id })} })">+ Add</button></div>`;
    html += ideas.length ? ideas.map(c => `<button class="tr-idea" onclick="openIdea({ id: '${c.id}' })"><span dir="auto">${escapeHTML(c.q || c.quote)}</span><small>${c.suspended ? 'paused' : !c.due || c.due <= today ? 'due now' : 'next in ' + Core.srsIvlLabel(Core.daysBetweenKeys(today, c.due))}</small></button>`).join('')
        : `<div class="field-hint">${b.status === 'finished' ? 'What are the 3 ideas from this book you never want to forget? Write each one in your own words, or as a question to test yourself.' : 'Write an idea in your own words, or turn a highlight into one with 🧠. It comes back for review just before you’d forget it.'}</div>`;

    // Highlights
    html += `<div class="tr-h"><h3>🖍 Highlights <span class="muted">${hls.length}</span></h3>${b.kind === 'shelf' ? `<button class="btn-sm btn-soft" onclick="openShelfHighlight({ bookId: '${b.id}' })">+ Add</button>` : ''}</div>`;
    const ideaFor = new Set(cardList().map(c => c.noteId).filter(Boolean));
    html += hls.length ? hls.map(n => `<div class="note-card tr-hl"><blockquote class="note-quote" dir="auto">${escapeHTML(n.quote)}</blockquote>${n.note ? `<div class="note-text" dir="auto">${escapeHTML(n.note)}</div>` : ''}
        <div class="note-foot"><span class="tr-hl-where">${n.src.type === 'shelf' ? (n.src.page ? 'p. ' + escapeHTML(String(n.src.page)) : '') : escapeHTML(String(n.label || '').replace(b.title, '').replace(/^\s*[·—-]\s*/, ''))}</span>
        <button class="btn-icon ${ideaFor.has(n.id) ? 'on' : ''}" onclick="openIdea({ noteId: '${n.id}' })" title="${ideaFor.has(n.id) ? 'Key idea saved — edit it' : 'Make it a key idea to review'}" aria-label="Key idea">🧠</button>
        <button class="btn-icon" onclick="${n.src.type === 'shelf' ? `openShelfHighlight({ id: '${n.id}' })` : `openReadNote({ id: '${n.id}' })`}" title="Edit" aria-label="Edit">✏️</button></div></div>`).join('')
        : `<div class="field-hint">${b.kind === 'shelf' ? 'Type a passage you marked, or take a photo of the page and keep just the lines you want.' : 'Highlight while reading this book (long-press a sentence) and it shows up here.'}</div>`;
    if (hls.length) html += `<div class="tr-foot-actions"><button class="btn-sm btn-secondary" onclick="copyTrackerHighlights()">Copy all highlights</button>${b.kind === 'app' ? `<button class="btn-sm btn-secondary" onclick="closeModal('tr-book-modal'); openBookExport('${b.id}')">Export…</button>` : ''}</div>`;
    if (b.kind === 'app') html += `<div class="tr-foot-actions"><button class="link-btn muted" onclick="hideFromTracker('${b.id}')">Don’t show this book in the tracker</button></div>`;
    box.innerHTML = html;
}
function setShelfStatus(id, status) {
    const b = shelfList().find(x => x.id === id); if (!b) return;
    trSetStatus(b, status); saveData(); renderTrackerBook(); renderTracker();
}
function saveShelfPage(id) {
    const b = shelfList().find(x => x.id === id); if (!b) return;
    const raw = ($r('tr-page-in') || {}).value; if (raw === '' || raw == null) return;
    const gained = trLogPage(b, raw);
    if (b.status !== 'reading') { b.status = 'reading'; if (!b.startedAt) b.startedAt = Date.now(); }
    const total = b.unit === 'percent' ? 100 : Number(b.pages) || 0;
    saveData(); renderTrackerBook(); renderTracker();
    if (total && b.page >= total) {
        showConfirmSheet(`You’re on the last ${b.unit === 'percent' ? 'percent' : 'page'} of "${b.title}". Mark it finished?`, { title: 'Finished?', icon: '🎉', okText: 'Mark finished', cancelText: 'Not yet' }).then(ok => { if (ok) setShelfStatus(id, 'finished'); });
    } else showToast(gained > 0 ? `+${gained} ${b.unit === 'percent' ? '%' : gained === 1 ? 'page' : 'pages'} today` : 'Saved', '📖');
}
function rateTrackerBook(n) {
    const b = trOpen && trFind(trOpen.kind, trOpen.id); if (!b) return;
    b.ref.rating = b.rating === n ? 0 : n; saveData(); renderTrackerBook(); renderTracker();
}
function hideFromTracker(id) {
    const m = rd().books.find(x => x.id === id); if (!m) return;
    m.trHide = true; saveData(); closeModal('tr-book-modal'); renderTracker();
    showToast('Hidden from the tracker. It stays in Books.', '📚');
}
function copyTrackerHighlights() {
    const b = trOpen && trFind(trOpen.kind, trOpen.id); if (!b) return;
    const list = trHighlights(b);
    const where = n => n.src.type === 'shelf' ? (n.src.page ? ` (p. ${n.src.page})` : '') : n.label ? ` (${n.label})` : '';
    copyText(`${b.title}${b.author ? ' — ' + b.author : ''}\nHighlights (${list.length})\n\n` + list.map(n => `• “${String(n.quote).trim()}”${where(n)}${n.note ? `\n   ↳ ${n.note}` : ''}`).join('\n\n'));
}

// ---------- Highlights from paper books (typed in or photographed) ----------
function openShelfHighlight(o) {
    const n = o.id ? rd().notes.find(x => x.id === o.id) : null;
    const bookId = n ? n.src.bookId : o.bookId, b = shelfList().find(x => x.id === bookId);
    $r('shl-id').value = n ? n.id : '';
    $r('shl-book').value = bookId || '';
    $r('shl-quote').value = n ? n.quote : '';
    $r('shl-page').value = n ? (n.src.page || '') : (b && b.page ? b.page : '');
    $r('shl-note').value = n ? n.note || '' : '';
    $r('shl-idea').checked = false;
    $r('shl-idea-row').style.display = n && cardList().some(c => c.noteId === n.id) ? 'none' : '';
    $r('shl-delete').style.display = n ? '' : 'none';
    $r('shl-ocr-lang').value = b && b.lang === 'ar' ? 'ara' : b && b.lang === 'ml' ? 'mal' : 'eng';
    $r('shl-ocr-status').innerText = '';
    $r('shl-book-name').innerText = b ? b.title : '';
    openModal('shelf-hl-modal'); if (!n) focusSoon('shl-quote');
}
async function ocrShelfPhoto(input) {
    const file = input.files && input.files[0]; input.value = ''; if (!file) return;
    const st = $r('shl-ocr-status');
    st.innerText = 'Reading the photo… (the first time downloads the language, about 3–10 MB)';
    try {
        const w = await ocrEngine($r('shl-ocr-lang').value);
        ocrProgressCb = m => { if (m && m.status === 'recognizing text') st.innerText = `Reading the photo… ${Math.round((m.progress || 0) * 100)}%`; };
        const { data } = await w.recognize(file);
        ocrProgressCb = null;
        const text = ocrToParas(data.text).join('\n\n');
        if (!text) { st.innerText = 'No text found. Try a sharper, well-lit photo, held flat.'; return; }
        const q = $r('shl-quote');
        q.value = q.value.trim() ? q.value.trim() + '\n\n' + text : text;
        st.innerText = 'Done. Delete everything except the lines you highlighted.';
        q.focus();
    } catch (e) { ocrProgressCb = null; st.innerText = 'Couldn’t read the photo: ' + (e.message || e); }
}
function saveShelfHighlight() {
    const quote = $r('shl-quote').value.trim(); if (!quote) { alert('Type or photograph the passage first.'); return; }
    const id = $r('shl-id').value, bookId = $r('shl-book').value, b = shelfList().find(x => x.id === bookId);
    const page = $r('shl-page').value.trim(), note = $r('shl-note').value.trim();
    const label = `${b ? b.title : 'Book'}${page ? ' · p. ' + page : ''}`;
    let n = id ? rd().notes.find(x => x.id === id) : null;
    if (n) Object.assign(n, { quote, note, label, src: { type: 'shelf', bookId, page } });
    else { n = { id: 'nt' + Date.now().toString(36), quote, note, src: { type: 'shelf', bookId, page }, label, color: 'yellow', at: Date.now() }; rd().notes.unshift(n); }
    for (const c of cardList()) if (c.noteId === n.id) { c.quote = quote; c.label = label; }
    const makeIdea = $r('shl-idea').checked;
    closeModal('shelf-hl-modal'); saveData(); renderTrackerBook(); renderRead();
    showToast(id ? 'Highlight updated' : 'Highlight saved', '🖍');
    if (makeIdea) openIdea({ noteId: n.id });
}
function deleteShelfHighlight() {
    const id = $r('shl-id').value;
    rd().notes = rd().notes.filter(x => x.id !== id);
    closeModal('shelf-hl-modal'); saveData(); renderTrackerBook(); renderRead();
}

// ---------- Key ideas (review cards) ----------
// o: { id } edit · { noteId } from a highlight/note · { book: {kind,id} } new for a book · {} new on its own
function openIdea(o = {}) {
    let c = o.id ? cardList().find(x => x.id === o.id) : o.noteId ? cardList().find(x => x.noteId === o.noteId) : null;
    const n = c ? (c.noteId && rd().notes.find(x => x.id === c.noteId)) : o.noteId ? rd().notes.find(x => x.id === o.noteId) : null;
    let book = c ? c.book : o.book || null;
    if (!book && n && n.src) book = n.src.type === 'shelf' ? { kind: 'shelf', id: n.src.bookId } : n.src.type === 'book' ? { kind: 'app', id: n.src.bookId } : null;
    const bk = book && trFind(book.kind, book.id);
    const quote = c ? c.quote || '' : n ? n.quote : o.quote || '';
    const label = c ? c.label || '' : n ? n.label || '' : o.label || (bk ? bk.title : '');
    const m = $r('idea-modal');
    m.dataset.state = JSON.stringify({ id: c ? c.id : '', noteId: c ? c.noteId || '' : n ? n.id : '', book: book || null, quote, label, link: c ? c.link || '' : o.link || '' });
    $r('idea-modal-title').innerText = c ? 'Key idea' : 'New key idea';
    $r('idea-quote').innerText = quote; $r('idea-quote').style.display = quote ? '' : 'none';
    $r('idea-src').innerText = label;
    $r('idea-q').value = c ? c.q || '' : '';
    $r('idea-a').value = c ? c.a || '' : n && n.note ? n.note : '';
    $r('idea-paused').checked = !!(c && c.suspended);
    $r('idea-paused-row').style.display = c ? '' : 'none';
    $r('idea-delete').style.display = c ? '' : 'none';
    const today = trToday();
    $r('idea-sched').innerText = c ? (c.suspended ? 'Paused — it won’t come up for review.' : !c.due || c.due <= today ? 'Due for review now.' : `Next review in ${Core.srsIvlLabel(Core.daysBetweenKeys(today, c.due))} (${trFmtDate(new Date(c.due + 'T12:00:00').getTime())})${c.reps ? ` · reviewed ${c.reps} time${c.reps === 1 ? '' : 's'} in a row` : ''}.`) : 'First review: today. Then after 1 day, 3 days, about a week, and longer each time you remember it.';
    openModal('idea-modal'); focusSoon('idea-q');
}
function saveIdea() {
    const m = $r('idea-modal'); let st = {}; try { st = JSON.parse(m.dataset.state || '{}'); } catch (e) { }
    const q = $r('idea-q').value.trim(), a = $r('idea-a').value.trim();
    if (!q && !st.quote) { alert('Write the idea in a sentence (or as a question).'); return; }
    let c = st.id ? cardList().find(x => x.id === st.id) : null;
    if (c) Object.assign(c, { q, a, suspended: $r('idea-paused').checked || undefined });
    else {
        c = { id: trNewId('kc'), q, a, quote: st.quote || '', label: st.label || '', book: st.book || null, noteId: st.noteId || '', link: st.link || undefined, at: Date.now(), due: trToday(), ivl: 0, reps: 0, ease: 2.5, lapses: 0 };
        cardList().unshift(c);
    }
    if (!c.suspended) delete c.suspended;
    closeModal('idea-modal'); saveData(); renderTracker(); renderTrackerBook(); if (!isReaderOpen()) renderReadNotes();
    showToast(st.id ? 'Key idea updated' : 'Key idea saved — first review today', '🧠');
}
function deleteIdea() {
    const m = $r('idea-modal'); let st = {}; try { st = JSON.parse(m.dataset.state || '{}'); } catch (e) { }
    if (!st.id) return;
    rd().cards = cardList().filter(x => x.id !== st.id);
    closeModal('idea-modal'); saveData(); renderTracker(); renderTrackerBook();
    if (rvState) { rvState.queue = rvState.queue.filter(x => x !== st.id); renderReview(); }
}

// ---------- Review session ----------
function startReview() {
    const due = trDueCards();
    if (!due.length) { showToast('Nothing to review right now', '🧠'); return; }
    rvState = { queue: due.map(c => c.id), pos: 0, shown: false, done: 0, again: 0, total: due.length };
    renderReview(); openModal('review-modal');
}
function rvCard() { return rvState && cardList().find(c => c.id === rvState.queue[rvState.pos]); }
function renderReview() {
    const box = $r('review-body'); if (!box || !rvState) return;
    while (rvState.pos < rvState.queue.length && !rvCard()) rvState.queue.splice(rvState.pos, 1);
    const c = rvCard();
    if (!c) {
        const today = trToday(), later = cardList().filter(x => !x.suspended && x.due && x.due > today).map(x => x.due).sort();
        const nk = later[0], nn = nk ? later.filter(k => k === nk).length : 0;
        box.innerHTML = `<div class="rv-done"><div class="rv-done-ico">🎉</div><h3>Done for today</h3>
            <p>${rvState.done} review${rvState.done === 1 ? '' : 's'}${trReviewStreak() > 1 ? ` · 🔥 ${trReviewStreak()} days in a row` : ''}</p>
            ${nk ? `<p class="muted">Next: ${Core.daysBetweenKeys(today, nk) === 1 ? 'tomorrow' : trFmtDate(new Date(nk + 'T12:00:00').getTime())} — ${nn} idea${nn === 1 ? '' : 's'}</p>` : ''}
            <button onclick="closeReview()">Close</button></div>`;
        return;
    }
    const left = rvState.queue.length - rvState.pos, today = trToday();
    const front = c.q || c.quote, hasBack = !!(c.q ? (c.a || c.quote) : c.a);
    const prev = g => Core.srsIvlLabel(Core.srsNext(c, g, today).ivl);
    box.innerHTML = `<div class="rv-top"><span class="muted">${left} left</span><span class="mini-bar"><span style="width:${Math.round(rvState.done / Math.max(1, rvState.done + left) * 100)}%"></span></span>
            <button class="btn-icon" onclick="openIdea({ id: '${c.id}' })" title="Edit this idea" aria-label="Edit">✏️</button></div>
        <div class="rv-card">
            ${c.label ? `<div class="rv-src" dir="auto">${escapeHTML(c.label)}</div>` : ''}
            <div class="rv-front ${c.q ? '' : 'quote'}" dir="auto">${escapeHTML(front)}</div>
            ${!c.reps ? `<div class="rv-new">New</div>` : ''}
            ${rvState.shown ? `<div class="rv-back">${hasBack ? `${c.a ? `<div class="rv-a" dir="auto">${escapeHTML(c.a)}</div>` : ''}${c.q && c.quote ? `<blockquote class="note-quote" dir="auto">${escapeHTML(c.quote)}</blockquote>` : ''}` : `<div class="muted">Did you remember the idea and why it matters?</div>`}</div>` : ''}
        </div>
        ${rvState.shown
            ? `<div class="rv-grades"><button class="g1" onclick="gradeReview(1)">Again<small>${prev(1)}</small></button><button class="g2" onclick="gradeReview(2)">Hard<small>${prev(2)}</small></button><button class="g3" onclick="gradeReview(3)">Good<small>${prev(3)}</small></button><button class="g4" onclick="gradeReview(4)">Easy<small>${prev(4)}</small></button></div>`
            : `<button class="rv-show" onclick="rvReveal()">${c.q ? 'Show answer' : 'Show my note'}</button><div class="field-hint rv-tip">Try to recall it first — in your own words — then check.</div>`}`;
}
function rvReveal() { if (rvState) { rvState.shown = true; renderReview(); } }
function gradeReview(g) {
    const c = rvCard(); if (!c) return;
    const today = trToday();
    Object.assign(c, Core.srsNext(c, g, today), { last: Date.now() });
    const log = reviewLog(); log[today] = (Number(log[today]) || 0) + 1;
    rvState.done++; rvState.shown = false;
    if (g === 1) rvState.queue.push(c.id); // once more before you finish
    rvState.pos++;
    saveData(); renderReview();
}
function closeReview() { closeModal('review-modal'); rvState = null; renderTracker(); }
document.addEventListener('keydown', e => {
    const m = $r('review-modal'); if (!rvState || !m || m.style.display !== 'flex') return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '')) return;
    const idea = $r('idea-modal'); if (idea && idea.style.display === 'flex') return;
    if ((e.key === ' ' || e.key === 'Enter') && !rvState.shown && rvCard()) { e.preventDefault(); rvReveal(); }
    else if (rvState.shown && /^[1-4]$/.test(e.key)) { e.preventDefault(); gradeReview(Number(e.key)); }
    else if (e.key === 'Escape') closeReview();
});

Object.assign(window, { renderTracker, editYearGoal, saveYearGoal, openShelfBook, shelfFormatChanged, shelfUnitChanged, saveShelfBook, deleteShelfBook, openTrackerBook, setShelfStatus, saveShelfPage, rateTrackerBook, hideFromTracker, copyTrackerHighlights, openShelfHighlight, ocrShelfPhoto, saveShelfHighlight, deleteShelfHighlight, openIdea, saveIdea, deleteIdea, startReview, rvReveal, gradeReview, closeReview });

// ==========================================
// THIS WEEK (Read → This week): the week's significant analysis on world politics & geopolitics,
// the economy (India & world) and tech/IT (India & world). Data from /api/world (fetched server-side,
// kept in Firestore per week). Only headlines, short intros and links — the articles open on their sites.
// Read marks sync in readerData.wread { itemId: time }.
// ==========================================
import { weekKeyOf as wWeekKeyOf, shiftWeek as wShiftWeek } from './lib/world.js';
let wkWeek = null, wkData = null, wkLoading = false, wkError = '', wkShowAll = false, wkShowSources = false;
const WK_CACHE = 'hisab_wk_';
function wkRead() { const R = rd(); if (!R.wread || typeof R.wread !== 'object' || Array.isArray(R.wread)) R.wread = {}; return R.wread; }
function wkFmtRange(wk) {
    const a = new Date(wk + 'T12:00:00Z'), b = new Date(wk + 'T12:00:00Z'); b.setUTCDate(b.getUTCDate() + 6);
    const o = { timeZone: 'UTC' };
    const ma = a.toLocaleDateString('en-GB', { ...o, month: 'short' }), mb = b.toLocaleDateString('en-GB', { ...o, month: 'short' });
    return ma === mb ? `${a.getUTCDate()}–${b.getUTCDate()} ${mb}` : `${a.getUTCDate()} ${ma} – ${b.getUTCDate()} ${mb}`;
}
function wkAgo(ms) {
    if (!ms) return '';
    const m = Math.round((Date.now() - ms) / 60000);
    if (m < 2) return 'just now'; if (m < 60) return m + ' min ago';
    const h = Math.round(m / 60); if (h < 24) return h + ' h ago';
    return new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}
function wkSaveCache(d) { try { localStorage.setItem(WK_CACHE + d.week, JSON.stringify(d)); const ks = Object.keys(localStorage).filter(k => k.startsWith(WK_CACHE)).sort(); ks.slice(0, Math.max(0, ks.length - 6)).forEach(k => localStorage.removeItem(k)); } catch (e) { } }
function wkLoadCache(w) { try { return JSON.parse(localStorage.getItem(WK_CACHE + w) || 'null'); } catch (e) { return null; } }

function renderWorld() {
    const thisWeek = wWeekKeyOf(Date.now());
    if (!wkWeek) wkWeek = thisWeek;
    if (!wkData || wkData.week !== wkWeek) { wkData = wkLoadCache(wkWeek); }
    drawWorld();
    const fresh = wkData && wkData.loadedAt && Date.now() - wkData.loadedAt < 20 * 60e3;
    if (!fresh && !wkLoading) loadWorld(false);
}
async function loadWorld(force) {
    const el = $r('world-body'); if (!el) return;
    if (!currentUser) { wkError = 'signin'; drawWorld(); return; }
    wkLoading = true; wkError = ''; drawWorld();
    const week = wkWeek;
    try {
        const url = `/api/world?week=${encodeURIComponent(week)}${force ? '&refresh=1' : ''}`;
        let r = await fetch(url, { headers: { Authorization: 'Bearer ' + await currentUser.getIdToken() } });
        // A cached token can be rejected (phone asleep, clock drift): get a brand-new one and try once more.
        if (r.status === 401) r = await fetch(url, { headers: { Authorization: 'Bearer ' + await currentUser.getIdToken(true) } });
        const j = await r.json().catch(() => ({ ok: false, error: 'HTTP ' + r.status }));
        if (!r.ok || !j.ok) throw new Error(j.error || 'HTTP ' + r.status);
        j.loadedAt = Date.now();
        if (week === wkWeek) wkData = j;
        wkSaveCache(j);
    } catch (e) { if (week === wkWeek) wkError = e.message || String(e); }
    wkLoading = false;
    if (week === wkWeek) drawWorld();
}
function wkStoryHtml(s, compact) {
    const read = wkRead(), isRead = !!read[s.lead.id];
    const dt = new Date(s.lead.at).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
    const also = s.also.length ? `<div class="ws-also">Also analysed by ${s.also.map(a => `<a href="${escapeHTML(a.link)}" target="_blank" rel="noopener" onclick="markWorldRead('${s.lead.id}', true)" title="${escapeHTML(a.title)}">${escapeHTML(a.srcName)}</a>`).join(', ')}</div>` : '';
    return `<article class="ws-card ${isRead ? 'read' : ''} ${compact ? 'compact' : ''}">
        <div class="ws-meta"><span>${escapeHTML(s.lead.srcName)}</span><span>· ${dt}</span>${s.sources > 1 ? `<span class="ws-multi">${s.sources} sources</span>` : ''}${isRead ? '<span class="ws-done">✓ read</span>' : ''}</div>
        <a class="ws-title" href="${escapeHTML(s.lead.link)}" target="_blank" rel="noopener" onclick="markWorldRead('${s.lead.id}', true)">${escapeHTML(s.lead.title)}</a>
        ${!compact && s.lead.intro ? `<p class="ws-intro">${escapeHTML(s.lead.intro)}</p>` : ''}
        ${s.ai && s.ai.why && !compact ? `<div class="ws-why"><b>Why it matters:</b> ${escapeHTML(s.ai.why)}</div>` : ''}
        ${compact ? '' : also}
        <div class="ws-actions">
            <button class="btn-sm btn-soft" onclick="explainWorld('${s.key}')">🧠 Explain the concepts</button>
            <button class="btn-sm btn-secondary" onclick="markWorldRead('${s.lead.id}')">${isRead ? 'Mark unread' : '✓ Read'}</button>
            ${compact ? '' : `<button class="btn-icon" onclick="saveWorldIdea('${s.key}')" title="Save a key idea to review" aria-label="Save a key idea">💡</button>`}
        </div></article>`;
}
function drawWorld() {
    const el = $r('world-body'); if (!el) return;
    const thisWeek = wWeekKeyOf(Date.now()), d = wkData && wkData.week === wkWeek ? wkData : null;
    const isThis = wkWeek === thisWeek;
    let html = `<div class="wk-nav"><button class="btn-icon" onclick="shiftWorldWeek(-1)" aria-label="Previous week">‹</button>
        <div class="wk-label"><b>${isThis ? 'This week' : wkWeek === wShiftWeek(thisWeek, -1) ? 'Last week' : 'Week of'}</b><small>${wkFmtRange(wkWeek)}</small></div>
        <button class="btn-icon" onclick="shiftWorldWeek(1)" aria-label="Next week" ${isThis ? 'disabled' : ''}>›</button></div>`;
    const status = wkLoading ? 'Checking for new articles…' : d ? `Updated ${wkAgo(d.fetchedAt || d.loadedAt)}` : '';
    html += `<div class="wk-status"><span>${status}</span>${!wkLoading && currentUser ? `<button class="link-btn" onclick="loadWorld(true)">Refresh</button>` : ''}</div>`;
    if (wkError === 'signin' && !d) {
        html += `<div class="empty-state">Sign in with Google (top of the app) to load the week’s analysis. It’s gathered on the server from several free sources.</div>`;
        el.innerHTML = html; return;
    }
    if (wkError === 'signin') html += `<div class="field-hint wk-err">Sign in with Google to get new articles — showing what was saved.</div>`;
    else if (wkError) html += `<div class="field-hint wk-err">Couldn’t update: ${escapeHTML(wkError)}${d ? ' — showing what was saved.' : ''}</div>`;
    if (!d) { el.innerHTML = html + (wkLoading ? `<div class="wk-skel"></div><div class="wk-skel"></div>` : ''); return; }

    const byId = new Map(d.stories.map(s => [s.key, s]));
    window.__wkStories = byId;
    const sig = d.stories.filter(s => s.sig), rest = d.stories.filter(s => !s.sig);
    const lanes = d.lanes || [];
    const unread = sig.filter(s => !wkRead()[s.lead.id]).length;
    html += `<div class="wk-summary">${sig.length ? `<b>${sig.length} important stor${sig.length === 1 ? 'y' : 'ies'}</b>${unread && unread < sig.length ? ` · ${unread} unread` : unread === 0 ? ' · all read ✓' : ''}` : `<b>${isThis ? 'Nothing major yet this week' : 'A quiet week'}</b>`}<span class="muted"> · picked ${d.aiOn ? 'by Gemini' : 'by how many sources analyse each story'} from ${d.total} analysis piece${d.total === 1 ? '' : 's'}</span></div>`;
    if (sig.length) {
        for (const ln of lanes) {
            const list = sig.filter(s => s.lane === ln.id); if (!list.length) continue;
            html += `<section class="wk-lane"><h4>${ln.icon} ${escapeHTML(ln.name)} <span class="muted">${list.length}</span></h4>${list.map(s => wkStoryHtml(s)).join('')}</section>`;
        }
    } else if (!rest.length) {
        html += `<div class="empty-state">${wkLoading ? 'Loading…' : 'No analysis pieces saved for this week yet.'}</div>`;
    }
    if (rest.length) {
        html += `<button class="book-sec-toggle wk-more" onclick="wkShowAll=!wkShowAll; drawWorld()">${wkShowAll ? '▾ Hide' : '▸ Show all'} other pieces (${rest.length})</button>`;
        if (wkShowAll) for (const ln of lanes) {
            const list = rest.filter(s => s.lane === ln.id); if (!list.length) continue;
            html += `<section class="wk-lane rest"><h4>${ln.icon} ${escapeHTML(ln.name)} <span class="muted">${list.length}</span></h4>${list.map(s => wkStoryHtml(s, true)).join('')}</section>`;
        }
    }
    const bad = Object.entries(d.feeds || {}).filter(([, v]) => v && v.ok === false).map(([k]) => ((d.sources || []).find(s => s.id === k) || {}).name || k);
    html += `<div class="wk-foot"><button class="link-btn" onclick="wkShowSources=!wkShowSources; drawWorld()">Sources ${wkShowSources ? '▾' : '▸'}</button>${bad.length ? `<span class="muted"> · couldn’t update: ${escapeHTML(bad.join(', '))}</span>` : ''}${d.aiError ? `<span class="muted"> · Gemini: ${escapeHTML(d.aiError)}</span>` : ''}
        ${wkShowSources ? `<ul class="wk-src">${(d.sources || []).map(s => { const f = (d.feeds || {})[s.id]; return `<li><b>${escapeHTML(s.name)}</b>${s.note ? ` <span class="muted">(${escapeHTML(s.note)})</span>` : ''} — ${!f ? 'not checked yet' : f.ok ? `ok · ${f.n} piece${f.n === 1 ? '' : 's'} on the topics` : `couldn’t update (${escapeHTML(f.error || 'error')})`}</li>`; }).join('')}</ul>
        <div class="field-hint">India is left out of “World politics” because The Hindu editorials cover it. Economy and tech include India.${d.aiOn ? '' : ' Tip: add a free Gemini key on the server (GEMINI_API_KEY) and Gemini picks the important stories and says why each matters.'}</div>` : ''}</div>`;
    el.innerHTML = html;
    const pc = $r('rview-world-count'); if (pc) pc.innerText = isThis && unread ? unread : '';
}
function shiftWorldWeek(n) {
    const thisWeek = wWeekKeyOf(Date.now()), next = wShiftWeek(wkWeek || thisWeek, n);
    if (next > thisWeek) return;
    wkWeek = next; wkShowAll = false; wkError = ''; wkData = wkLoadCache(wkWeek); drawWorld();
    if (!wkData || Date.now() - (wkData.loadedAt || 0) > 20 * 60e3) loadWorld(false);
}
function markWorldRead(id, onlyMark) {
    const r = wkRead();
    if (r[id] && !onlyMark) delete r[id]; else r[id] = Date.now();
    saveData(); setTimeout(drawWorld, onlyMark ? 400 : 0);
}
// Open Gemini (or the AI picked in the reader's Ask settings) with a deep "teach me the concepts" prompt.
function worldExplainPrompt(s) {
    const also = s.also.length ? `\nAlso analysed by: ${s.also.map(a => `${a.srcName} — "${a.title}"`).join('; ')}` : '';
    return `I want to understand this analysis article in depth.

Title: ${s.lead.title}
Source: ${s.lead.srcName}
Link: ${s.lead.link}
Intro: ${s.lead.intro || '(none)'}${also}

Please (read the article at the link if you can):
1. List every key term, concept, institution, treaty or theory I need to understand it.
2. Explain each one in depth: what it is, how it works, its history and background, and exactly how it applies in this story. Use simple English and a concrete example for each.
3. Explain the bigger picture: who the main actors are, what each one wants, the causes, and what is at stake.
4. The India angle: how this affects India — its economy, foreign policy, security or tech sector.
5. Different viewpoints: how the main sides or schools of thought see this.
6. End with a short glossary and 3 questions to test my understanding.`;
}
function explainWorld(key) {
    const s = window.__wkStories && window.__wkStories.get(key); if (!s) return;
    const p = worldExplainPrompt(s), k = aiSite();
    try { navigator.clipboard && navigator.clipboard.writeText(p).catch(() => { }); } catch (e) { }
    window.open(AI_SITES[k === 'skill' ? 'gemini' : k].url(p), '_blank', 'noopener');
    showToast(`Opening ${k === 'skill' ? 'Gemini' : AI_SITES[k].name}. The question is also copied — paste it if the box is empty.`, '🧠');
}
function saveWorldIdea(key) {
    const s = window.__wkStories && window.__wkStories.get(key); if (!s) return;
    openIdea({ quote: s.lead.title, label: `${s.lead.srcName} · ${new Date(s.lead.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`, link: s.lead.link });
}
Object.defineProperty(window, 'wkShowAll', { get: () => wkShowAll, set: v => { wkShowAll = v; } });
Object.defineProperty(window, 'wkShowSources', { get: () => wkShowSources, set: v => { wkShowSources = v; } });
Object.assign(window, { renderWorld, loadWorld, drawWorld, shiftWorldWeek, markWorldRead, explainWorld, saveWorldIdea });

// ==========================================
// PLAY: a daily news crossword (from /api/crossword) and a daily Sudoku (made on the device).
// Results sync in readerData.play: 's:DATE' Sudoku, 'c:DATE' crossword, 'r:DATE' Sunday recap,
// 'm:DATE:ANSWER' clues to review (revealed answers). Work in progress stays on this device.
// ==========================================

function playToday() { return CW.dateKeyInTz(Date.now()); }
function playRec() { const R = rd(); if (!R.play || typeof R.play !== 'object' || Array.isArray(R.play)) R.play = {}; return R.play; }
function playFmtTime(s) { s = Math.max(0, Math.round(s || 0)); const m = Math.floor(s / 60); return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}:${String(s % 60).padStart(2, '0')}`; }
function playLeftToday() { const rec = playRec(), d = playToday(); return ['s', 'c', 't'].filter(g => !rec[g + ':' + d]?.done).length; }
function playReviewItems() { return Object.entries(playRec()).filter(([k, v]) => k.startsWith('m:') && v && !v.gone).map(([k, v]) => ({ key: k, ...v })).sort((a, b) => (b.at || 0) - (a.at || 0)); }

function setPlayView(v) {
    if (!['crossword', 'sudoku', 'tf', 'quiz', 'stats', 'review'].includes(v)) v = 'crossword';
    playView = v; localStorage.setItem('hisab_play_view', v);
    document.querySelectorAll('#play-view-pills .filter-pill').forEach(b => b.classList.toggle('active', b.dataset.pview === v));
    document.querySelectorAll('.play-view').forEach(x => x.classList.toggle('active', x.dataset.pview === v));
    renderPlay();
}
function playActive() { return document.getElementById('tab-play')?.classList.contains('active'); }
function renderPlay() {
    playCheckBadges(false);
    renderPlayStreaks();
    const rc = document.getElementById('pview-review-count'); if (rc) rc.innerText = playReviewItems().length || '';
    document.getElementById('tab-play')?.setAttribute('data-pview', playView);
    if (playView === 'sudoku') renderSudoku();
    else if (playView === 'review') renderPlayReview();
    else if (playView === 'stats') renderPlayStats();
    else if (playView === 'quiz') { if (currentUser && (!cwData || Date.now() - cwFetchedAt > 120e3) && !cwLoading) loadCrossword(); renderBigQuiz(); }
    else if (playView === 'tf') { if (currentUser && (!cwData || Date.now() - cwFetchedAt > 120e3) && !cwLoading) loadCrossword(); renderTrueFalse(); }
    else if (cwData && currentUser && Date.now() - cwFetchedAt > 120e3) loadCrossword();
    else renderCrossword();
    startPlayTimer();
}
function updatePlayBadges() {
    const rec = playRec(), d = playToday();
    const c = rec['c:' + d], s = rec['s:' + d], t = rec['t:' + d];
    const sub = `Crossword ${c?.done ? '✓' : 'to do'} · Sudoku ${s?.done ? '✓' : 'to do'} · True or False ${t?.done ? '✓' : 'to do'}`;
    const lv = mindLevel(playTotalPts());
    const el = document.getElementById('tile-play-sub'); if (el) el.innerText = (c?.done && s?.done && t?.done) ? `All three done today ✓ · ${lv.name}` : sub;
    const dc = document.getElementById('drawer-count-play'); if (dc) dc.innerText = playLeftToday() || '';
}

// Count time only while the game is on screen.
function startPlayTimer() {
    clearInterval(playTimer);
    playTimer = setInterval(() => {
        if (!playActive() || document.hidden) return;
        if (playView === 'sudoku') { const st = sdState(); if (st && !st.done) { st.t = (st.t || 0) + 1; sdSave(st); const el = document.getElementById('sd-time'); if (el) el.innerText = playFmtTime(st.t); } }
        else if (playView === 'crossword' && cwData) { const st = cwState(); if (st && !st.done) { st.t = (st.t || 0) + 1; cwSaveState(st); const el = document.getElementById('cw-time'); if (el) el.innerText = playFmtTime(st.t); } }
    }, 1000);
}

// ---------- Sudoku ----------
function sdPuzzle() { const d = playToday(); if (!sdCache || sdCache.date !== d) sdCache = { date: d, ...Sudoku.dailySudoku(d) }; return sdCache; }
function sdState() {
    const p = sdPuzzle(), key = 'hisab_sd_' + p.date;
    let st = null; try { st = JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { }
    if (!st || !Array.isArray(st.g) || st.g.length !== 81) st = { g: p.puzzle.slice(), n: {}, t: 0, hist: [], hints: 0 };
    if (playRec()['s:' + p.date]?.done && !st.done) { st.done = true; st.g = p.solution.slice(); }
    return st;
}
function sdSave(st) {
    const key = 'hisab_sd_' + sdPuzzle().date;
    try {
        localStorage.setItem(key, JSON.stringify(st));
        Object.keys(localStorage).filter(k => k.startsWith('hisab_sd_') && k !== key).forEach(k => localStorage.removeItem(k));
    } catch (e) { }
}
function renderSudoku() {
    const host = document.getElementById('sd-body'); if (!host) return;
    const p = sdPuzzle(), st = sdState();
    const bad = Sudoku.conflicts(st.g);
    const selV = sdSel >= 0 ? st.g[sdSel] : 0;
    const peers = sdSel >= 0 ? new Set(Sudoku.PEERS[sdSel]) : new Set();
    const counts = Array(10).fill(0); st.g.forEach(v => counts[v]++);
    let cells = '';
    for (let i = 0; i < 81; i++) {
        const v = st.g[i], given = !!p.puzzle[i], r = Math.floor(i / 9), c = i % 9;
        const cls = ['sd-cell', given ? 'given' : 'mine', i === sdSel ? 'sel' : '', peers.has(i) ? 'peer' : '', v && v === selV && i !== sdSel ? 'same' : '', (bad.has(i) || st.bad?.[i]) && !given ? 'bad' : '', c % 3 === 2 && c < 8 ? 'br' : '', r % 3 === 2 && r < 8 ? 'bb' : ''].filter(Boolean).join(' ');
        const notes = !v && st.n[i] && st.n[i].length ? `<span class="sd-notes">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => `<i>${st.n[i].includes(d) ? d : ''}</i>`).join('')}</span>` : '';
        cells += `<button type="button" class="${cls}" data-i="${i}" aria-label="Row ${r + 1} column ${c + 1}${v ? ', ' + v : ', empty'}">${v || notes}</button>`;
    }
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    host.innerHTML = `
        <div class="play-head"><div><b>${escapeHTML(p.level)}</b> <span class="muted">· ${days[p.dow]}'s puzzle · ${p.clues} given</span>${st.mis ? ` <span class="sd-mis">· ${st.mis} mistake${st.mis > 1 ? 's' : ''} (−${st.mis * SD_MISTAKE})</span>` : ''}</div><div class="play-time" id="sd-time">${playFmtTime(st.t)}</div></div>
        ${st.done ? `<div class="play-done">${sealIcon()}<div><b>Solved in ${playFmtTime(st.t)}</b><span>${st.hints ? `${st.hints} hint${st.hints > 1 ? 's' : ''} used · ` : ''}A new puzzle comes at midnight. ${p.dow === 6 ? 'Tomorrow is the hardest of the week.' : p.dow === 0 ? 'Tomorrow the week starts again at Medium.' : 'Tomorrow is a little harder.'}</span></div></div>` : ''}
        <div class="sd-grid" id="sd-grid">${cells}</div>
        ${st.done ? '' : `
        <div class="sd-tools">
            <button type="button" data-act="undo" ${st.hist.length ? '' : 'disabled'}>Undo</button>
            <button type="button" data-act="erase">Erase</button>
            <button type="button" data-act="notes" class="${sdNotes ? 'on' : ''}" aria-pressed="${sdNotes}">Notes ${sdNotes ? 'on' : 'off'}</button>
            <button type="button" data-act="hint" ${playBalance() < SD_HINT_COST ? 'class="poor"' : ''}>Hint <small>${SD_HINT_COST} pts</small></button>
        </div>
        <div class="sd-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => `<button type="button" data-d="${d}" ${counts[d] >= 9 ? 'class="full"' : ''}>${d}<small>${9 - counts[d] > 0 ? 9 - counts[d] : ''}</small></button>`).join('')}</div>
        <div class="field-hint" style="margin-top:8px;">A wrong number turns red straight away and takes ${SD_MISTAKE} points off this Sudoku. A hint costs ${SD_HINT_COST} of your points. On a computer you can type numbers, move with the arrow keys and press N for notes.</div>`}`;
    host.querySelector('#sd-grid').onclick = e => { const b = e.target.closest('[data-i]'); if (b) { sdSel = +b.dataset.i; renderSudoku(); } };
    host.querySelectorAll('.sd-pad [data-d]').forEach(b => b.onclick = () => sdInput(+b.dataset.d));
    host.querySelectorAll('.sd-tools [data-act]').forEach(b => b.onclick = () => sdAct(b.dataset.act));
}
function sdInput(d) {
    const p = sdPuzzle(), st = sdState();
    if (st.done || sdSel < 0 || p.puzzle[sdSel]) return;
    const i = sdSel;
    st.hist.push({ i, v: st.g[i], n: (st.n[i] || []).slice() }); if (st.hist.length > 200) st.hist.shift();
    if (sdNotes && d) {
        if (st.g[i]) return;
        const n = new Set(st.n[i] || []); n.has(d) ? n.delete(d) : n.add(d); st.n[i] = [...n].sort();
    } else {
        st.g[i] = st.g[i] === d ? 0 : d;
        if (st.bad) delete st.bad[i];
        if (st.g[i] && st.g[i] !== p.solution[i]) { // checked at once: red, and it costs this Sudoku points
            st.bad = st.bad || {}; st.bad[i] = 1; st.mis = (st.mis || 0) + 1;
            triggerHaptic([20, 40, 20]); showToast(`Wrong number · −${SD_MISTAKE} points`, '✗');
        }
        if (st.g[i]) { delete st.n[i]; Sudoku.PEERS[i].forEach(j => { if (st.n[j]) st.n[j] = st.n[j].filter(x => x !== d); }); }
    }
    triggerHaptic(6);
    sdSave(st);
    if (Sudoku.isSolved(st.g, p.solution)) sdFinish(st);
    renderSudoku();
}
function sdAct(a) {
    const p = sdPuzzle(), st = sdState();
    if (st.done) return;
    if (a === 'notes') { sdNotes = !sdNotes; return renderSudoku(); }
    if (a === 'undo') { const h = st.hist.pop(); if (h) { st.g[h.i] = h.v; st.n[h.i] = h.n; sdSel = h.i; if (st.bad) { if (h.v && h.v !== p.solution[h.i]) st.bad[h.i] = 1; else delete st.bad[h.i]; } } }
    if (a === 'erase' && sdSel >= 0 && !p.puzzle[sdSel]) { st.hist.push({ i: sdSel, v: st.g[sdSel], n: (st.n[sdSel] || []).slice() }); st.g[sdSel] = 0; delete st.n[sdSel]; if (st.bad) delete st.bad[sdSel]; }
    if (a === 'hint') {
        let i = sdSel >= 0 && !p.puzzle[sdSel] && st.g[sdSel] !== p.solution[sdSel] ? sdSel : -1;
        if (i < 0) { const wrong = st.g.findIndex((v, k) => v && v !== p.solution[k]); i = wrong >= 0 ? wrong : st.g.findIndex(v => !v); }
        if (i >= 0) {
            if (!playSpend(SD_HINT_COST, 'A Sudoku hint')) return renderSudoku();
            st.hist.push({ i, v: st.g[i], n: (st.n[i] || []).slice() }); st.g[i] = p.solution[i]; delete st.n[i]; if (st.bad) delete st.bad[i]; st.hints = (st.hints || 0) + 1; sdSel = i;
        }
    }
    sdSave(st);
    if (Sudoku.isSolved(st.g, p.solution)) sdFinish(st);
    renderSudoku();
}
function sdFinish(st) {
    const p = sdPuzzle();
    st.done = true; sdSave(st);
    const v = { done: 1, lvl: p.level, t: st.t || 0, h: st.hints || 0, mis: st.mis || 0, at: Date.now() };
    v.pts = playPts('s:' + p.date, v, true);
    playRec()['s:' + p.date] = v;
    saveData();
    sealBurst('gain');
    showToast(`Sudoku solved in ${playFmtTime(st.t)} · +${v.pts} points`, '✓');
    playAfterResult('s');
}
document.addEventListener('keydown', e => {
    if (!playActive() || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return;
    if (playView === 'sudoku') {
        if (/^[1-9]$/.test(e.key)) { sdInput(+e.key); e.preventDefault(); }
        else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') { sdAct('erase'); e.preventDefault(); }
        else if (e.key === 'n' || e.key === 'N') { sdAct('notes'); e.preventDefault(); }
        else if (e.key.startsWith('Arrow')) {
            if (sdSel < 0) sdSel = 0;
            else { const r = Math.floor(sdSel / 9), c = sdSel % 9; const m = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key]; sdSel = ((r + m[0] + 9) % 9) * 9 + ((c + m[1] + 9) % 9); }
            renderSudoku(); e.preventDefault();
        }
    } else if (playView === 'crossword' && cwData) {
        if (/^[a-zA-Z]$/.test(e.key)) { cwType(e.key.toUpperCase()); e.preventDefault(); }
        else if (e.key === 'Backspace' || e.key === 'Delete') { cwType(''); e.preventDefault(); }
        else if (e.key === 'Tab' || e.key === 'Enter') { cwNextClue(e.shiftKey ? -1 : 1); e.preventDefault(); }
        else if (e.key === ' ') { cwToggleDir(); e.preventDefault(); }
        else if (e.key.startsWith('Arrow')) { cwArrow(e.key); e.preventDefault(); }
    }
});

// ---------- News crossword ----------
function cwPuzzle() { return cwData ? (cwMode === 'recap' && cwData.recap ? cwData.recap : cwData.puzzle) : null; }
function cwRecKey() { return (cwMode === 'recap' ? 'r:' : 'c:') + (cwData?.date || playToday()); }
function cwId(p) { return Sudoku.seedOf(p.entries.map(e => e.answer + e.row + e.col + e.dir).join('|')).toString(36); }
function cwStateKey() { return 'hisab_cwp_' + (cwMode === 'recap' ? 'r_' : '') + (cwData?.date || ''); }
function cwState() {
    const p = cwPuzzle(); if (!p) return null;
    let st = null; try { st = JSON.parse(localStorage.getItem(cwStateKey()) || 'null'); } catch (e) { }
    if (!st || st.id !== cwId(p)) st = { id: cwId(p), fill: {}, rev: [], wrong: {}, t: 0 };
    if (playRec()[cwRecKey()]?.done && !st.done) { st.done = true; p.entries.forEach(e => cwCells(e).forEach(([r, c], k) => { st.fill[r + ',' + c] = e.answer[k]; })); }
    return st;
}
function cwSaveState(st) {
    try {
        localStorage.setItem(cwStateKey(), JSON.stringify(st));
        const keep = new Set([0, 1, 2].map(k => CW.shiftDay(playToday(), -k)));
        Object.keys(localStorage).filter(k => k.startsWith('hisab_cwp_') && !keep.has(k.slice(-10))).forEach(k => localStorage.removeItem(k));
    } catch (e) { }
}
function cwCells(e) { return Array.from({ length: e.answer.length }, (_, k) => e.dir === 'down' ? [e.row + k, e.col] : [e.row, e.col + k]); }
function cwEntrySolved(e, st) { return cwCells(e).every(([r, c], k) => st.fill[r + ',' + c] === e.answer[k]); }
function cwEntryAt(r, c, dir) { const p = cwPuzzle(); return p.entries.findIndex(e => e.dir === dir && cwCells(e).some(([a, b]) => a === r && b === c)); }

function cwStatusLine() {
    const d = cwData || {}, out = [];
    if (d.made === 'gemini') out.push('Gemini key working.');
    else if (d.keySet === false) out.push('Gemini key not found on the server: add GEMINI_API_KEY for Production in Vercel and redeploy.');
    else if (d.keySet) out.push('Gemini key found, but Gemini didn’t write these clues' + (d.aiError ? ' (' + d.aiError + ')' : '') + '.');
    if (d.remakeError) out.push('Couldn’t remake today’s puzzle: ' + d.remakeError + '.');
    if (cwFetchError) out.push('Couldn’t refresh: ' + cwFetchError + '.');
    if (cwFetchedAt) out.push('Checked ' + new Date(cwFetchedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + '.');
    return out.join(' ');
}

async function loadCrossword(force = false) {
    const d = playToday(), ck = 'hisab_cw_' + d;
    if (!force && cwData && cwData.date === d && Date.now() - cwFetchedAt < 120e3) return renderCrossword();
    try { const cached = JSON.parse(localStorage.getItem(ck) || 'null'); if (cached && cached.puzzle) { cwData = cached; if (!force) renderCrossword(); } } catch (e) { }
    if (!currentUser) { if (!cwData) { cwError = 'signin'; renderCrossword(); } return; }
    if (cwLoading) return;
    cwLoading = true; cwError = ''; if (!cwData) renderCrossword();
    try {
        let r = await fetch('/api/crossword?date=' + d, { headers: await edAuthHeaders() });
        if (r.status === 401) r = await fetch('/api/crossword?date=' + d, { headers: { Authorization: 'Bearer ' + await currentUser.getIdToken(true) } });
        const j = await r.json().catch(() => ({ ok: false, error: 'HTTP ' + r.status }));
        if (!j.ok) throw new Error(j.error || 'HTTP ' + r.status);
        cwData = j; cwFetchError = ''; cwFetchedAt = Date.now();
        try {
            localStorage.setItem(ck, JSON.stringify(j));
            Object.keys(localStorage).filter(k => k.startsWith('hisab_cw_') && k !== ck).forEach(k => localStorage.removeItem(k));
        } catch (e) { }
    } catch (e) { cwFetchError = e.message || 'Couldn’t load the crossword.'; if (!cwData) cwError = cwFetchError; }
    cwLoading = false;
    if (playActive() && playView === 'crossword') renderCrossword();
    if (playActive() && playView === 'tf') renderTrueFalse();
    if (playActive() && playView === 'quiz') renderBigQuiz();
    playQuizPill();
}

function renderCrossword() {
    const host = document.getElementById('cw-body'); if (!host) return;
    if (cwError === 'signin' && currentUser) cwError = '';
    if (!cwData || cwData.date !== playToday()) {
        if (cwData) cwData = null;
        if (!cwLoading && !cwError) loadCrossword();
        host.innerHTML = cwError === 'signin'
            ? `<div class="card empty-play"><b>Sign in to get the daily news crossword</b><p class="muted">The clues are written from the day's India and world news on the server, so the crossword needs you to be signed in. Sudoku works without signing in.</p></div>`
            : cwError ? `<div class="card empty-play"><b>Couldn’t load today’s crossword</b><p class="muted">${escapeHTML(cwError)}</p><button class="btn-secondary" style="width:auto" onclick="loadCrossword(true)">Try again</button></div>`
            : `<div class="card empty-play"><b>Making today’s crossword…</b><p class="muted">Reading the morning’s news. This takes a few seconds the first time each day.</p></div>`;
        return;
    }
    const p = cwPuzzle(), st = cwState();
    if (!cwSel || cwSel.mode !== cwMode || !p.entries[cwSel.e]) { const first = p.entries.findIndex(e => !cwEntrySolved(e, st)); const e = p.entries[Math.max(0, first)]; cwSel = { mode: cwMode, e: Math.max(0, first), r: e.row, c: e.col }; }
    const cur = p.entries[cwSel.e];
    const curCells = new Set(cwCells(cur).map(([r, c]) => r + ',' + c));
    const grid = CW.gridCells(p);
    const revSet = new Set(st.rev);
    let cells = '';
    for (let r = 0; r < p.rows; r++) for (let c = 0; c < p.cols; c++) {
        const g = grid[r][c];
        if (!g) { cells += '<i class="cw-block"></i>'; continue; }
        const k = r + ',' + c, v = st.fill[k] || '';
        const rev = g.entries.some(x => revSet.has(x)) && v === g.letter && st.revCells?.[k];
        const solvedCell = g.entries.some(x => cwEntrySolved(p.entries[x], st));
        const cls = ['cw-cell', solvedCell ? 'solved' : '', cwGlow.has(k) ? 'glow' : '', curCells.has(k) ? 'word' : '', cwSel.r === r && cwSel.c === c ? 'sel' : '', st.wrong[k] && v && v !== g.letter ? 'bad' : '', rev ? 'rev' : '', st.done ? 'done' : ''].filter(Boolean).join(' ');
        cells += `<button type="button" class="${cls}" data-r="${r}" data-c="${c}" aria-label="${g.num ? g.num + ', ' : ''}row ${r + 1} column ${c + 1}${v ? ', ' + v : ''}">${g.num ? `<sup>${g.num}</sup>` : ''}<span>${escapeHTML(v)}</span></button>`;
    }
    const solvedN = p.entries.filter(e => cwEntrySolved(e, st)).length;
    const clueRow = (e, i) => {
        const ok = cwEntrySolved(e, st);
        return `<li class="cw-clue ${i === cwSel.e ? 'cur' : ''} ${ok ? 'ok' : ''}" data-e="${i}">
            <span class="n">${e.num}${cwMode !== 'recap' && i === cwPowerIdx(p) ? '<i class="cw-x2" title="Double points">×2</i>' : ''}</span>
            <span class="t">${escapeHTML(e.clue)} <span class="muted">(${escapeHTML(e.enumr || String(e.answer.length))})</span>
                <small class="cw-tags"><em class="${e.scope === 'india' ? 'in' : 'wo'}">${e.scope === 'india' ? 'India' : 'World'}</em>${e.topic ? ` · ${escapeHTML(e.topic)}` : ''}${e.day && cwMode === 'recap' ? ` · ${escapeHTML(edFmtDay(e.day).split(',')[0])}` : ''}</small>
                ${ok ? `<span class="cw-explain">${e.explain && !/___/.test(e.clue) ? escapeHTML(e.explain) + ' ' : ''}${e.link ? `<a href="${escapeHTML(e.link)}" target="_blank" rel="noopener noreferrer">Read the story${e.source ? ' · ' + escapeHTML(e.source) : ''} ↗</a>` : ''}</span>` : ''}
            </span></li>`;
    };
    const across = p.entries.map((e, i) => [e, i]).filter(([e]) => e.dir === 'across'), down = p.entries.map((e, i) => [e, i]).filter(([e]) => e.dir === 'down');
    const isSunday = !!cwData.recap && !cwData.weekly?.length;
    const curOk = cwEntrySolved(cur, st);
    const bal = playBalance();
    const curHint = (st.clues || []).includes(cwSel.e) && !curOk ? cwHintText(cur) : '';
    host.innerHTML = `
        ${isSunday ? `<div class="cw-modes"><button type="button" class="filter-pill ${cwMode === 'daily' ? 'active' : ''}" data-mode="daily">Today’s crossword</button><button type="button" class="filter-pill ${cwMode === 'recap' ? 'active' : ''}" data-mode="recap">Week recap${playRec()['r:' + cwData.date]?.done ? ' ✓' : ''}</button></div>` : ''}
        <div class="play-head"><div><b>${cwMode === 'recap' ? 'This week in the news' : 'Today in the news'}</b> <span class="muted">· ${solvedN}/${p.entries.length} answers</span></div><div class="play-time" id="cw-time">${playFmtTime(st.t)}</div></div>
        ${st.done ? cwDoneCard(st, p) : ''}
        <div class="cw-wrap"><div class="cw-grid" id="cw-grid" style="--cols:${p.cols}; --rows:${p.rows}">${cells}</div></div>
        ${st.done ? '' : `
        <div class="cw-dock">
        <div class="cw-bar">
            <button type="button" class="cw-nav" data-nav="-1" aria-label="Previous clue">‹</button>
            <div class="cw-bar-clue">${cwMode !== 'recap' && cwSel.e === cwPowerIdx(p) ? '<i class="cw-x2">×2 double points</i> ' : ''}<b>${cur.num} ${cur.dir === 'across' ? 'Across' : 'Down'}</b> ${escapeHTML(cur.clue)} <span class="muted">(${escapeHTML(cur.enumr || String(cur.answer.length))})</span>
                ${curHint ? `<span class="cw-hint">Extra clue: ${escapeHTML(curHint)}</span>` : ''}
                ${curOk && cur.link ? `<a class="cw-bar-link" href="${escapeHTML(cur.link)}" target="_blank" rel="noopener noreferrer">Read the story ↗</a>` : ''}</div>
            <button type="button" class="cw-nav" data-nav="1" aria-label="Next clue">›</button>
        </div>
        <div class="cw-kb">${PLAY_KEYS_ROWS.map((row, k) => `<div>${row.split('').map(ch => `<button type="button" data-k="${ch}">${ch}</button>`).join('')}${k === 2 ? '<button type="button" data-k="" class="wide" aria-label="Delete">⌫</button>' : ''}</div>`).join('')}</div>
        </div>
        <div class="cw-tools">
            <button type="button" data-act="check">Check <small>free</small></button>
            <button type="button" data-act="clue" ${bal < CW_COST.clue ? 'class="poor"' : ''}>Extra clue <small>${CW_COST.clue} pts</small></button>
            <button type="button" data-act="letter" ${bal < CW_COST.letter ? 'class="poor"' : ''}>Reveal letter <small>${CW_COST.letter} pts</small></button>
            <button type="button" data-act="word" ${bal < CW_COST.word ? 'class="poor"' : ''}>Reveal word <small>${CW_COST.word} pts</small></button>
            <button type="button" data-act="all">Give up</button>
        </div>
        <div class="field-hint">You have <b>${bal}</b> points to spend on help. Finishing with no help at all earns the no-hints bonus.</div>`}
        <div class="cw-clues">
            <div><h4>Across</h4><ol>${across.map(([e, i]) => clueRow(e, i)).join('')}</ol></div>
            <div><h4>Down</h4><ol>${down.map(([e, i]) => clueRow(e, i)).join('')}</ol></div>
        </div>
        <div class="field-hint">${cwData.made === 'gemini' ? 'Clues written by Gemini from' : 'Each clue is a headline with the answer blanked out, from'} today’s news: The Hindu, Indian Express, BBC News and Al Jazeera. Answers you reveal go to Review.</div>
        <div class="field-hint cw-status">${escapeHTML(cwStatusLine())}</div>`;
    host.querySelector('#cw-grid').onclick = e => { const b = e.target.closest('[data-r]'); if (b) cwTap(+b.dataset.r, +b.dataset.c); };
    host.querySelectorAll('.cw-clue').forEach(li => li.onclick = ev => { if (ev.target.closest('a')) return; const i = +li.dataset.e, en = p.entries[i]; const firstEmpty = cwCells(en).find(([r, c]) => !st.fill[r + ',' + c]) || cwCells(en)[0]; cwSel = { mode: cwMode, e: i, r: firstEmpty[0], c: firstEmpty[1] }; renderCrossword(); document.getElementById('cw-grid')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); });
    host.querySelectorAll('.cw-kb [data-k]').forEach(b => b.onclick = () => cwType(b.dataset.k));
    host.querySelectorAll('.cw-nav').forEach(b => b.onclick = () => cwNextClue(+b.dataset.nav));
    host.querySelectorAll('.cw-tools [data-act]').forEach(b => b.onclick = () => cwAct(b.dataset.act));
    host.querySelectorAll('.cw-modes [data-mode]').forEach(b => b.onclick = () => { cwMode = b.dataset.mode; cwSel = null; renderCrossword(); });
}
function cwDoneCard(st, p) {
    const rev = st.rev.length;
    return `<div class="play-done">${sealIcon()}<div><b>${rev ? `Finished · ${p.entries.length - rev} of ${p.entries.length} solved yourself` : `Solved in ${playFmtTime(st.t)}, no reveals`}</b><span>Tap any clue below to read its story.${rev ? ' The answers you revealed are in Review.' : ''} A new crossword comes tomorrow morning.</span></div></div>`;
}
function cwTap(r, c) {
    const p = cwPuzzle();
    if (cwSel && cwSel.r === r && cwSel.c === c) return cwToggleDir();
    const curDir = p.entries[cwSel?.e]?.dir || 'across';
    let e = cwEntryAt(r, c, curDir); if (e < 0) e = cwEntryAt(r, c, curDir === 'across' ? 'down' : 'across');
    cwSel = { mode: cwMode, e, r, c }; renderCrossword();
}
function cwToggleDir() {
    const p = cwPuzzle(), cur = p.entries[cwSel.e];
    const other = cwEntryAt(cwSel.r, cwSel.c, cur.dir === 'across' ? 'down' : 'across');
    if (other >= 0) { cwSel.e = other; renderCrossword(); }
}
function cwArrow(key) {
    const p = cwPuzzle(), grid = CW.gridCells(p);
    const [dr, dc] = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[key];
    const dir = dr ? 'down' : 'across';
    if (p.entries[cwSel.e].dir !== dir) { const e = cwEntryAt(cwSel.r, cwSel.c, dir); if (e >= 0) { cwSel.e = e; return renderCrossword(); } }
    let r = cwSel.r + dr, c = cwSel.c + dc;
    while (r >= 0 && c >= 0 && r < p.rows && c < p.cols && !grid[r][c]) { r += dr; c += dc; }
    if (r < 0 || c < 0 || r >= p.rows || c >= p.cols) return;
    let e = cwEntryAt(r, c, dir); if (e < 0) e = cwEntryAt(r, c, dir === 'across' ? 'down' : 'across');
    cwSel = { mode: cwMode, e, r, c }; renderCrossword();
}
function cwNextClue(step) {
    const p = cwPuzzle(), st = cwState(), n = p.entries.length;
    let i = cwSel.e;
    for (let k = 0; k < n; k++) { i = (i + step + n) % n; if (!cwEntrySolved(p.entries[i], st) || k === n - 1) break; }
    const e = p.entries[i], cell = cwCells(e).find(([r, c]) => !st.fill[r + ',' + c]) || cwCells(e)[0];
    cwSel = { mode: cwMode, e: i, r: cell[0], c: cell[1] }; renderCrossword();
}
function cwType(ch) {
    const p = cwPuzzle(), st = cwState(); if (!p || st.done) return;
    const e = p.entries[cwSel.e], cells = cwCells(e);
    let k = cells.findIndex(([r, c]) => r === cwSel.r && c === cwSel.c); if (k < 0) k = 0;
    const key = cells[k].join(',');
    if (!ch) { // delete: clear this cell, or step back and clear
        if (!st.fill[key] && k > 0) { k--; }
        const kk = cells[k].join(','); if (!st.revCells?.[kk]) delete st.fill[kk]; delete st.wrong[kk];
        cwSel.r = cells[k][0]; cwSel.c = cells[k][1];
    } else {
        if (!st.revCells?.[key]) { st.fill[key] = ch; delete st.wrong[key]; }
        const wasSolved = cwEntrySolved(e, st);
        const nk = Math.min(k + 1, cells.length - 1); // next cell of this word
        cwSel.r = cells[nk][0]; cwSel.c = cells[nk][1];
        triggerHaptic(5);
        if (wasSolved && cells.every(([r, c]) => st.fill[r + ',' + c])) { cwGlow = new Set(cells.map(x => x.join(','))); setTimeout(() => { cwGlow = new Set(); }, 900); cwSaveState(st); if (cwCheckDone(st)) return; if (cwAutoAdvance()) return; }
    }
    cwSaveState(st); renderCrossword();
}
function cwAutoAdvance() { // jump to the next unsolved clue once a word is right
    const p = cwPuzzle(), st = cwState();
    if (p.entries.every(e => cwEntrySolved(e, st))) return false;
    cwNextClue(1); return true;
}
function cwAct(a) {
    const p = cwPuzzle(), st = cwState(); if (st.done) return;
    const g = CW.gridCells(p);
    st.revCells = st.revCells || {};
    const reveal = (r, c) => { const k = r + ',' + c; if (st.fill[k] !== g[r][c].letter) { st.fill[k] = g[r][c].letter; st.revCells[k] = 1; g[r][c].entries.forEach(x => { if (!st.rev.includes(x)) st.rev.push(x); }); } delete st.wrong[k]; };
    if (a === 'check') {
        let wrong = 0;
        for (const [k, v] of Object.entries(st.fill)) { const [r, c] = k.split(',').map(Number); if (g[r]?.[c] && v !== g[r][c].letter) { st.wrong[k] = 1; wrong++; } }
        showToast(wrong ? `${wrong} letter${wrong > 1 ? 's are' : ' is'} wrong (in red)` : 'Everything so far is right', wrong ? '✗' : '✓');
    }
    if (a === 'clue') {
        st.clues = st.clues || [];
        if (cwEntrySolved(p.entries[cwSel.e], st)) { showToast('That word is already solved', '✓'); return; }
        if (!st.clues.includes(cwSel.e)) { if (!playSpend(CW_COST.clue, 'An extra clue')) return renderCrossword(); st.clues.push(cwSel.e); }
    }
    if (a === 'letter') {
        if (st.fill[cwSel.r + ',' + cwSel.c] === g[cwSel.r][cwSel.c].letter) { showToast('That letter is already right', '✓'); return; }
        if (!playSpend(CW_COST.letter, 'Revealing a letter')) return renderCrossword();
        reveal(cwSel.r, cwSel.c);
    }
    if (a === 'word') {
        if (cwEntrySolved(p.entries[cwSel.e], st)) { showToast('That word is already solved', '✓'); return; }
        if (!playSpend(CW_COST.word, 'Revealing a word')) return renderCrossword();
        cwCells(p.entries[cwSel.e]).forEach(([r, c]) => reveal(r, c));
    }
    if (a === 'all') {
        if (!confirmGiveUp()) return;
        p.entries.forEach(e => cwCells(e).forEach(([r, c]) => reveal(r, c)));
    }
    cwSaveState(st);
    if (cwCheckDone(st)) return;
    renderCrossword();
}
function confirmGiveUp() { const b = document.querySelector('.cw-tools [data-act="all"]'); if (b && b.dataset.sure) return true; if (b) { b.dataset.sure = '1'; b.innerText = 'Tap again to reveal all'; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.innerText = 'Give up'; } }, 3000); } return false; }
function cwCheckDone(st) {
    const p = cwPuzzle();
    if (!p.entries.every(e => cwEntrySolved(e, st))) return false;
    st.done = true; cwSaveState(st);
    const rec = playRec(), date = cwData.date;
    const tp = {}; p.entries.forEach((e, i) => { if (!e.topic) return; const o = tp[e.topic] || (tp[e.topic] = [0, 0]); o[1]++; if (!st.rev.includes(i)) o[0]++; });
    const pw = cwMode !== 'recap' && !st.rev.includes(cwPowerIdx(p)) && !(st.clues || []).includes(cwPowerIdx(p)) ? 1 : 0;
    const v = { done: 1, n: p.entries.length, rev: st.rev.length, cl: (st.clues || []).length, pw, t: st.t || 0, tp, at: Date.now() };
    v.pts = playPts(cwRecKey(), v, true);
    rec[cwRecKey()] = v;
    st.rev.forEach(i => { const e = p.entries[i]; if (!e) return; rec['m:' + date + ':' + e.answer] = { clue: e.clue, answer: e.answer, enumr: e.enumr || '', explain: e.explain || '', link: e.link || '', source: e.source || '', scope: e.scope || '', topic: e.topic || '', date: e.day || date, at: Date.now() }; });
    saveData();
    if (!st.rev.length) { sealBurst('gain'); showToast(`Crossword solved${v.cl ? '' : ' with no help'}! +${v.pts} points`, '✓'); }
    else showToast(`Crossword finished · ${st.rev.length} revealed · +${v.pts} points`, '✓');
    playAfterResult(cwRecKey()[0]); renderCrossword();
    const rc = document.getElementById('pview-review-count'); if (rc) rc.innerText = playReviewItems().length || '';
    return true;
}

// ---------- Review (answers you had to reveal) ----------
function renderPlayReview() {
    const host = document.getElementById('review-body'); if (!host) return;
    const items = playReviewItems();
    if (!items.length) { host.innerHTML = `<div class="card empty-play"><b>Nothing to review</b><p class="muted">Answers you reveal in the crossword and True or False statements you get wrong land here, with their stories, so you can go over them later.</p></div>`; return; }
    host.innerHTML = `<div class="field-hint" style="margin:0 0 10px;">Answers you revealed. Try to recall each one, then tap to check. Mark it as learnt when you know it.</div>` + items.map(x => `
        <div class="card review-item" data-key="${escapeHTML(x.key)}">
            <div class="review-meta"><em class="${x.scope === 'india' ? 'in' : 'wo'}">${x.scope === 'india' ? 'India' : 'World'}</em>${x.topic ? ' · ' + escapeHTML(x.topic) : ''} · ${escapeHTML(edFmtDay(x.date))}</div>
            <div class="review-clue">${x.kind === 'tf' ? 'True or false: ' : ''}${escapeHTML(x.clue)}${x.kind ? '' : ` <span class="muted">(${escapeHTML(x.enumr || String(x.answer.length))})</span>`}</div>
            <details><summary>Show the answer</summary><div class="review-ans">${escapeHTML(x.kind === 'tf' ? (x.answer === 'TRUE' ? 'True' : 'False') : x.answer)}</div>${x.explain && !/___/.test(x.clue) ? `<p>${escapeHTML(x.explain)}</p>` : ''}${x.link ? `<a href="${escapeHTML(x.link)}" target="_blank" rel="noopener noreferrer">Read the story${x.source ? ' · ' + escapeHTML(x.source) : ''} ↗</a>` : ''}</details>
            <button type="button" class="btn-secondary review-done">Learnt it</button>
        </div>`).join('');
    host.querySelectorAll('.review-done').forEach(b => b.onclick = () => {
        const key = b.closest('.review-item').dataset.key, rec = playRec();
        if (rec[key]) rec[key] = { ...rec[key], gone: 1 };
        saveData(); renderPlay();
    });
}

// Seals for the games (picked up by sealCandidates).
function playSealCandidates(consider, earned) {
    consider('play', { id: 'crossword', title: 'News crossword' }, playStreak('c'), STREAK_STEPS);
    consider('play', { id: 'sudoku', title: 'Daily Sudoku' }, playStreak('s'), STREAK_STEPS);
    consider('play', { id: 'truefalse', title: 'True or False' }, playStreak('t'), STREAK_STEPS);
    const clean = Object.entries(playRec()).filter(([k, v]) => (k.startsWith('c:') || k.startsWith('r:')) && v?.done && !v.rev).length;
    [1, 10, 50, 100].forEach(n => { if (clean >= n) earned.push({ id: `cwclean:${n}`, kind: 'cwclean', n, title: 'News crossword' }); });
}

Object.assign(window, { setPlayView, renderPlay, loadCrossword, updatePlayBadges });
// ==========================================
// PLAY, round 2: Mind points and levels, daily Brain score, streak shields, personal bests,
// topic mastery, badge wall, week vs last week, and the 60-second True or False.
// Everything is worked out from readerData.play, so it syncs and is the same on every device.
// ==========================================
const SD_PTS = { Medium: 40, 'Medium+': 50, Hard: 60, 'Hard+': 70, Expert: 85, 'Expert+': 100, Master: 120 };
const SD_PAR = { Medium: 12, 'Medium+': 14, Hard: 17, 'Hard+': 20, Expert: 24, 'Expert+': 28, Master: 32 }; // minutes
const MIND_LEVELS = [{ name: 'Seeker', at: 0 }, { name: 'Thinker', at: 600 }, { name: 'Scholar', at: 2500 }, { name: 'Sage', at: 7000 }];
const GAME_KEYS = { c: 'Crossword', s: 'Sudoku', t: 'True or False' };
const SD_MISTAKE = 5, SD_HINT_COST = 15, COMBO_BONUS = 25;
const CW_COST = { clue: 5, letter: 15, word: 30 };
const NOHINT_BONUS = { s: 15, w: 20, o: 50 };
const BQ = { w: { n: 'Weekly quiz', bonus: 30, fifty: 10 }, o: { n: 'Month quiz', bonus: 100, fifty: 10 } };

function playWeekOf(d) { const x = new Date(d + 'T12:00:00Z'); const dow = (x.getUTCDay() + 6) % 7; return CW.shiftDay(d, -dow); }
// Streak with a shield: one missed day per Monday–Sunday week doesn't break it (never today).
function playStreakInfo(prefix) {
    const rec = playRec(), today = playToday(), yday = CW.shiftDay(today, -1);
    const done = d => !!rec[prefix + ':' + d]?.done;
    let d = done(today) ? today : yday, n = 0;
    const shielded = new Set();
    while (n < 2000) {
        if (done(d)) { n++; d = CW.shiftDay(d, -1); continue; }
        const wk = playWeekOf(d), prev = CW.shiftDay(d, -1);
        if (!shielded.has(wk) && (n > 0 || d === yday) && done(prev)) { shielded.add(wk); d = prev; continue; }
        break;
    }
    return { n, shieldUsed: shielded.has(playWeekOf(today)) };
}
function playStreak(prefix) { return playStreakInfo(prefix).n; }

// fresh = scoring a game just finished (new rules); older records keep the points they were given.
function playPts(key, v, fresh = false) {
    if (!v || !v.done) return 0;
    if (v.pts != null && !fresh) return v.pts;
    const k = key[0];
    if (k === 's') {
        if (!fresh) { const base = SD_PTS[v.lvl] || 50; return Math.max(10, base - 10 * (v.h || 0)) + (v.t && !v.h && v.t < (SD_PAR[v.lvl] || 20) * 60 ? 20 : 0); }
        const p = (SD_PTS[v.lvl] || 50) + (!v.h ? NOHINT_BONUS.s : 0) + (v.t && !v.h && v.t < (SD_PAR[v.lvl] || 20) * 60 ? 20 : 0) - SD_MISTAKE * (v.mis || 0);
        return Math.max(0, p);
    }
    if (k === 'c' || k === 'r') { const solved = Math.max(0, (v.n || 0) - (v.rev || 0)); const clean = !v.rev && !v.cl; const p = solved * 10 + (v.pw ? 10 : 0) + (clean ? 30 : 0) + (clean && v.t && v.t < 8 * 60 ? 15 : 0); return k === 'r' ? Math.round(p / 2) : p; }
    if ('woky'.includes(k)) return v.pts || 0;
    if (k === 't') return (v.c || 0) * 10 + (v.n && v.c === v.n ? 20 : 0);
    return 0;
}
function playResults() {
    const rs = Object.entries(playRec()).filter(([k, v]) => /^[scrtwoky]:\d{4}-\d{2}-\d{2}$/.test(k) && v && v.done).map(([k, v]) => ({ key: k, g: k[0], date: k.slice(2), v, pts: playPts(k, v) }));
    // Daily combo: all three daily games on the same day.
    const days = {}; rs.forEach(r => { if ('cst'.includes(r.g)) (days[r.date] = days[r.date] || new Set()).add(r.g); });
    Object.entries(days).forEach(([d, set]) => { if (set.size === 3) rs.push({ key: 'x:' + d, g: 'x', date: d, v: { done: 1 }, pts: COMBO_BONUS }); });
    return rs;
}
// Points you can spend on help: everything earned minus what you've spent (never below 0).
function playSpent() { return Object.entries(playRec()).filter(([k, v]) => k.startsWith('h:') && v).reduce((a, [, v]) => a + (+v.pts || 0), 0); }
function playBalance() { return Math.max(0, playTotalPts() - playSpent()); }
function playSpend(cost, what) {
    const bal = playBalance();
    if (bal < cost) { showToast(`${what} costs ${cost} points. You have ${bal}.`, '✗'); return false; }
    playRec()['h:' + playToday() + ':' + Date.now().toString(36)] = { pts: cost, what, at: Date.now() };
    saveData(); renderMindCard();
    showToast(`${what} · −${cost} points`, '✓');
    return true;
}
// Each day one crossword answer is the double-points question (the same on every device).
function cwPowerIdx(p) { return p && p.entries.length ? Sudoku.seedOf('power:' + (cwData?.date || '')) % p.entries.length : -1; }
// Mystery box: opens once the daily combo is done; 10–60 points, fixed for the day.
const BOX_PRIZES = [10, 15, 20, 25, 30, 40, 50, 60];
function playBoxPrize(d) { return BOX_PRIZES[Sudoku.seedOf('box:' + d) % BOX_PRIZES.length]; }
function playOpenBox() {
    const d = playToday(), rec = playRec();
    if (!playComboToday() || rec['k:' + d]?.done) return;
    const pts = playBoxPrize(d);
    rec['k:' + d] = { done: 1, pts, at: Date.now() }; saveData();
    sealBurst('gain'); showToast(`Mystery box: +${pts} points!`, '✓');
    playAfterResult();
}
// Weekly race: this week's points against your best week so far; beating it once a week earns +50.
const RACE_BONUS = 50;
function playWeekTotals() { const t = {}; playResults().forEach(r => { const w = playWeekOf(r.date); t[w] = (t[w] || 0) + r.pts; }); return t; }
function playRace() {
    const wk = playWeekOf(playToday()), t = playWeekTotals();
    const past = Object.entries(t).filter(([w]) => w < wk).sort((a, b) => b[1] - a[1])[0];
    return { cur: t[wk] || 0, best: past ? past[1] : 0, bestWk: past ? past[0] : '', wk };
}
function playCheckRace() {
    const r = playRace(), rec = playRec();
    if (!r.best || rec['y:' + r.wk]) return;
    if (r.cur > r.best) { rec['y:' + r.wk] = { done: 1, pts: RACE_BONUS, at: Date.now() }; saveData(); setTimeout(() => { sealBurst('gain'); showToast(`New best week! +${RACE_BONUS} points`, '✓'); }, 2600); }
}
function cwHintText(e) {
    if (e.hint) return e.hint;
    return `Starts with ${e.answer[0]}${e.answer.length > 4 ? ' and ends with ' + e.answer.slice(-1) : ''}${e.source ? ', from a ' + e.source + ' story' : ''}${e.topic ? ' on ' + e.topic : ''}.`;
}
function playTotalPts() { return playResults().reduce((a, r) => a + r.pts, 0); }
function playDayScore(d) { return playResults().filter(r => r.date === d).reduce((a, r) => a + r.pts, 0); }
function mindLevel(pts) {
    let i = 0; MIND_LEVELS.forEach((l, k) => { if (pts >= l.at) i = k; });
    const cur = MIND_LEVELS[i], next = MIND_LEVELS[i + 1];
    return { i, name: cur.name, next, pct: next ? Math.min(100, Math.round((pts - cur.at) / (next.at - cur.at) * 100)) : 100 };
}

function playTopicStats(days = 60) {
    const from = CW.shiftDay(playToday(), -days), out = {};
    for (const r of playResults()) if (r.date >= from && r.v.tp) for (const [t, [ok, n]] of Object.entries(r.v.tp)) { const o = out[t] || (out[t] = [0, 0]); o[0] += ok; o[1] += n; }
    return Object.entries(out).map(([t, [ok, n]]) => ({ t, ok, n, pct: n ? Math.round(ok / n * 100) : 0 })).sort((a, b) => b.n - a.n);
}

function playBests() {
    const rs = playResults(), out = [];
    const sd = {}; rs.filter(r => r.g === 's' && !r.v.h && r.v.t).forEach(r => { if (!sd[r.v.lvl] || r.v.t < sd[r.v.lvl]) sd[r.v.lvl] = r.v.t; });
    Object.keys(SD_PTS).forEach(l => { if (sd[l]) out.push([`Fastest ${l} Sudoku`, playFmtTime(sd[l])]); });
    // longest run of crosswords with no reveals (in date order)
    let run = 0, best = 0; rs.filter(r => r.g === 'c').sort((a, b) => a.date < b.date ? -1 : 1).forEach(r => { run = r.v.rev ? 0 : run + 1; best = Math.max(best, run); });
    if (best) out.push(['Crosswords in a row with no reveals', String(best)]);
    const tfBest = Math.max(0, ...rs.filter(r => r.g === 't').map(r => r.v.c || 0)); if (tfBest) out.push(['Best True or False score', tfBest + ' right']);
    const days = {}; rs.forEach(r => { days[r.date] = (days[r.date] || 0) + r.pts; });
    const bd = Object.entries(days).sort((a, b) => b[1] - a[1])[0]; if (bd) out.push(['Best Brain score', `${bd[1]} · ${edFmtDay(bd[0]).split(',').slice(0, 2).join(',')}`]);
    return out;
}

// ---------- badges (earned ones are kept in readerData.play as 'b:ID') ----------
function playBadgeDefs() {
    const rs = playResults(), cnt = f => rs.filter(f).length;
    const sdN = cnt(r => r.g === 's'), clean = cnt(r => (r.g === 'c' || r.g === 'r') && !r.v.rev);
    const sdNoHint = cnt(r => r.g === 's' && !r.v.h), sdFast = cnt(r => r.g === 's' && !r.v.h && r.v.t && r.v.t < (SD_PAR[r.v.lvl] || 20) * 60);
    const master = cnt(r => r.g === 's' && r.v.lvl === 'Master'), tfPerfect = cnt(r => r.g === 't' && r.v.n && r.v.c === r.v.n);
    const pts = playTotalPts();
    const days = {}; rs.forEach(r => { if ('cst'.includes(r.g)) (days[r.date] = days[r.date] || new Set()).add(r.g); });
    const noHelp = cnt(r => (r.g === 's' && !r.v.h) || (r.g === 'c' && !r.v.rev && !r.v.cl) || ((r.g === 'w' || r.g === 'o') && !r.v.hints));
    const allThree = Object.values(days).filter(s => s.size >= 3).length;
    const bestDay = Math.max(0, ...Object.keys(days).map(d => playDayScore(d)));
    const topicTop = Math.max(0, ...playTopicStats(90).filter(x => x.n >= 20).map(x => x.pct));
    const st = { c: playStreak('c'), s: playStreak('s'), t: playStreak('t') };
    const B = (id, title, desc, cur, goal) => ({ id, title, desc, cur: Math.min(cur, goal), goal });
    return [
        B('first-sd', 'First grid', 'Solve your first Sudoku', sdN, 1),
        B('first-cw', 'First clue', 'Finish your first news crossword', cnt(r => r.g === 'c'), 1),
        B('first-tf', 'Quick thinker', 'Play your first True or False', cnt(r => r.g === 't'), 1),
        B('cw-7', 'Week of news', '7-day crossword streak', st.c, 7),
        B('cw-21', 'News habit', '21-day crossword streak', st.c, 21),
        B('cw-40', 'Forty days', '40-day crossword streak', st.c, 40),
        B('sd-7', 'Grid week', '7-day Sudoku streak', st.s, 7),
        B('sd-21', 'Grid habit', '21-day Sudoku streak', st.s, 21),
        B('tf-7', 'Quick week', '7-day True or False streak', st.t, 7),
        B('clean-1', 'Unaided', 'A crossword with no reveals', clean, 1),
        B('clean-10', 'Well read', '10 crosswords with no reveals', clean, 10),
        B('clean-50', 'Walking newspaper', '50 crosswords with no reveals', clean, 50),
        B('sd-nohint-10', 'No hints needed', '10 Sudokus without a hint', sdNoHint, 10),
        B('sd-fast-5', 'Quick hands', 'Beat par time on 5 Sudokus', sdFast, 5),
        B('sd-master', 'Master grid', 'Solve a Sunday Master Sudoku', master, 1),
        B('tf-perfect', 'Spotless', 'All right in True or False', tfPerfect, 1),
        B('tf-perfect-10', 'Fact checker', '10 perfect True or False rounds', tfPerfect, 10),
        B('all3-1', 'Full set', 'All three games in one day', allThree, 1),
        B('all3-7', 'Seven full sets', 'All three games on 7 days', allThree, 7),
        B('day-250', 'Bright day', 'A Brain score of 250 in a day', bestDay, 250),
        B('topic-80', 'Specialist', '80% right in a topic (20+ answers)', topicTop, 80),
        B('quiz-w', 'Week in review', 'Finish a Sunday weekly quiz', cnt(r => r.g === 'w'), 1),
        B('quiz-w-ace', 'Sharp week', '80% or more in a weekly quiz', cnt(r => r.g === 'w' && r.v.n && r.v.c / r.v.n >= 0.8), 1),
        B('quiz-o', 'Month in review', 'Finish a month-end quiz', cnt(r => r.g === 'o'), 1),
        B('nohelp-10', 'Self-reliant', '10 games finished with no hints', noHelp, 10),
        B('lvl-thinker', 'Thinker', 'Reach the Thinker level', pts, 600),
        B('lvl-scholar', 'Scholar', 'Reach the Scholar level', pts, 2500),
        B('lvl-sage', 'Sage', 'Reach the Sage level', pts, 7000),
    ];
}
// Mark newly earned badges (kept for good, even if a streak later breaks) and announce them.
function playCheckBadges(announce = true) {
    const rec = playRec(), fresh = [];
    for (const b of playBadgeDefs()) if (b.cur >= b.goal && !rec['b:' + b.id]) { rec['b:' + b.id] = { at: Date.now() }; fresh.push(b); }
    if (fresh.length) {
        saveData();
        if (announce) setTimeout(() => showToast(fresh.length === 1 ? `Badge earned: ${fresh[0].title}` : `${fresh.length} badges earned: ${fresh.map(b => b.title).join(', ')}`, sealIcon()), 1200);
    }
    return fresh;
}

// ---------- the Mind card at the top of Play ----------
function renderMindCard() {
    const host = document.getElementById('play-streaks'); if (!host) return;
    const pts = playTotalPts(), lv = mindLevel(pts), today = playToday(), rec = playRec(), bal = playBalance();
    const score = playDayScore(today);
    const chip = p => {
        const s = playStreakInfo(p), done = !!rec[p + ':' + today]?.done;
        return `<div class="mind-chip ${done ? 'done' : ''}"><b>${s.n}</b><span>${GAME_KEYS[p]}<small>${done ? 'done today' : 'to play'}${s.shieldUsed ? ' · shield used' : ''}</small></span></div>`;
    };
    host.innerHTML = `
        <div class="mind-card">
            <div class="mind-emblem" aria-hidden="true">${sealIcon()}<b>${lv.i + 1}</b></div>
            <div class="mind-main">
                <div class="mind-top"><b>${lv.name}</b><span>${bal.toLocaleString()} points</span></div>
                <div class="mind-bar"><i style="width:${lv.pct}%"></i></div>
                <div class="mind-next">${lv.next ? `${(lv.next.at - pts).toLocaleString()} more earned to ${lv.next.name}` : 'Highest level reached'} · Today’s Brain score <b>${score}</b>${playComboToday() ? ' · combo ✓' : ''}</div>
            </div>
        </div>
        <div class="mind-chips">${chip('c')}${chip('s')}${chip('t')}</div>
        <div class="mind-shield">Finish all three today for a +${COMBO_BONUS} combo bonus. Streak shield: one missed day a week is forgiven automatically. Spending points on help never lowers your level.</div>
        ${playRaceHtml()}
        ${playComboToday() && !rec['k:' + today]?.done ? `<button type="button" class="quiz-banner box-banner"><span class="box-ic" aria-hidden="true">🎁</span><span><b>Mystery box unlocked</b><small>You finished all three games today. Tap to open it.</small></span></button>` : ''}
        ${playQuizBanner()}`;
    host.querySelector('.box-banner')?.addEventListener('click', e => { e.stopPropagation(); playOpenBox(); });
    host.querySelector('.quiz-banner:not(.box-banner)')?.addEventListener('click', () => setPlayView('quiz'));
}
function renderPlayStreaks() { renderMindCard(); playQuizPill(); }
function playRaceHtml() {
    const r = playRace(); if (!r.best) return '';
    const won = !!playRec()['y:' + r.wk], pct = Math.min(100, Math.round(r.cur / r.best * 100));
    return `<div class="race"><div class="race-top"><b>Weekly race</b><span>${won ? `Best week beaten · +${RACE_BONUS}` : `${r.cur} / ${r.best} to beat your best week`}</span></div><div class="race-bar ${won ? 'won' : ''}"><i style="width:${pct}%"></i><em style="left:100%"></em></div></div>`;
}
function playComboToday() { const rec = playRec(), d = playToday(); return ['c', 's', 't'].every(g => rec[g + ':' + d]?.done); }

// ---------- Stats ----------
function renderPlayStats() {
    const host = document.getElementById('stats-body'); if (!host) return;
    const today = playToday(), wk = playWeekOf(today), lastWk = CW.shiftDay(wk, -7);
    const days = Array.from({ length: 7 }, (_, k) => CW.shiftDay(wk, k)), prev = days.map(d => CW.shiftDay(d, -7));
    const cur = days.map(playDayScore), old = prev.map(playDayScore);
    const sum = a => a.reduce((x, y) => x + y, 0), tc = sum(cur), to = sum(old);
    const max = Math.max(60, ...cur, ...old);
    const W = 320, H = 130, bw = 16, gap = W / 7;
    const bars = days.map((d, k) => {
        const x = k * gap + gap / 2, hc = cur[k] / max * (H - 24), ho = old[k] / max * (H - 24);
        return `<rect class="wk-old" x="${x - bw / 2 - 5}" y="${H - 18 - ho}" width="${bw}" height="${Math.max(0, ho)}" rx="3"/>
            <rect class="wk-cur ${d === today ? 'today' : ''}" x="${x - bw / 2 + 3}" y="${H - 18 - hc}" width="${bw}" height="${Math.max(0, hc)}" rx="3"><title>${cur[k]} points</title></rect>
            <text x="${x}" y="${H - 4}" text-anchor="middle">${'MTWTFSS'[k]}</text>`;
    }).join('');
    const diff = to ? Math.round((tc - to) / to * 100) : null;
    const bests = playBests(), topics = playTopicStats(), rec = playRec(), badges = playBadgeDefs();
    const earned = badges.filter(b => rec['b:' + b.id]).length;
    host.innerHTML = `
        <div class="card play-card">
            <div class="card-head"><h3>This week vs last week</h3></div>
            <div class="wk-sum"><b>${tc}</b> points this week <span class="muted">· last week ${to}${diff != null ? ` · ${diff >= 0 ? '+' : ''}${diff}%` : ''}</span></div>
            <svg class="wk-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Brain score each day this week, next to last week">${bars}</svg>
            <div class="wk-legend"><span><i class="cur"></i>This week</span><span><i class="old"></i>Last week</span></div>
        </div>
        <div class="card play-card">
            <div class="card-head"><h3>Personal bests</h3></div>
            ${bests.length ? `<ul class="bests">${bests.map(([k, v]) => `<li><span>${escapeHTML(k)}</span><b>${escapeHTML(v)}</b></li>`).join('')}</ul>` : '<p class="muted">Solve a few puzzles and your records show up here.</p>'}
        </div>
        <div class="card play-card">
            <div class="card-head"><h3>Topic mastery</h3><span class="muted" style="font-size:12px">last 60 days</span></div>
            ${topics.length ? topics.map(x => `<div class="topic-row"><span>${escapeHTML(x.t)}</span><div class="topic-bar"><i style="width:${x.pct}%"></i></div><b>${x.pct}%</b><small>${x.ok}/${x.n}</small></div>`).join('') : '<p class="muted">Each crossword answer and True or False statement counts toward its topic (Polity, Economy, …). Topics show once Gemini writes the clues.</p>'}
        </div>
        <div class="card play-card">
            <div class="card-head"><h3>Badges</h3><span class="muted" style="font-size:12px">${earned} of ${badges.length}</span></div>
            <div class="badge-wall">${badges.map(b => { const got = !!rec['b:' + b.id]; return `<div class="badge ${got ? 'got' : 'locked'}" title="${escapeHTML(b.desc)}">${sealIcon(got ? '' : 'track')}<b>${escapeHTML(b.title)}</b><small>${escapeHTML(b.desc)}</small>${got ? '' : `<div class="badge-prog"><i style="width:${Math.round(b.cur / b.goal * 100)}%"></i></div><small class="muted">${b.cur} / ${b.goal}</small>`}</div>`; }).join('')}</div>
        </div>
        <div class="card play-card">
            <div class="card-head"><h3>How points work</h3></div>
            <ul class="pts-rules">
                <li>Sudoku: 40 (Medium) up to 120 (Sunday Master), +${NOHINT_BONUS.s} with no hints, +20 for beating par time without hints, −${SD_MISTAKE} for each wrong number.</li>
                <li>Crossword: 10 for each answer you got yourself, +30 no-hints bonus (no extra clues or reveals), +15 more if that took under 8 minutes.</li>
                <li>True or False: 10 for each right answer, +20 for all right.</li>
                <li>Daily combo: +${COMBO_BONUS} for finishing all three on the same day, and it unlocks a mystery box worth 10 to 60 points.</li>
                <li>Double-points question: one crossword answer a day (marked ×2) is worth 20 if you solve it without help.</li>
                <li>Weekly race: beat your best week so far for +${RACE_BONUS} (once a week).</li>
                <li>Sunday weekly quiz: 10 a question, +${BQ.w.bonus} for 80% or more, +${NOHINT_BONUS.w} with no hints. Month-end quiz: 10 a question, +${BQ.o.bonus} for 80% or more, +${NOHINT_BONUS.o} with no hints.</li>
                <li>Help costs points: extra clue ${CW_COST.clue}, reveal a letter ${CW_COST.letter}, reveal a word ${CW_COST.word}, Sudoku hint ${SD_HINT_COST}, quiz 50:50 ${BQ.w.fifty}. Your points never go below 0, and you can only buy help you can afford.</li>
                <li>Levels count everything you've earned: Seeker → Thinker (600) → Scholar (2,500) → Sage (7,000).</li>
            </ul>
        </div>`;
}

// ---------- True or False (60 seconds) ----------
const TF_SECONDS = 60;
let tfTick = null;
function tfStateKey() { return 'hisab_tf_' + playToday(); }
function tfState() { try { return JSON.parse(localStorage.getItem(tfStateKey()) || 'null'); } catch (e) { return null; } }
function tfSave(st) {
    try { localStorage.setItem(tfStateKey(), JSON.stringify(st)); Object.keys(localStorage).filter(k => k.startsWith('hisab_tf_') && k !== tfStateKey()).forEach(k => localStorage.removeItem(k)); } catch (e) { }
}
function tfItems() { return (cwData && cwData.date === playToday() && Array.isArray(cwData.tf)) ? cwData.tf : null; }
function renderTrueFalse() {
    const host = document.getElementById('tf-body'); if (!host) return;
    clearInterval(tfTick);
    const items = tfItems(), rec = playRec()['t:' + playToday()];
    if (!items) {
        if (!cwData && !cwLoading && currentUser) loadCrossword();
        host.innerHTML = `<div class="card empty-play"><b>${currentUser ? 'Getting today’s statements…' : 'Sign in to play True or False'}</b><p class="muted">${currentUser ? 'They’re made from the morning’s news with the crossword.' : 'The statements are written on the server from the day’s news.'}</p></div>`;
        return;
    }
    let st = tfState();
    if (rec && rec.done && (!st || !st.done)) st = { done: true, ans: rec.ans || [], start: 0, used: rec.t || 0 };
    if (!st) {
        host.innerHTML = `<div class="tf-intro">
            <div class="tf-clock big">60</div>
            <h3>True or False?</h3>
            <p>${items.length} statements from today’s India and world news. You have 60 seconds: answer as many as you can. Wrong answers cost nothing, so trust your instinct.</p>
            <button type="button" class="tf-start">Start</button>
            <div class="field-hint">On a computer: ← or T for True, → or F for False.</div></div>`;
        host.querySelector('.tf-start').onclick = () => { tfSave({ start: Date.now(), i: 0, ans: [] }); renderTrueFalse(); };
        return;
    }
    if (st.done) return renderTfResults(host, items, st);
    const left = Math.max(0, TF_SECONDS - (Date.now() - st.start) / 1000);
    if (left <= 0 || st.i >= items.length) return tfFinish(st);
    const it = items[st.i];
    host.innerHTML = `
        <div class="tf-top"><span>${st.i + 1} / ${items.length}</span><span class="tf-right">${st.ans.filter((a, k) => a === items[k].a).length} right</span><span class="tf-clock" id="tf-clock">${Math.ceil(left)}</span></div>
        <div class="tf-time"><i id="tf-bar" style="width:${left / TF_SECONDS * 100}%"></i></div>
        <div class="tf-card ${st.flash || ''}" id="tf-card"><small class="cw-tags"><em class="${it.scope === 'india' ? 'in' : 'wo'}">${it.scope === 'india' ? 'India' : 'World'}</em>${it.topic ? ' · ' + escapeHTML(it.topic) : ''}</small><p>${escapeHTML(it.s)}</p></div>
        <div class="tf-btns"><button type="button" class="tf-true" data-a="1">True</button><button type="button" class="tf-false" data-a="0">False</button></div>`;
    host.querySelectorAll('.tf-btns [data-a]').forEach(b => b.onclick = () => tfAnswer(b.dataset.a === '1'));
    tfTick = setInterval(() => {
        const s2 = tfState(); if (!s2 || s2.done || !playActive() || playView !== 'tf') return clearInterval(tfTick);
        const l = Math.max(0, TF_SECONDS - (Date.now() - s2.start) / 1000);
        const c = document.getElementById('tf-clock'), b = document.getElementById('tf-bar');
        if (c) { c.innerText = Math.ceil(l); c.classList.toggle('low', l < 10); }
        if (b) b.style.width = (l / TF_SECONDS * 100) + '%';
        if (l <= 0) { clearInterval(tfTick); tfFinish(s2); }
    }, 200);
}
function tfAnswer(a) {
    const items = tfItems(), st = tfState(); if (!items || !st || st.done) return;
    if ((Date.now() - st.start) / 1000 >= TF_SECONDS) return tfFinish(st);
    const ok = items[st.i].a === a;
    st.ans[st.i] = a; st.i++; st.flash = ok ? 'ok' : 'no';
    triggerHaptic(ok ? 8 : [20, 40, 20]);
    tfSave(st);
    if (st.i >= items.length) return tfFinish(st);
    renderTrueFalse();
}
function tfFinish(st) {
    const items = tfItems(); if (!items) return;
    st.done = true; st.used = Math.min(TF_SECONDS, Math.round((Date.now() - st.start) / 1000)); delete st.flash; tfSave(st);
    const date = playToday(), rec = playRec();
    if (!rec['t:' + date]?.done) {
        const c = items.filter((x, k) => st.ans[k] === x.a).length;
        const tp = {}; items.forEach((x, k) => { if (!x.topic || st.ans[k] == null) return; const o = tp[x.topic] || (tp[x.topic] = [0, 0]); o[1]++; if (st.ans[k] === x.a) o[0]++; });
        const v = { done: 1, c, n: items.length, t: st.used, ans: st.ans.map(a => a == null ? null : a), tp, at: Date.now() };
        v.pts = playPts('t:' + date, v);
        rec['t:' + date] = v;
        items.forEach((x, k) => { if (st.ans[k] != null && st.ans[k] !== x.a) rec['m:' + date + ':tf' + k] = { kind: 'tf', clue: x.s, answer: x.a ? 'TRUE' : 'FALSE', explain: x.why || '', link: x.link || '', source: x.source || '', scope: x.scope || '', topic: x.topic || '', date, at: Date.now() }; });
        saveData();
        if (c === items.length) sealBurst('gain');
        showToast(`${c} of ${items.length} right · +${v.pts} points`, '✓');
        playAfterResult('t');
    }
    renderTrueFalse();
}
function renderTfResults(host, items, st) {
    const r = playRec()['t:' + playToday()] || {};
    const c = items.filter((x, k) => st.ans[k] === x.a).length;
    host.innerHTML = `<div class="play-done">${sealIcon()}<div><b>${c} of ${items.length} right${r.pts != null ? ` · +${r.pts} points` : ''}</b><span>${st.ans.filter(a => a != null).length} answered in ${st.used || r.t || 60} seconds. New statements tomorrow morning. Wrong ones are in Review.</span></div></div>
        <ol class="tf-review">${items.map((x, k) => { const a = st.ans[k]; const cls = a == null ? 'skip' : a === x.a ? 'ok' : 'no'; return `<li class="${cls}"><div class="tf-rv-head"><b>${x.a ? 'True' : 'False'}</b><span>${a == null ? 'not answered' : a === x.a ? 'you got it' : 'you said ' + (a ? 'True' : 'False')}</span></div><p>${escapeHTML(x.s)}</p>${x.why ? `<small>${escapeHTML(x.why)}</small>` : ''}${x.link ? ` <a href="${escapeHTML(x.link)}" target="_blank" rel="noopener noreferrer">Read the story ↗</a>` : ''}</li>`; }).join('')}</ol>`;
}
document.addEventListener('keydown', e => {
    if (!playActive() || playView !== 'tf' || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return;
    const st = tfState(); if (!st || st.done) { if (!st && e.key === 'Enter') { document.querySelector('.tf-start')?.click(); e.preventDefault(); } return; }
    if (e.key === 'ArrowLeft' || e.key === 't' || e.key === 'T') { tfAnswer(true); e.preventDefault(); }
    else if (e.key === 'ArrowRight' || e.key === 'f' || e.key === 'F') { tfAnswer(false); e.preventDefault(); }
});

// After any finished game: badges, the Mind card, Today's tile.
function playAfterResult(g = '') {
    playCheckRace(); playCheckBadges(); renderMindCard(); updatePlayBadges();
    // Each daily game finishes once a day, so finishing one of them with all three done means it completed the set.
    if (g && 'cst'.includes(g) && playComboToday()) { setTimeout(() => { sealBurst('gain'); showToast(`Daily combo! All three games done · +${COMBO_BONUS} points`, '✓'); }, 1600); }
}

Object.assign(window, { renderPlayStats, renderTrueFalse, playTotalPts, playBalance, playAfterResult });


// ==========================================
// PLAY: Sunday weekly quiz and month-end quiz (multiple choice from the week's or month's news).
// Results: 'w:DATE' weekly, 'o:DATE' month. Help: an extra clue (5) and 50:50 (10), bought with points.
// ==========================================
let bqKind = 'w';
function bqAvail() {
    if (!cwData || cwData.date !== playToday()) return [];
    return ['w', 'o'].filter(k => (k === 'w' ? cwData.weekly : cwData.monthly)?.length);
}
function bqItems(k) { return (k === 'w' ? cwData?.weekly : cwData?.monthly) || []; }
function playQuizPill() {
    const b = document.getElementById('pview-quiz-pill'); if (!b) return;
    const av = bqAvail(), rec = playRec(), d = playToday();
    b.hidden = !av.length;
    if (av.length) b.innerHTML = (av.length === 2 ? 'Weekly + month quiz' : BQ[av[0]].n) + (av.every(k => rec[k + ':' + d]?.done) ? ' ✓' : ' <span class="c">new</span>');
    if (!av.length && playView === 'quiz' && cwData) setPlayView('crossword');
}
function playQuizBanner() {
    const av = bqAvail(), rec = playRec(), d = playToday();
    const open = av.filter(k => !rec[k + ':' + d]?.done); if (!open.length || playView === 'quiz') return '';
    const txt = open.map(k => `${BQ[k].n} (${bqItems(k).length} questions)`).join(' and ');
    return `<button type="button" class="quiz-banner">${sealIcon()}<span><b>${txt} ready</b><small>${open.includes('o') ? 'The whole month’s news, the biggest quiz of all.' : 'Everything from this week’s news.'} Tap to play.</small></span></button>`;
}
function bqKey(k) { return 'hisab_bq_' + k + '_' + playToday(); }
function bqState(k) { let st = null; try { st = JSON.parse(localStorage.getItem(bqKey(k)) || 'null'); } catch (e) { } return st || { i: 0, ans: [], clue: {}, fifty: {}, hints: 0 }; }
function bqSave(k, st) {
    try { localStorage.setItem(bqKey(k), JSON.stringify(st)); Object.keys(localStorage).filter(x => x.startsWith('hisab_bq_') && !x.endsWith(playToday())).forEach(x => localStorage.removeItem(x)); } catch (e) { }
}
function bqClueText(q) {
    if (q.hint) return q.hint;
    const day = q.day ? edFmtDay(q.day).split(',')[0] : '';
    if (q.tf) return `From ${q.source || 'the news'}${day ? ' on ' + day : ''}${q.topic ? ', about ' + q.topic : ''}.`;
    const ans = q.opts[q.a] || '';
    return `Starts with ${ans[0]}${day ? ', in the news on ' + day : ''}${q.topic ? ' (' + q.topic + ')' : ''}.`;
}
function renderBigQuiz() {
    const host = document.getElementById('quiz-body'); if (!host) return;
    const av = bqAvail();
    if (!av.length) { host.innerHTML = `<div class="card empty-play"><b>No quiz today</b><p class="muted">The weekly quiz comes every Sunday and the big month quiz on the last day of each month.</p></div>`; return; }
    if (!av.includes(bqKind)) bqKind = av[0];
    const k = bqKind, items = bqItems(k), date = playToday(), rec = playRec()[k + ':' + date];
    let st = bqState(k);
    if (rec?.done && !st.done) st = { ...st, done: true, ans: rec.ans || st.ans };
    const modes = av.length > 1 ? `<div class="cw-modes">${av.map(x => `<button type="button" class="filter-pill ${x === k ? 'active' : ''}" data-bq="${x}">${BQ[x].n}${playRec()[x + ':' + date]?.done ? ' ✓' : ''}</button>`).join('')}</div>` : '';
    const right = st.ans.filter((a, i) => a === items[i]?.a).length;
    if (st.done) {
        host.innerHTML = modes + `<div class="play-done">${sealIcon()}<div><b>${right} of ${items.length} right${rec?.pts != null ? ` · +${rec.pts} points` : ''}</b><span>${k === 'w' ? 'Next weekly quiz on Sunday.' : 'Next month quiz on the last day of next month.'} The ones you missed are in Review.</span></div></div>
            <ol class="tf-review">${items.map((q, i) => { const a = st.ans[i]; const cls = a == null ? 'skip' : a === q.a ? 'ok' : 'no'; return `<li class="${cls}"><div class="tf-rv-head"><b>${escapeHTML(q.opts[q.a])}</b><span>${a == null ? 'not answered' : a === q.a ? 'you got it' : 'you said ' + escapeHTML(q.opts[a] || '')}</span></div><p>${escapeHTML(q.q)}</p>${q.why ? `<small>${escapeHTML(q.why)}</small>` : ''}${q.link ? ` <a href="${escapeHTML(q.link)}" target="_blank" rel="noopener noreferrer">Read the story ↗</a>` : ''}</li>`; }).join('')}</ol>`;
        host.querySelectorAll('[data-bq]').forEach(b => b.onclick = () => { bqKind = b.dataset.bq; renderBigQuiz(); });
        return;
    }
    const i = Math.min(st.i, items.length - 1), q = items[i], answered = st.ans[i] != null;
    const hide = new Set(st.fifty[i] || []), bal = playBalance();
    const day = q.day ? edFmtDay(q.day).split(',')[0] : '';
    host.innerHTML = modes + `
        <div class="tf-top"><span>${BQ[k].n} · ${i + 1} / ${items.length}</span><span class="tf-right">${right} right</span></div>
        <div class="tf-time"><i style="width:${(i + (answered ? 1 : 0)) / items.length * 100}%"></i></div>
        <div class="tf-card bq-card"><small class="cw-tags"><em class="${q.scope === 'india' ? 'in' : 'wo'}">${q.scope === 'india' ? 'India' : 'World'}</em>${q.topic ? ' · ' + escapeHTML(q.topic) : ''}${day ? ' · ' + escapeHTML(day) : ''}</small>
            <p>${q.tf ? 'True or false: ' : ''}${escapeHTML(q.q)}</p>
            ${st.clue[i] ? `<div class="cw-hint">Extra clue: ${escapeHTML(bqClueText(q))}</div>` : ''}</div>
        <div class="bq-opts ${q.opts.length === 2 ? 'two' : ''}">${q.opts.map((o, j) => {
            const cls = answered ? (j === q.a ? 'ok' : j === st.ans[i] ? 'no' : 'dim') : hide.has(j) ? 'gone' : '';
            return `<button type="button" class="bq-opt ${cls}" data-o="${j}" ${answered || hide.has(j) ? 'disabled' : ''}>${escapeHTML(o)}</button>`;
        }).join('')}</div>
        ${answered ? `<div class="bq-why">${st.ans[i] === q.a ? '<b>Right.</b> ' : `<b>The answer is ${escapeHTML(q.opts[q.a])}.</b> `}${escapeHTML(q.why || '')} ${q.link ? `<a href="${escapeHTML(q.link)}" target="_blank" rel="noopener noreferrer">Read the story ↗</a>` : ''}</div>
            <button type="button" class="tf-start bq-next">${i + 1 >= items.length ? 'See my score' : 'Next question'}</button>`
        : `<div class="cw-tools bq-help">
            <button type="button" data-help="clue" ${st.clue[i] ? 'disabled' : bal < CW_COST.clue ? 'class="poor"' : ''}>Extra clue <small>${CW_COST.clue} pts</small></button>
            ${q.opts.length > 2 ? `<button type="button" data-help="fifty" ${hide.size ? 'disabled' : bal < BQ[k].fifty ? 'class="poor"' : ''}>50:50 <small>${BQ[k].fifty} pts</small></button>` : ''}
        </div>
        <div class="field-hint">10 points a question, +${BQ[k].bonus} for 80% or more, +${NOHINT_BONUS[k]} if you use no help. You have ${bal} points to spend.</div>`}`;
    host.querySelectorAll('[data-bq]').forEach(b => b.onclick = () => { bqKind = b.dataset.bq; renderBigQuiz(); });
    host.querySelectorAll('.bq-opt').forEach(b => b.onclick = () => {
        const s2 = bqState(k); if (s2.ans[i] != null) return;
        s2.ans[i] = +b.dataset.o; triggerHaptic(s2.ans[i] === q.a ? 8 : [20, 40, 20]); bqSave(k, s2); renderBigQuiz();
    });
    host.querySelector('.bq-next')?.addEventListener('click', () => { const s2 = bqState(k); s2.i = i + 1; bqSave(k, s2); if (s2.i >= items.length) bqFinish(k, s2); else renderBigQuiz(); });
    host.querySelectorAll('[data-help]').forEach(b => b.onclick = () => {
        const s2 = bqState(k);
        if (b.dataset.help === 'clue') { if (!playSpend(CW_COST.clue, 'An extra clue')) return renderBigQuiz(); s2.clue[i] = 1; }
        else {
            if (!playSpend(BQ[k].fifty, '50:50')) return renderBigQuiz();
            const wrong = q.opts.map((_, j) => j).filter(j => j !== q.a); s2.fifty[i] = wrong.sort(() => Math.random() - 0.5).slice(0, 2);
        }
        s2.hints = (s2.hints || 0) + 1; bqSave(k, s2); renderBigQuiz();
    });
}
function bqFinish(k, st) {
    const items = bqItems(k), date = playToday(), rec = playRec();
    st.done = true; bqSave(k, st);
    if (!rec[k + ':' + date]?.done) {
        const c = items.filter((q, i) => st.ans[i] === q.a).length, n = items.length;
        const tp = {}; items.forEach((q, i) => { if (!q.topic) return; const o = tp[q.topic] || (tp[q.topic] = [0, 0]); o[1]++; if (st.ans[i] === q.a) o[0]++; });
        const pts = c * 10 + (n && c / n >= 0.8 ? BQ[k].bonus : 0) + (!st.hints ? NOHINT_BONUS[k] : 0);
        rec[k + ':' + date] = { done: 1, c, n, hints: st.hints || 0, ans: st.ans, tp, pts, at: Date.now() };
        items.forEach((q, i) => { if (st.ans[i] !== q.a) rec['m:' + date + ':' + k + i] = { kind: 'mcq', clue: q.q, answer: q.opts[q.a], explain: q.why || '', link: q.link || '', source: q.source || '', scope: q.scope || '', topic: q.topic || '', date: q.day || date, at: Date.now() }; });
        saveData();
        if (c / n >= 0.8) sealBurst('gain');
        showToast(`${BQ[k].n}: ${c} of ${n} right · +${pts} points`, '✓');
        playAfterResult(k);
    }
    renderBigQuiz(); playQuizPill();
    const rc = document.getElementById('pview-review-count'); if (rc) rc.innerText = playReviewItems().length || '';
}
Object.assign(window, { renderBigQuiz });
