// Radio tab: a personal "station" of podcast episodes and audiobooks, played through Spotify's embed player.
// Self-contained on purpose so it does not touch app.js. It renders when #tab-radio becomes active.
(function () {
    'use strict';

    // Every id below is a real Spotify show/episode id. Audiobooks are Spotify "show" ids too.
    const STATIONS = [
        {
            id: 'history', name: 'Empires & history', freq: '88.1',
            blurb: 'How the world got this way, told slowly.',
            items: [
                { kind: 'episode', id: '5PzZJyc4xhV578ISnLC8dc', title: '1. The East India Company', by: 'Empire: World History', note: 'Dalrymple and Anand on the company that took a subcontinent.' },
                { kind: 'episode', id: '6AeHi8T4D6zgQqzzRkroUw', title: '20. Persia - An Empire in Ashes', by: 'Fall of Civilizations', note: 'A long, atmospheric telling of how Sasanian Persia fell.' },
                { kind: 'show', id: '72qiPaoDRf8HkGKEChvG5q', title: "Dan Carlin's Hardcore History", by: 'Dan Carlin', note: 'Multi-hour deep dives; pick any series and settle in.' },
                { kind: 'show', id: '7Cvsbcjhtur7nplC148TWy', title: 'The Rest Is History', by: 'Tom Holland and Dominic Sandbrook', note: 'Two historians, any era, lots of tangents.' },
            ],
        },
        {
            id: 'muslim', name: 'The Muslim world', freq: '92.7',
            blurb: 'Scholarship on Islamic civilisation, far from the headlines.',
            items: [
                { kind: 'episode', id: '6ogy9eyxZUeU9Egvvr50Xs', title: '378. Baghdad: The Golden Age (Part 3)', by: 'Empire: World History', note: 'The Abbasid capital at its height.' },
                { kind: 'show', id: '7fN6ubruyMGooVcFdgW8ek', title: 'Ottoman History Podcast', by: 'Ottoman History Podcast', note: 'Academics on the Ottoman world and the modern Middle East.' },
                { kind: 'show', id: '2peiZfpV0gwvdPfnyc6diT', title: 'The Making of the Islamic World', by: 'The Making of the Islamic World', note: 'Narrative history from the early caliphates onward.' },
                { kind: 'show', id: '0xOXDHJfF6fYYV4hrlWMfl', title: 'New Books in Islamic Studies', by: 'New Books Network', note: 'Interviews with authors of new research books.' },
            ],
        },
        {
            id: 'ideas', name: 'Ideas', freq: '97.3',
            blurb: 'Philosophy, science and the hidden design of things.',
            items: [
                { kind: 'episode', id: '4i1cHIuY2ZUNrp07IDgr7N', title: 'Achievement society and the rise of narcissism, depression and anxiety (Byung-Chul Han)', by: 'Philosophize This!', note: 'Why we burn ourselves out chasing productivity.' },
                { kind: 'show', id: '2Shpxw7dPoxRJCdfFXTWLE', title: 'Philosophize This!', by: 'Stephen West', note: 'Philosophy from the Presocratics to today, in order.' },
                { kind: 'show', id: '17YfG23eMbfLBaDPqucgzZ', title: 'In Our Time', by: 'BBC Radio 4', note: 'Three experts, one idea, 50 minutes. A huge archive.' },
                { kind: 'show', id: '2VRS1IJCTn2Nlkg33ZVfkM', title: '99% Invisible', by: 'Roman Mars', note: 'The design and architecture nobody notices.' },
            ],
        },
        {
            id: 'books', name: 'Audiobooks', freq: '101.9',
            blurb: 'Whole books for long drives and quiet evenings.',
            items: [
                { kind: 'audiobook', id: '5FPFTP7SCjW2OjUiD9Rji9', title: 'The Silk Roads: A New History of the World', by: 'Peter Frankopan', note: 'World history retold from the East.' },
                { kind: 'audiobook', id: '5XJMdeYxQJ8oqCBGzZO5hn', title: 'The Anarchy', by: 'William Dalrymple', note: 'The relentless rise of the East India Company.' },
                { kind: 'audiobook', id: '5vcFyWLOZf761JpEDzFDXZ', title: 'Lost Islamic History', by: 'Firas Alkhateeb', note: 'Reclaiming Muslim civilisation from the past.' },
                { kind: 'audiobook', id: '5ZNg6O1NIMdxmPBUD70IVp', title: '1491', by: 'Charles C. Mann', note: 'The Americas before Columbus.' },
            ],
        },
    ];

    const MINE_KEY = 'hisab_radio_mine';
    const FOLLOW_KEY = 'hisab_radio_following';
    const NEW_KEY = 'hisab_radio_new';
    function readCache(k) { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v && Array.isArray(v.items) ? v : null; } catch (e) { return null; } }
    const DIAL_KEY = 'hisab_radio_dial';
    const KIND_LABEL = { show: 'Podcast', episode: 'Episode', audiobook: 'Audiobook' };

    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    function loadMine() {
        try { const v = JSON.parse(localStorage.getItem(MINE_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; }
    }
    function saveMine(list) { try { localStorage.setItem(MINE_KEY, JSON.stringify(list)); } catch (e) { /* storage full */ } }

    // Accepts open.spotify.com links (show / episode / audiobook, with or without /intl-xx/) and spotify: URIs.
    function parseSpotifyLink(text) {
        const s = String(text || '').trim();
        let m = s.match(/^spotify:(show|episode|audiobook):([A-Za-z0-9]{22})$/);
        if (!m) m = s.match(/^https?:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(?:embed\/)?(show|episode|audiobook)\/([A-Za-z0-9]{22})/);
        if (!m) return null;
        return { kind: m[1], id: m[2] };
    }

    function stations() {
        const mine = loadMine();
        const list = STATIONS.slice();
        const fol = readCache(FOLLOW_KEY), fresh = readCache(NEW_KEY);
        if (fol && fol.items.length) list.unshift({ id: 'following', name: 'Following', freq: '106.2', blurb: 'The shows you follow on Spotify.', items: fol.items });
        if (fresh && fresh.items.length) list.unshift({ id: 'new', name: 'New from your shows', freq: '107.8', blurb: 'Latest episodes from the shows you follow on Spotify.', items: fresh.items });
        if (mine.length) list.unshift({ id: 'mine', name: 'My picks', freq: '104.5', blurb: 'Shows and episodes you added.', items: mine });
        return list;
    }

    function allItems() { return stations().flatMap(st => st.items.map(it => ({ ...it, station: st.name }))); }

    function dayIndex(d) {
        const dt = d || new Date();
        return Math.floor(Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate()) / 86400000);
    }

    // Same pick all day, changes at local midnight. Episodes and audiobooks are preferred over whole shows.
    function onAirToday(d) {
        const pool = allItems().filter(it => it.kind !== 'show');
        const list = pool.length ? pool : allItems();
        return list[dayIndex(d) % list.length];
    }

    function embedPath(it) { return (it.kind === 'audiobook' ? 'show' : it.kind) + '/' + it.id; }
    function openUrl(it) { return 'https://open.spotify.com/' + embedPath(it); }
    function embedHtml(it, tall) {
        const h = tall ? 232 : 152;
        return `<iframe class="radio-embed" title="${esc(it.title)} on Spotify" src="https://open.spotify.com/embed/${embedPath(it)}?utm_source=generator&theme=0" height="${h}" loading="lazy" frameborder="0" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"></iframe>`;
    }

    function cardHtml(it, idx, stationId) {
        const own = stationId === 'mine';
        return `<div class="radio-card" data-idx="${idx}">
            <div class="radio-card-top">
                <span class="radio-kind">${esc(KIND_LABEL[it.kind] || 'Podcast')}</span>
                ${own ? `<button class="radio-remove" data-remove="${idx}" aria-label="Remove">${'×'}</button>` : ''}
            </div>
            <div class="radio-card-title">${esc(it.title)}</div>
            ${it.by ? `<div class="radio-card-by">${esc(it.by)}</div>` : ''}
            ${it.note ? `<div class="radio-card-note">${esc(it.note)}</div>` : ''}
            <div class="radio-card-player"></div>
            <div class="radio-card-actions">
                <button class="btn-sm radio-play" data-play="${idx}"><svg class="icon icon-sm"><use href="#i-play"/></svg>Play here</button>
                <a class="btn-sm btn-ghost" href="${openUrl(it)}" target="_blank" rel="noopener">Open in Spotify</a>
            </div>
        </div>`;
    }

    let rendered = false;

    // ---------- Spotify account (Web API, PKCE sign-in: no server and no secret needed) ----------
    // Saf creates a Spotify developer app once and pastes its Client ID here (Client IDs are not secret).
    const SPOTIFY_CLIENT_ID = '';
    const CID_KEY = 'hisab_spotify_client_id', AUTH_KEY = 'hisab_spotify_auth', PKCE_KEY = 'hisab_spotify_pkce';
    const SCOPES = 'user-library-read user-follow-read user-read-playback-position';
    const SP = {
        clientId() { return (localStorage.getItem(CID_KEY) || SPOTIFY_CLIENT_ID || '').trim(); },
        redirectUri() { return location.origin + '/'; },
        auth() { try { return JSON.parse(localStorage.getItem(AUTH_KEY) || 'null'); } catch (e) { return null; } },
        connected() { return !!(this.auth() && this.auth().refresh); },
        b64url(buf) { return btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); },
        async connect() {
            const verifier = this.b64url(crypto.getRandomValues(new Uint8Array(48)));
            const challenge = this.b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
            const state = this.b64url(crypto.getRandomValues(new Uint8Array(12)));
            localStorage.setItem(PKCE_KEY, JSON.stringify({ verifier, state }));
            const q = new URLSearchParams({ response_type: 'code', client_id: this.clientId(), scope: SCOPES, redirect_uri: this.redirectUri(), state, code_challenge_method: 'S256', code_challenge: challenge });
            location.assign('https://accounts.spotify.com/authorize?' + q);
        },
        async token(body) {
            const r = await fetch('https://accounts.spotify.com/api/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: this.clientId(), ...body }) });
            const j = await r.json().catch(() => ({}));
            if (!r.ok || !j.access_token) throw new Error(j.error_description || j.error || ('HTTP ' + r.status));
            const old = this.auth() || {};
            const a = { access: j.access_token, refresh: j.refresh_token || old.refresh, exp: Date.now() + (j.expires_in || 3600) * 1000 - 60000 };
            localStorage.setItem(AUTH_KEY, JSON.stringify(a));
            return a;
        },
        // Runs on page load: finishes the sign-in when Spotify sends the browser back with ?code=…
        async handleRedirect() {
            const q = new URLSearchParams(location.search);
            if (!q.has('state') || !(q.has('code') || q.has('error'))) return;
            let saved = null; try { saved = JSON.parse(localStorage.getItem(PKCE_KEY) || 'null'); } catch (e) { }
            if (!saved || saved.state !== q.get('state')) return;
            localStorage.removeItem(PKCE_KEY);
            history.replaceState(null, '', location.pathname + '#radio');
            localStorage.setItem('hisab_active_tab', 'radio');
            if (q.get('error')) { this.lastError = 'Spotify sign-in was cancelled (' + q.get('error') + ').'; }
            else {
                try { await this.token({ grant_type: 'authorization_code', code: q.get('code'), redirect_uri: this.redirectUri(), code_verifier: saved.verifier }); await syncFollowing(true); }
                catch (e) { this.lastError = 'Spotify sign-in failed: ' + e.message; }
            }
            if (typeof window.switchTab === 'function') window.switchTab('radio');
            if (rendered) render();
        },
        async api(path) {
            let a = this.auth();
            if (!a) throw new Error('not connected');
            if (Date.now() > a.exp) a = await this.token({ grant_type: 'refresh_token', refresh_token: a.refresh });
            let r = await fetch('https://api.spotify.com/v1' + path, { headers: { Authorization: 'Bearer ' + a.access } });
            if (r.status === 401) { a = await this.token({ grant_type: 'refresh_token', refresh_token: a.refresh }); r = await fetch('https://api.spotify.com/v1' + path, { headers: { Authorization: 'Bearer ' + a.access } }); }
            if (r.status === 403) throw new Error('Spotify refused (403). The account may need Premium, or be added under User Management in your Spotify developer app.');
            if (!r.ok) throw new Error('Spotify error ' + r.status);
            return r.json();
        },
        disconnect() { [AUTH_KEY, FOLLOW_KEY, NEW_KEY].forEach(k => localStorage.removeItem(k)); },
    };

    function clip(t, n) { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; }

    // Pull followed shows (and their newest episodes) into two stations. Cached for 6 hours.
    async function syncFollowing(force) {
        if (!SP.connected()) return;
        const fol = readCache(FOLLOW_KEY);
        if (!force && fol && Date.now() - fol.at < 6 * 3600 * 1000) return;
        const shows = [];
        for (let off = 0; off < 200; off += 50) {
            const j = await SP.api('/me/shows?limit=50&offset=' + off);
            (j.items || []).forEach(x => x.show && shows.push(x.show));
            if (!j.next) break;
        }
        const items = shows.map(sh => ({ kind: 'show', id: sh.id, title: sh.name, by: sh.publisher || '', note: clip(sh.description, 110) }));
        localStorage.setItem(FOLLOW_KEY, JSON.stringify({ at: Date.now(), items }));
        const eps = [];
        await Promise.all(shows.slice(0, 25).map(async sh => {
            try {
                const j = await SP.api('/shows/' + sh.id + '/episodes?limit=2');
                (j.items || []).filter(Boolean).forEach(e => eps.push({ kind: 'episode', id: e.id, title: e.name, by: sh.name, note: (e.release_date || '') + (e.duration_ms ? ' · ' + Math.round(e.duration_ms / 60000) + ' min' : ''), date: e.release_date || '' }));
            } catch (e) { /* skip one show */ }
        }));
        eps.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
        localStorage.setItem(NEW_KEY, JSON.stringify({ at: Date.now(), items: eps.slice(0, 30) }));
    }

    async function searchSpotify(q) {
        const j = await SP.api('/search?' + new URLSearchParams({ q, type: 'show,episode,audiobook', limit: '10', market: 'from_token' }));
        const out = [];
        (j.shows?.items || []).filter(Boolean).forEach(x => out.push({ kind: 'show', id: x.id, title: x.name, by: x.publisher || '', note: clip(x.description, 100) }));
        (j.episodes?.items || []).filter(Boolean).forEach(x => out.push({ kind: 'episode', id: x.id, title: x.name, by: x.release_date || '', note: clip(x.description, 100) }));
        (j.audiobooks?.items || []).filter(Boolean).forEach(x => out.push({ kind: 'audiobook', id: x.id, title: x.name, by: (x.authors || []).map(a => a.name).join(', '), note: clip(x.description, 100) }));
        return out;
    }

    function spotifyPanelHtml() {
        if (!SP.connected()) {
            const cid = SP.clientId();
            return `<div class="radio-sp">
                <div class="radio-sp-head"><b>Connect your Spotify</b><span>Search all podcasts and bring in the shows you follow.</span></div>
                ${SP.lastError ? `<div class="radio-add-msg">${esc(SP.lastError)}</div>` : ''}
                ${cid ? `<button class="btn-sm radio-sp-connect" data-sp="connect">Connect Spotify</button>
                         <button class="btn-sm btn-ghost" data-sp="reset-id">Change Client ID</button>`
                      : `<div class="radio-sp-setup">One-time setup: create an app at developer.spotify.com, add this Redirect URI to it, then paste the app's Client ID.
                            <code>${esc(SP.redirectUri())}</code>
                            <div class="radio-add-row"><input id="radio-sp-cid" placeholder="Spotify Client ID" aria-label="Spotify Client ID"><button class="btn-sm" data-sp="save-id">Save</button></div></div>`}
            </div>`;
        }
        const fol = readCache(FOLLOW_KEY);
        return `<div class="radio-sp">
            <form class="radio-search" autocomplete="off">
                <div class="radio-add-row">
                    <input type="search" id="radio-search-input" placeholder="Search podcasts, episodes and audiobooks" aria-label="Search Spotify">
                    <button type="submit" class="btn-sm">Search</button>
                </div>
            </form>
            <div id="radio-search-results"></div>
            <div class="radio-sp-foot">
                <span>Spotify connected${fol ? ' · ' + fol.items.length + ' followed shows' : ''}</span>
                <button class="btn-sm btn-ghost" data-sp="refresh">Refresh my shows</button>
                <button class="btn-sm btn-ghost" data-sp="disconnect">Disconnect</button>
            </div>
            ${SP.lastError ? `<div class="radio-add-msg">${esc(SP.lastError)}</div>` : ''}
        </div>`;
    }

    function addToMine(it) {
        const mine = loadMine();
        if (mine.some(m => m.id === it.id)) return false;
        mine.unshift({ kind: it.kind, id: it.id, title: it.title, by: it.by || '', note: it.note || '' });
        saveMine(mine);
        return true;
    }

    function bindSpotifyPanel(root) {
        root.querySelectorAll('[data-sp]').forEach(b => b.addEventListener('click', async () => {
            const what = b.dataset.sp;
            SP.lastError = '';
            if (what === 'save-id') {
                const v = (document.getElementById('radio-sp-cid').value || '').trim();
                if (!/^[0-9a-f]{32}$/i.test(v)) { SP.lastError = 'A Client ID is 32 letters and numbers, from your app\'s page on developer.spotify.com.'; return render(); }
                localStorage.setItem(CID_KEY, v); return render();
            }
            if (what === 'reset-id') { localStorage.removeItem(CID_KEY); return render(); }
            if (what === 'connect') return SP.connect();
            if (what === 'disconnect') { SP.disconnect(); return render(); }
            if (what === 'refresh') {
                b.disabled = true; b.textContent = 'Refreshing…';
                try { await syncFollowing(true); localStorage.setItem(DIAL_KEY, 'new'); } catch (e) { SP.lastError = e.message; }
                return render();
            }
        }));
        const form = root.querySelector('.radio-search');
        if (!form) return;
        form.addEventListener('submit', async e => {
            e.preventDefault();
            const q = document.getElementById('radio-search-input').value.trim();
            const box = document.getElementById('radio-search-results');
            if (!q) return;
            box.innerHTML = '<div class="radio-station-blurb">Searching…</div>';
            try {
                const res = await searchSpotify(q);
                if (!res.length) { box.innerHTML = '<div class="radio-station-blurb">Nothing found.</div>'; return; }
                box.innerHTML = `<div class="radio-results">${res.map((it, i) => `<div class="radio-result">
                    <div class="grow"><span class="radio-kind">${esc(KIND_LABEL[it.kind])}</span><div class="radio-card-title">${esc(it.title)}</div>
                    ${it.by ? `<div class="radio-card-by">${esc(it.by)}</div>` : ''}${it.note ? `<div class="radio-card-note">${esc(it.note)}</div>` : ''}</div>
                    <div class="radio-result-actions"><button class="btn-sm" data-rplay="${i}"><svg class="icon icon-sm"><use href="#i-play"/></svg>Play</button>
                    <button class="btn-sm btn-ghost" data-radd="${i}">+ My picks</button></div></div>`).join('')}</div>`;
                box.querySelectorAll('[data-rplay]').forEach(b => b.addEventListener('click', () => {
                    deck.queue = res.map(x => ({ ...x, station: 'Search' })); deck.pos = +b.dataset.rplay;
                    deck.load(deck.queue[deck.pos], true);
                    document.querySelector('#tab-radio .radio-onair')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }));
                box.querySelectorAll('[data-radd]').forEach(b => b.addEventListener('click', () => {
                    b.textContent = addToMine(res[+b.dataset.radd]) ? 'Added' : 'Already added'; b.disabled = true;
                }));
            } catch (err) { box.innerHTML = `<div class="radio-add-msg">${esc(err.message)}</div>`; }
        });
    }

    function fmt(ms) {
        const t = Math.max(0, Math.round((ms || 0) / 1000)), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, sec = t % 60;
        return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(sec).padStart(2, '0');
    }

    // One player ("deck") for the whole tab, driven by Spotify's iFrame API so the buttons can seek and skip.
    // Spotify's embed has no playback-speed control; Speed opens the item in the Spotify app instead.
    const API_URL = 'https://open.spotify.com/embed/iframe-api/v1';
    const deck = {
        api: null, ctl: null, current: null, queue: [], pos: 0, state: { position: 0, duration: 0, isPaused: true }, wantPlay: false, apiFailed: false,
        uri(it) { return 'spotify:' + (it.kind === 'audiobook' ? 'show' : it.kind) + ':' + it.id; },
        loadApi() {
            if (this.api || this.loading) return;
            this.loading = true;
            const prev = window.onSpotifyIframeApiReady;
            window.onSpotifyIframeApiReady = api => { this.api = api; if (typeof prev === 'function') prev(api); this.mount(this.current); };
            const sc = document.createElement('script');
            sc.src = API_URL; sc.async = true;
            sc.onerror = () => { this.apiFailed = true; this.mount(this.current); };
            document.head.appendChild(sc);
        },
        mount(it, list) {
            if (!it) return;
            if (list && !this.queue.length) { this.queue = list.flatMap(st => st.items.map(x => ({ ...x, station: st.name }))); this.pos = Math.max(0, this.queue.findIndex(x => x.id === it.id)); }
            this.current = it;
            const slot = document.getElementById('radio-deck-slot');
            if (!slot) return;
            this.showMeta(it);
            if (this.apiFailed) { slot.innerHTML = embedHtml(it, true); this.ctl = null; this.syncUi(); return; }
            if (!this.api) { slot.innerHTML = '<div class="radio-embed radio-embed-wait"></div>'; this.loadApi(); return; }
            // render() replaced the DOM: build a fresh controller in the new slot.
            if (this.ctl && this.ctlSlot === slot) return;
            const el = document.createElement('div'); slot.innerHTML = ''; slot.appendChild(el);
            this.ctlSlot = slot; this.ctl = null;
            this.api.createController(el, { uri: this.uri(it), width: '100%', height: 232 }, c => {
                this.ctl = c;
                c.addListener('playback_update', e => { this.state = e.data || this.state; this.syncUi(); this.maybeAdvance(); });
                c.addListener('ready', () => { if (this.wantPlay) { this.wantPlay = false; c.play(); } });
            });
        },
        load(it, play) {
            this.current = it; this.showMeta(it); this.ended = false;
            this.state = { position: 0, duration: 0, isPaused: true };
            if (this.ctl) { this.ctl.loadUri(this.uri(it)); if (play) setTimeout(() => this.ctl && this.ctl.play(), 600); }
            else { this.wantPlay = !!play; this.ctlSlot = null; this.mount(it); }
            this.syncUi();
        },
        showMeta(it) {
            const t = document.getElementById('radio-now-title'), b = document.getElementById('radio-now-by'), sp = document.getElementById('radio-speed-link');
            if (t) t.textContent = it.title; if (b) b.textContent = it.by || '';
            if (sp) sp.href = openUrl(it);
            const meta = document.querySelector('#tab-radio .radio-onair-meta'), live = document.querySelector('#tab-radio .radio-live');
            if (meta) meta.textContent = it.station || '';
            if (live && it.id !== onAirToday().id) live.lastChild.textContent = 'Now playing';
        },
        control(what) {
            const c = this.ctl, pos = Math.floor((this.state.position || 0) / 1000);
            if (what === 'next') return this.next(true);
            if (!c) return;
            if (what === 'toggle') { if (this.state.position > 0 || !this.state.isPaused) c.togglePlay(); else c.resume(); }
            else if (what === 'back') c.seek(Math.max(0, pos - 15));
            else if (what === 'fwd') { const dur = Math.floor((this.state.duration || 0) / 1000); c.seek(dur ? Math.min(dur - 1, pos + 30) : pos + 30); }
        },
        next(play) {
            if (!this.queue.length) return;
            this.pos = (this.pos + 1) % this.queue.length;
            this.load(this.queue[this.pos], play);
        },
        // Radio behaviour: when an episode finishes, move on to the next one.
        maybeAdvance() {
            const s = this.state;
            if (!this.ended && s.duration > 0 && s.position >= s.duration - 1500 && s.isPaused) { this.ended = true; this.next(true); }
        },
        syncUi() {
            const ico = document.getElementById('radio-toggle-ico'), tm = document.getElementById('radio-time');
            if (ico) ico.textContent = this.state.isPaused ? '▶' : '❚❚';
            if (tm) tm.textContent = this.state.duration ? fmt(this.state.position) + ' / ' + fmt(this.state.duration) : '';
            document.querySelectorAll('.radio-ctl[data-ctl]').forEach(b => { if (b.dataset.ctl !== 'next') b.disabled = !this.ctl; });
        },
    };

    function render() {
        const root = document.getElementById('radio-body');
        if (!root) return;
        const list = stations();
        let dial = localStorage.getItem(DIAL_KEY) || list[0].id;
        if (!list.some(s => s.id === dial)) dial = list[0].id;
        const st = list.find(s => s.id === dial);
        const air = onAirToday();
        // Keep the playing deck alive across re-renders (changing station must not stop the audio).
        const oldDeck = root.querySelector('.radio-onair');

        root.innerHTML = `
            <div class="radio-onair">
                <div class="radio-onair-head">
                    <span class="radio-live"><i></i>On air today</span>
                    <span class="radio-onair-meta">${esc(air.station)}</span>
                </div>
                <div class="radio-onair-title" id="radio-now-title">${esc(air.title)}</div>
                <div class="radio-onair-by" id="radio-now-by">${esc(air.by || '')}</div>
                <div id="radio-deck-slot"></div>
                <div class="radio-controls" role="group" aria-label="Player controls">
                    <button class="radio-ctl" data-ctl="back" aria-label="Back 15 seconds"><span class="ico">↺</span><span>15</span></button>
                    <button class="radio-ctl main" data-ctl="toggle" aria-label="Play or pause"><span class="ico" id="radio-toggle-ico">▶</span></button>
                    <button class="radio-ctl" data-ctl="fwd" aria-label="Forward 30 seconds"><span class="ico">↻</span><span>30</span></button>
                    <button class="radio-ctl" data-ctl="next" aria-label="Next episode"><span class="ico">⏭</span><span>Next</span></button>
                    <a class="radio-ctl" id="radio-speed-link" href="${openUrl(air)}" target="_blank" rel="noopener" title="Spotify's web player has no speed setting. Open in the Spotify app to change speed."><span class="ico">1×</span><span>Speed</span></a>
                </div>
                <div class="radio-time" id="radio-time"></div>
            </div>
            ${spotifyPanelHtml()}
            <div class="radio-dial" role="tablist" aria-label="Stations">
                ${list.map(s => `<button role="tab" class="radio-freq ${s.id === dial ? 'active' : ''}" data-dial="${s.id}" aria-selected="${s.id === dial}">
                    <span class="f">${s.freq}</span><span class="n">${esc(s.name)}</span></button>`).join('')}
            </div>
            <div class="radio-station-blurb">${esc(st.blurb)}</div>
            <div class="radio-grid">${st.items.map((it, i) => cardHtml(it, i, st.id)).join('')}</div>
            <form class="radio-add" autocomplete="off">
                <div class="radio-add-label">Add a podcast you follow</div>
                <div class="radio-add-row">
                    <input type="url" id="radio-add-input" placeholder="Paste a Spotify show, episode or audiobook link" aria-label="Spotify link">
                    <button type="submit" class="btn-sm">Add</button>
                </div>
                <div class="radio-add-msg" id="radio-add-msg" role="status"></div>
            </form>`;

        root.querySelectorAll('[data-dial]').forEach(b => b.addEventListener('click', () => {
            localStorage.setItem(DIAL_KEY, b.dataset.dial); render();
        }));
        root.querySelectorAll('[data-play]').forEach(b => b.addEventListener('click', () => {
            const i = +b.dataset.play;
            deck.queue = st.items.map(it => ({ ...it, station: st.name }));
            deck.pos = i;
            deck.load(deck.queue[i], true);
            document.getElementById('radio-deck-slot')?.closest('.radio-onair')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }));
        if (oldDeck) root.querySelector('.radio-onair').replaceWith(oldDeck);
        else root.querySelectorAll('[data-ctl]').forEach(b => b.addEventListener('click', () => deck.control(b.dataset.ctl)));
        deck.mount(deck.current || air, list);
        bindSpotifyPanel(root);
        if (SP.connected()) syncFollowing(false).then(() => { if (!readCache(FOLLOW_KEY) || list.length !== stations().length) render(); }).catch(e => { SP.lastError = e.message; });
        root.querySelectorAll('[data-remove]').forEach(b => b.addEventListener('click', () => {
            const mine = loadMine(); mine.splice(+b.dataset.remove, 1); saveMine(mine); render();
        }));
        root.querySelector('.radio-add').addEventListener('submit', e => {
            e.preventDefault();
            const input = document.getElementById('radio-add-input');
            const msg = document.getElementById('radio-add-msg');
            const p = parseSpotifyLink(input.value);
            if (!p) { msg.textContent = 'That does not look like a Spotify show, episode or audiobook link.'; return; }
            const mine = loadMine();
            if (mine.some(m => m.id === p.id)) { msg.textContent = 'Already in My picks.'; return; }
            mine.unshift({ kind: p.kind, id: p.id, title: KIND_LABEL[p.kind] + ' from Spotify', by: '', note: '' });
            saveMine(mine);
            localStorage.setItem(DIAL_KEY, 'mine');
            render();
            fillTitle(p);
        });
        rendered = true;
    }

    // Look up the real title with Spotify's public oEmbed endpoint (no sign-in needed).
    function fillTitle(p) {
        if (typeof fetch !== 'function') return;
        fetch('https://open.spotify.com/oembed?url=' + encodeURIComponent('https://open.spotify.com/' + (p.kind === 'audiobook' ? 'show' : p.kind) + '/' + p.id))
            .then(r => r.ok ? r.json() : null)
            .then(j => {
                if (!j || !j.title) return;
                const mine = loadMine();
                const it = mine.find(m => m.id === p.id);
                if (!it) return;
                it.title = j.title; saveMine(mine);
                if (document.getElementById('tab-radio')?.classList.contains('active')) render();
            })
            .catch(() => { });
    }

    function watch() {
        const tab = document.getElementById('tab-radio');
        if (!tab) return;
        let wasActive = false;
        const maybe = () => {
            const on = tab.classList.contains('active');
            if (on && !wasActive) render();
            wasActive = on;
        };
        new MutationObserver(maybe).observe(tab, { attributes: true, attributeFilter: ['class'] });
        maybe();
    }

    window.HisabRadio = { STATIONS, parseSpotifyLink, onAirToday, render, deck, SP, isRendered: () => rendered };
    SP.handleRedirect().catch(() => { });
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch();
})();
