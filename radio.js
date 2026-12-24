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
    const KIND_LABEL = { show: 'Podcast', episode: 'Episode', audiobook: 'Audiobook', youtube: 'YouTube' };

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

    // YouTube and YouTube Music links: videos, shorts, live and playlists.
    function parseYouTubeLink(text) {
        let u; try { u = new URL(String(text || '').trim()); } catch (e) { return null; }
        const host = u.hostname.replace(/^www\.|^m\./, '');
        if (!['youtube.com', 'music.youtube.com', 'youtu.be', 'youtube-nocookie.com'].includes(host)) return null;
        const okId = v => /^[A-Za-z0-9_-]{11}$/.test(v || '') ? v : '';
        let vid = '', list = /^[A-Za-z0-9_-]{10,64}$/.test(u.searchParams.get('list') || '') ? u.searchParams.get('list') : '';
        if (host === 'youtu.be') vid = okId(u.pathname.slice(1));
        else if (u.pathname === '/watch') vid = okId(u.searchParams.get('v'));
        else { const m = u.pathname.match(/^\/(?:shorts|live|embed)\/([A-Za-z0-9_-]{11})/); if (m) vid = m[1]; }
        if (!vid && !list) return null;
        if (list && /^(RD|LL|WL)/.test(list)) list = ''; // radio mixes and private lists can't be embedded
        if (!vid && !list) return null;
        return { kind: 'youtube', id: vid || list, vid, list, music: host === 'music.youtube.com' };
    }

    // "Saved for later": Hisab's own save button + a YouTube playlist named Later. Only the last 14 days show.
    const LATER_KEY = 'hisab_radio_later', LATER_DAYS = 14, LATER_RE = /^(later|watch later|saved for later|save for later|hisab)$/i;
    const laterCutoff = () => Date.now() - LATER_DAYS * 86400000;
    function loadLater() {
        let v = []; try { v = JSON.parse(localStorage.getItem(LATER_KEY) || '[]'); } catch (e) { }
        if (!Array.isArray(v)) v = [];
        const keep = v.filter(x => x && x.savedAt >= laterCutoff());
        if (keep.length !== v.length) try { localStorage.setItem(LATER_KEY, JSON.stringify(keep)); } catch (e) { }
        return keep;
    }
    function isLater(id) { return loadLater().some(x => x.id === id); }
    function toggleLater(it) {
        const v = loadLater(), i = v.findIndex(x => x.id === it.id);
        if (i >= 0) v.splice(i, 1);
        else v.unshift({ kind: it.kind, id: it.id, vid: it.vid, list: it.list, title: it.title, by: it.by || '', note: it.note || '', savedAt: Date.now() });
        try { localStorage.setItem(LATER_KEY, JSON.stringify(v)); } catch (e) { }
        return i < 0;
    }
    function laterItems() {
        const own = loadLater().map(x => ({ ...x, note: 'Saved ' + new Date(x.savedAt).toISOString().slice(0, 10) + ' in Hisab' }));
        const yc = ytCache();
        const fromYT = ((yc && yc.later) || []).filter(x => Date.parse(x.addedAt) >= laterCutoff() && !own.some(o => o.id === x.id));
        return [...own, ...fromYT].sort((a, b) => (Date.parse(b.addedAt) || b.savedAt || 0) - (Date.parse(a.addedAt) || a.savedAt || 0));
    }

    function stations() {
        const mine = loadMine();
        const list = STATIONS.slice();
        const yc = ytCache();
        if (yc) {
            if (yc.playlists.length) list.unshift({ id: 'yt-lists', name: 'My YouTube playlists', freq: '99.9', blurb: 'Your playlists on YouTube.', items: yc.playlists });
            if (yc.channels.length) list.unshift({ id: 'yt-channels', name: 'My channels', freq: '99.5', blurb: 'Channels you subscribe to on YouTube. Each plays its latest uploads.', items: yc.channels });
        }
        const later = laterItems();
        list.unshift({ id: 'later', name: 'Saved for later', freq: '98.7', blurb: later.length ? `What you saved in the last ${LATER_DAYS} days. Older items drop off by themselves.` : `Nothing saved in the last ${LATER_DAYS} days. Tap "Save for later" on anything here, or save videos to a YouTube playlist named "Later".`, items: later });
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

    function embedPath(it) {
        if (it.kind === 'youtube') return ''; return (it.kind === 'audiobook' ? 'show' : it.kind) + '/' + it.id; }
    function openUrl(it) {
        if (it.kind === 'youtube') return it.vid ? 'https://www.youtube.com/watch?v=' + it.vid + (it.list ? '&list=' + it.list : '') : 'https://www.youtube.com/playlist?list=' + it.list;
        return 'https://open.spotify.com/' + embedPath(it);
    }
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
                <a class="btn-sm btn-ghost" href="${openUrl(it)}" target="_blank" rel="noopener">Open in ${it.kind === 'youtube' ? 'YouTube' : 'Spotify'}</a>
                ${it.addedAt ? '' : `<button class="btn-sm btn-ghost radio-later ${isLater(it.id) ? 'on' : ''}" data-later="${idx}">${isLater(it.id) ? '✓ Saved' : '+ Save for later'}</button>`}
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

    // ---------- YouTube account (uses Hisab's Google sign-in with a read-only YouTube scope) ----------
    const YT_SCOPE = 'https://www.googleapis.com/auth/youtube.readonly', YT_TOKEN_KEY = 'hisab_yt_token', YT_CACHE_KEY = 'hisab_yt_cache';
    const YT_ENABLE_URL = 'https://console.cloud.google.com/apis/library/youtube.googleapis.com?project=hisab-1127d';
    function ytCache() { try { const v = JSON.parse(localStorage.getItem(YT_CACHE_KEY) || 'null'); return v && Array.isArray(v.channels) ? v : null; } catch (e) { return null; } }
    let ytError = '';
    async function ytApi(path, interactive) {
        const tok = async force => {
            if (!force) { try { const t = JSON.parse(sessionStorage.getItem(YT_TOKEN_KEY) || 'null'); if (t && t.exp > Date.now() + 60000) return t.token; } catch (e) { } }
            if (!interactive) throw new Error('needs-sign-in');
            return ytSignIn(force);
        };
        let t = await tok(false);
        let r = await fetch('https://www.googleapis.com/youtube/v3/' + path, { headers: { Authorization: 'Bearer ' + t } });
        if (r.status === 401 && interactive) { t = await tok(true); r = await fetch('https://www.googleapis.com/youtube/v3/' + path, { headers: { Authorization: 'Bearer ' + t } }); }
        if (!r.ok) {
            let msg = ''; try { msg = (await r.json()).error.message || ''; } catch (e) { }
            if (r.status === 403 && /not been used|disabled|accessNotConfigured/i.test(msg)) throw new Error('enable-api');
            throw new Error(msg || ('YouTube error ' + r.status));
        }
        return r.json();
    }
    // Only one Google pop-up at a time: a second one would cancel the first (auth/cancelled-popup-request).
    let ytSigning = null;
    function ytSignIn(force) {
        if (!ytSigning) {
            if (typeof window.__googleToken !== 'function') return Promise.reject(new Error('Google sign-in is not ready yet.'));
            ytSigning = window.__googleToken(YT_SCOPE, YT_TOKEN_KEY, force).finally(() => { ytSigning = null; });
        }
        return ytSigning;
    }
    async function ytAll(path, max, interactive) {
        const out = []; let page = '';
        do {
            const j = await ytApi(path + (page ? '&pageToken=' + encodeURIComponent(page) : ''), interactive);
            out.push(...(j.items || []));
            page = j.nextPageToken || '';
        } while (page && out.length < max);
        return out;
    }
    async function syncYouTube(interactive) {
        if (interactive) await ytSignIn(false); // one pop-up first, then every call below reuses that token
        const [lists, subs] = await Promise.all([
            ytAll('playlists?part=snippet,contentDetails&mine=true&maxResults=50', 200, interactive),
            ytAll('subscriptions?part=snippet&mine=true&maxResults=50&order=relevance', 300, interactive),
        ]);
        const playlists = lists.map(p => ({ kind: 'youtube', id: p.id, vid: '', list: p.id, title: p.snippet.title, by: (p.contentDetails?.itemCount ?? '') + ' videos', note: clip(p.snippet.description, 100) }));
        const channels = subs.map(x => {
            const cid = x.snippet.resourceId?.channelId || '';
            const up = cid.startsWith('UC') ? 'UU' + cid.slice(2) : '';
            return up && { kind: 'youtube', id: up, vid: '', list: up, title: x.snippet.title, by: 'YouTube channel', note: clip(x.snippet.description, 100) };
        }).filter(Boolean);
        const fresh = [];
        await Promise.all(channels.slice(0, 40).map(async ch => {
            try {
                const j = await ytApi('playlistItems?part=snippet&maxResults=2&playlistId=' + ch.list, interactive);
                (j.items || []).forEach(v => {
                    const vid = v.snippet.resourceId?.videoId; if (!vid) return;
                    fresh.push({ kind: 'youtube', id: vid, vid, list: '', title: v.snippet.title, by: ch.title, note: (v.snippet.publishedAt || '').slice(0, 10), date: v.snippet.publishedAt || '' });
                });
            } catch (e) { /* skip one channel */ }
        }));
        fresh.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
        const later = [];
        for (const pl of lists.filter(p => LATER_RE.test((p.snippet.title || '').trim()))) {
            try {
                const items = await ytAll('playlistItems?part=snippet&maxResults=50&playlistId=' + pl.id, 200, false);
                items.forEach(v => {
                    const vid = v.snippet.resourceId?.videoId; if (!vid) return;
                    later.push({ kind: 'youtube', id: vid, vid, list: '', title: v.snippet.title, by: v.snippet.videoOwnerChannelTitle || '', note: 'Added ' + (v.snippet.publishedAt || '').slice(0, 10) + ' to "' + pl.snippet.title + '"', addedAt: v.snippet.publishedAt || '' });
                });
            } catch (e) { /* skip */ }
        }
        localStorage.setItem(YT_CACHE_KEY, JSON.stringify({ at: Date.now(), playlists, channels, fresh: fresh.slice(0, 40), later }));
    }
    async function searchYouTube(q) {
        const j = await ytApi('search?' + new URLSearchParams({ part: 'snippet', q, maxResults: '10', type: 'video,playlist,channel', safeSearch: 'moderate' }), true);
        return (j.items || []).map(x => {
            const sn = x.snippet || {}, id = x.id || {};
            if (id.videoId) return { kind: 'youtube', id: id.videoId, vid: id.videoId, list: '', title: sn.title, by: sn.channelTitle, note: (sn.publishedAt || '').slice(0, 10) };
            if (id.playlistId) return { kind: 'youtube', id: id.playlistId, vid: '', list: id.playlistId, title: sn.title, by: sn.channelTitle + ' · playlist', note: '' };
            if (id.channelId && id.channelId.startsWith('UC')) { const up = 'UU' + id.channelId.slice(2); return { kind: 'youtube', id: up, vid: '', list: up, title: sn.title, by: 'YouTube channel', note: clip(sn.description, 90) }; }
            return null;
        }).filter(Boolean);
    }
    function googleErrorText(e) {
        const code = (e && e.code) || '', msg = (e && e.message) || String(e);
        if (code === 'auth/popup-blocked') return 'The browser blocked the Google pop-up. Allow pop-ups for this site and try again.';
        if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return 'The Google window was closed before you allowed access. On "Google hasn\'t verified this app", press Advanced, then Go to hisab-1127d.';
        if (code === 'auth/unauthorized-domain') return 'Google sign-in is not allowed on this address. Use hisab-tracker.vercel.app.';
        if (code === 'auth/user-mismatch') return 'Pick the same Google account you are signed in to Hisab with.';
        return (msg || 'Google sign-in failed') + (code && !msg.includes(code) ? ' (' + code + ')' : '');
    }
    function ytPanelHtml() {
        const yc = ytCache();
        const err = ytError === 'enable-api'
            ? `<div class="radio-add-msg">YouTube access is switched off for Hisab's Google project. <a href="${YT_ENABLE_URL}" target="_blank" rel="noopener">Turn on "YouTube Data API v3"</a>, wait a minute, then press the button again.</div>`
            : ytError ? `<div class="radio-add-msg">${esc(ytError)}</div>` : '';
        return `<div class="radio-sp radio-ytp">
            <div class="radio-sp-head"><b>YouTube</b><span>${yc ? `${yc.channels.length} channels and ${yc.playlists.length} playlists from your account.` : 'Bring in the channels you subscribe to and your playlists. Uses your Google sign-in, read-only.'}</span></div>
            ${yc ? `<form class="radio-search radio-yt-search" autocomplete="off"><div class="radio-add-row">
                    <input type="search" id="radio-yt-input" placeholder="Search YouTube" aria-label="Search YouTube"><button type="submit" class="btn-sm">Search</button></div></form>
                    <div id="radio-yt-results"></div>` : ''}
            <div class="radio-sp-foot">
                <button class="btn-sm ${yc ? 'btn-ghost' : 'radio-yt-connect'}" data-yt="sync">${yc ? 'Refresh my channels' : 'Connect YouTube'}</button>
                ${yc ? '<button class="btn-sm btn-ghost" data-yt="forget">Remove</button>' : ''}
            </div>
            ${err}
        </div>`;
    }
    function bindYouTubePanel(root) {
        root.querySelectorAll('[data-yt]').forEach(b => b.addEventListener('click', async () => {
            ytError = '';
            if (b.dataset.yt === 'forget') { localStorage.removeItem(YT_CACHE_KEY); sessionStorage.removeItem(YT_TOKEN_KEY); return render(); }
            b.disabled = true; b.textContent = 'Connecting…';
            try { await syncYouTube(true); localStorage.setItem(DIAL_KEY, 'later'); }
            catch (e) { ytError = googleErrorText(e); }
            render();
        }));
        const form = root.querySelector('.radio-yt-search');
        if (form) form.addEventListener('submit', async e => {
            e.preventDefault();
            const q = document.getElementById('radio-yt-input').value.trim(), box = document.getElementById('radio-yt-results');
            if (!q) return;
            box.innerHTML = '<div class="radio-station-blurb">Searching…</div>';
            try { showResults(box, await searchYouTube(q), 'YouTube search'); }
            catch (err) { box.innerHTML = err.message === 'enable-api' ? `<div class="radio-add-msg"><a href="${YT_ENABLE_URL}" target="_blank" rel="noopener">Turn on "YouTube Data API v3"</a> for Hisab first.</div>` : `<div class="radio-add-msg">${esc(err.message)}</div>`; }
        });
    }
    // Shared result list (Spotify and YouTube search).
    function showResults(box, res, label) {
        if (!res.length) { box.innerHTML = '<div class="radio-station-blurb">Nothing found.</div>'; return; }
        box.innerHTML = `<div class="radio-results">${res.map((it, i) => `<div class="radio-result">
            <div class="grow"><span class="radio-kind">${esc(KIND_LABEL[it.kind])}</span><div class="radio-card-title">${esc(it.title)}</div>
            ${it.by ? `<div class="radio-card-by">${esc(it.by)}</div>` : ''}${it.note ? `<div class="radio-card-note">${esc(it.note)}</div>` : ''}</div>
            <div class="radio-result-actions"><button class="btn-sm" data-rplay="${i}"><svg class="icon icon-sm"><use href="#i-play"/></svg>Play</button>
            <button class="btn-sm btn-ghost" data-rlater="${i}">${isLater(it.id) ? '✓ Saved' : '+ Save for later'}</button></div></div>`).join('')}</div>`;
        box.querySelectorAll('[data-rplay]').forEach(b => b.addEventListener('click', () => {
            deck.queue = res.map(x => ({ ...x, station: label })); deck.pos = +b.dataset.rplay;
            deck.load(deck.queue[deck.pos], true);
            document.querySelector('#tab-radio .radio-onair')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }));
        box.querySelectorAll('[data-rlater]').forEach(b => b.addEventListener('click', () => {
            b.textContent = toggleLater(res[+b.dataset.rlater]) ? '✓ Saved' : '+ Save for later';
        }));
    }

    function spotifyPanelHtml() {
        if (!SP.connected()) {
            const cid = SP.clientId();
            return `<details class="radio-sp"${SP.lastError || cid ? ' open' : ''}>
                <summary class="radio-sp-head"><b>Connect Spotify (needs Spotify Premium)</b><span>Search all podcasts and bring in the shows you follow.</span></summary>
                ${SP.lastError ? `<div class="radio-add-msg">${esc(SP.lastError)}</div>` : ''}
                ${cid ? `<button class="btn-sm radio-sp-connect" data-sp="connect">Connect Spotify</button>
                         <button class="btn-sm btn-ghost" data-sp="reset-id">Change Client ID</button>`
                      : `<div class="radio-sp-setup">One-time setup: create an app at developer.spotify.com, add this Redirect URI to it, then paste the app's Client ID.
                            <code>${esc(SP.redirectUri())}</code>
                            <div class="radio-add-row"><input id="radio-sp-cid" placeholder="Spotify Client ID" aria-label="Spotify Client ID"><button class="btn-sm" data-sp="save-id">Save</button></div></div>`}
            </details>`;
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
        mine.unshift({ kind: it.kind, id: it.id, vid: it.vid, list: it.list, title: it.title, by: it.by || '', note: it.note || '' });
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
        const form = root.querySelector('.radio-search:not(.radio-yt-search)');
        if (!form) return;
        form.addEventListener('submit', async e => {
            e.preventDefault();
            const q = document.getElementById('radio-search-input').value.trim();
            const box = document.getElementById('radio-search-results');
            if (!q) return;
            box.innerHTML = '<div class="radio-station-blurb">Searching…</div>';
            try {
                showResults(box, await searchSpotify(q), 'Search');
            } catch (err) { box.innerHTML = `<div class="radio-add-msg">${esc(err.message)}</div>`; }
        });
    }

    function fmt(ms) {
        const t = Math.max(0, Math.round((ms || 0) / 1000)), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, sec = t % 60;
        return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(sec).padStart(2, '0');
    }

    // One player ("deck") for the whole tab, driven by Spotify's iFrame API so the buttons can seek and skip.
    // Spotify's embed has no playback-speed control; on Spotify, Speed only explains that (with an optional link to the app).
    const API_URL = 'https://open.spotify.com/embed/iframe-api/v1';
    const deck = {
        api: null, ctl: null, yt: null, current: null, queue: [], pos: 0, state: { position: 0, duration: 0, isPaused: true }, wantPlay: false, apiFailed: false, rate: 1,
        uri(it) { return 'spotify:' + (it.kind === 'audiobook' ? 'show' : it.kind) + ':' + it.id; },
        isYT(it) { return it && it.kind === 'youtube'; },
        loadApi() {
            if (this.api || this.loading) return;
            this.loading = true;
            const prev = window.onSpotifyIframeApiReady;
            window.onSpotifyIframeApiReady = api => { this.api = api; if (typeof prev === 'function') prev(api); if (!this.isYT(this.current)) this.mount(this.current); };
            const sc = document.createElement('script');
            sc.src = API_URL; sc.async = true;
            sc.onerror = () => { this.apiFailed = true; if (!this.isYT(this.current)) this.mount(this.current); };
            document.head.appendChild(sc);
        },
        // YouTube's IFrame API: seek, speed and "ended" all work, unlike Spotify's embed.
        loadYT() {
            if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
            if (this.ytLoading) return this.ytLoading;
            this.ytLoading = new Promise((res, rej) => {
                const prev = window.onYouTubeIframeAPIReady;
                window.onYouTubeIframeAPIReady = () => { if (typeof prev === 'function') prev(); res(window.YT); };
                const sc = document.createElement('script');
                sc.src = 'https://www.youtube.com/iframe_api'; sc.async = true; sc.onerror = () => { this.ytLoading = null; rej(new Error('YouTube script blocked')); };
                setTimeout(() => { if (!(window.YT && window.YT.Player)) { this.ytLoading = null; rej(new Error('YouTube script timed out')); } }, 12000);
                document.head.appendChild(sc);
            });
            return this.ytLoading;
        },
        teardown() {
            if (this.yt) { try { this.yt.destroy(); } catch (e) { } this.yt = null; }
            if (this.ytTimer) { clearInterval(this.ytTimer); this.ytTimer = 0; }
            if (this.ctl) { try { this.ctl.destroy(); } catch (e) { } this.ctl = null; }
            this.ctlSlot = null;
        },
        mountYT(it) {
            const slot = document.getElementById('radio-deck-slot');
            if (!slot) return;
            this.teardown();
            slot.innerHTML = '<div class="radio-yt"><div id="radio-yt-el"></div></div>';
            this.ctlSlot = slot;
            const want = this.wantPlay; this.wantPlay = false;
            this.loadYT().then(YT => {
                if (this.current !== it) return;
                const vars = { playsinline: 1, rel: 0, modestbranding: 1, autoplay: want ? 1 : 0 };
                if (it.list) { vars.listType = 'playlist'; vars.list = it.list; }
                this.yt = new YT.Player('radio-yt-el', {
                    width: '100%', height: '100%', videoId: it.vid || undefined, playerVars: vars,
                    events: {
                        onReady: e => { try { e.target.setPlaybackRate(this.rate); } catch (x) { } if (want) e.target.playVideo(); this.syncUi(); },
                        onStateChange: e => {
                            this.state.isPaused = e.data !== 1;
                            if (e.data === 0) { this.ended = true; this.next(true); }
                            this.syncUi();
                        },
                    },
                });
                this.ytTimer = setInterval(() => {
                    if (!this.yt || !this.yt.getCurrentTime) return;
                    this.state.position = (this.yt.getCurrentTime() || 0) * 1000; this.state.duration = (this.yt.getDuration() || 0) * 1000; this.syncUi();
                }, 1000);
            }).catch(err => {
                // The controllable player couldn't start (script blocked, slow network, player error):
                // fall back to YouTube's plain embed so it still plays; only the skip/speed buttons stop working.
                if (this.current !== it) return;
                console.warn('[radio] YouTube API failed, using plain embed:', err);
                if (this.ytTimer) { clearInterval(this.ytTimer); this.ytTimer = 0; }
                this.yt = null;
                const src = it.vid
                    ? `https://www.youtube.com/embed/${it.vid}?playsinline=1&rel=0${it.list ? '&list=' + it.list : ''}${want ? '&autoplay=1' : ''}`
                    : `https://www.youtube.com/embed/videoseries?list=${it.list}&playsinline=1&rel=0${want ? '&autoplay=1' : ''}`;
                slot.innerHTML = `<div class="radio-yt"><iframe title="${esc(it.title)} on YouTube" src="${src}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`;
                this.syncUi();
            });
        },
        mount(it, list) {
            if (!it) return;
            if (list && !this.queue.length) { this.queue = list.flatMap(st => st.items.map(x => ({ ...x, station: st.name }))); this.pos = Math.max(0, this.queue.findIndex(x => x.id === it.id)); }
            this.current = it;
            const slot = document.getElementById('radio-deck-slot');
            if (!slot) return;
            this.showMeta(it);
            if (this.isYT(it)) { if (!(this.yt && this.ctlSlot === slot)) this.mountYT(it); return; }
            if (this.apiFailed) { slot.innerHTML = embedHtml(it, true); this.ctl = null; this.syncUi(); return; }
            if (!this.api) { slot.innerHTML = '<div class="radio-embed radio-embed-wait"></div>'; this.loadApi(); return; }
            // render() replaced the DOM: build a fresh controller in the new slot.
            if (this.ctl && this.ctlSlot === slot) return;
            this.teardown();
            const el = document.createElement('div'); slot.innerHTML = ''; slot.appendChild(el);
            this.ctlSlot = slot;
            this.api.createController(el, { uri: this.uri(it), width: '100%', height: 232 }, c => {
                this.ctl = c;
                c.addListener('playback_update', e => { this.state = e.data || this.state; this.syncUi(); this.maybeAdvance(); });
                c.addListener('ready', () => { if (this.wantPlay) { this.wantPlay = false; c.play(); } this.syncUi(); });
            });
        },
        load(it, play) {
            const wasYT = this.isYT(this.current);
            this.current = it; this.showMeta(it); this.ended = false;
            this.state = { position: 0, duration: 0, isPaused: true };
            if (this.isYT(it)) { this.wantPlay = !!play; this.mountYT(it); }
            else if (this.ctl && !wasYT) { this.ctl.loadUri(this.uri(it)); if (play) setTimeout(() => this.ctl && this.ctl.play(), 600); }
            else { if (wasYT) this.teardown(); this.wantPlay = !!play; this.ctlSlot = null; this.mount(it); }
            this.syncUi();
        },
        showMeta(it) {
            const t = document.getElementById('radio-now-title'), b = document.getElementById('radio-now-by'), sp = document.getElementById('radio-speed-link');
            if (t) t.textContent = it.title; if (b) b.textContent = it.by || '';
            const note = document.getElementById('radio-speed-note');
            if (note) { note.hidden = true; note.querySelector('a').href = openUrl(it); }
            const meta = document.querySelector('#tab-radio .radio-onair-meta'), live = document.querySelector('#tab-radio .radio-live');
            if (meta) meta.textContent = it.station || '';
            if (live && it.id !== onAirToday().id) live.lastChild.textContent = 'Now playing';
        },
        control(what) {
            const pos = Math.floor((this.state.position || 0) / 1000), dur = Math.floor((this.state.duration || 0) / 1000);
            if (what === 'next') return this.next(true);
            if (what === 'speed') {
                if (!this.yt) { // Spotify's embed can't change speed: say so here instead of jumping to the Spotify app
                    const note = document.getElementById('radio-speed-note');
                    if (note) { note.querySelector('a').href = openUrl(this.current || onAirToday()); note.hidden = !note.hidden; }
                    return true;
                }
                const rates = [1, 1.25, 1.5, 1.75, 2, 0.75];
                this.rate = rates[(rates.indexOf(this.rate) + 1) % rates.length];
                try { this.yt.setPlaybackRate(this.rate); } catch (e) { }
                this.syncUi(); return true;
            }
            if (this.yt) {
                const y = this.yt;
                if (what === 'toggle') (y.getPlayerState && y.getPlayerState() === 1) ? y.pauseVideo() : y.playVideo();
                else if (what === 'back') y.seekTo(Math.max(0, (y.getCurrentTime() || 0) - 15), true);
                else if (what === 'fwd') y.seekTo((y.getCurrentTime() || 0) + 30, true);
                return;
            }
            const c = this.ctl;
            if (!c) return;
            if (what === 'toggle') { if (this.state.position > 0 || !this.state.isPaused) c.togglePlay(); else c.resume(); }
            else if (what === 'back') c.seek(Math.max(0, pos - 15));
            else if (what === 'fwd') c.seek(dur ? Math.min(dur - 1, pos + 30) : pos + 30);
        },
        next(play) {
            if (this.yt && this.current && this.current.list && !this.ended) { try { this.yt.nextVideo(); return; } catch (e) { } }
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
            const ico = document.getElementById('radio-toggle-ico'), tm = document.getElementById('radio-time'), sp = document.getElementById('radio-speed-link');
            if (ico) ico.textContent = this.state.isPaused ? '▶' : '❚❚';
            if (tm) tm.textContent = this.state.duration ? fmt(this.state.position) + ' / ' + fmt(this.state.duration) : '';
            if (sp) {
                const yt = !!this.yt;
                sp.querySelector('.ico').textContent = yt ? this.rate + '×' : '1×';
                sp.title = yt ? 'Change speed' : "Spotify's player in Hisab can't change speed";
                sp.classList.toggle('off', !yt);
                const note = document.getElementById('radio-speed-note');
                if (note && yt) note.hidden = true;
            }
            document.querySelectorAll('.radio-ctl[data-ctl]').forEach(b => { if (b.dataset.ctl !== 'next') b.disabled = !(this.ctl || this.yt); });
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
                    <button type="button" class="radio-ctl" id="radio-speed-link" aria-label="Playback speed" title="Change speed"><span class="ico">1×</span><span>Speed</span></button>
                </div>
                <div class="radio-time" id="radio-time"></div>
                <div class="radio-speed-note" id="radio-speed-note" role="status" hidden>Spotify's player inside Hisab can't change speed. Speed works on YouTube items. <a href="${openUrl(air)}" target="_blank" rel="noopener">Open in the Spotify app</a> if you need it faster.</div>
            </div>
            ${ytPanelHtml()}
            ${spotifyPanelHtml()}
            <div class="radio-dial" role="tablist" aria-label="Stations">
                ${list.map(s => `<button role="tab" class="radio-freq ${s.id === dial ? 'active' : ''}" data-dial="${s.id}" aria-selected="${s.id === dial}">
                    <span class="f">${s.freq}</span><span class="n">${esc(s.name)}</span></button>`).join('')}
            </div>
            <div class="radio-station-blurb">${esc(st.blurb)}</div>
            <div class="radio-grid">${st.items.map((it, i) => cardHtml(it, i, st.id)).join('')}</div>
            <form class="radio-add" autocomplete="off">
                <div class="radio-add-label">Add a podcast or video</div>
                <div class="radio-add-row">
                    <input type="url" id="radio-add-input" placeholder="Paste a Spotify or YouTube link" aria-label="Spotify link">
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
        else {
            root.querySelectorAll('[data-ctl]').forEach(b => b.addEventListener('click', () => deck.control(b.dataset.ctl)));
            root.querySelector('#radio-speed-link').addEventListener('click', () => deck.control('speed'));
        }
        deck.mount(deck.current || air, list);
        bindSpotifyPanel(root);
        bindYouTubePanel(root);
        const yc = ytCache();
        if (yc && Date.now() - yc.at > 6 * 3600 * 1000) syncYouTube(false).then(render).catch(() => { }); // only with a still-valid token, never a popup
        if (SP.connected()) syncFollowing(false).then(() => { if (!readCache(FOLLOW_KEY) || list.length !== stations().length) render(); }).catch(e => { SP.lastError = e.message; });
        root.querySelectorAll('[data-later]').forEach(b => b.addEventListener('click', () => {
            const on = toggleLater(st.items[+b.dataset.later]);
            if (st.id === 'later') return render();
            b.textContent = on ? '✓ Saved' : '+ Save for later'; b.classList.toggle('on', on);
        }));
        root.querySelectorAll('[data-remove]').forEach(b => b.addEventListener('click', () => {
            const mine = loadMine(); mine.splice(+b.dataset.remove, 1); saveMine(mine); render();
        }));
        root.querySelector('.radio-add').addEventListener('submit', e => {
            e.preventDefault();
            const input = document.getElementById('radio-add-input');
            const msg = document.getElementById('radio-add-msg');
            const p = parseSpotifyLink(input.value) || parseYouTubeLink(input.value);
            if (!p) { msg.textContent = 'Paste a Spotify podcast, episode or audiobook link, or a YouTube / YouTube Music link.'; return; }
            const mine = loadMine();
            if (mine.some(m => m.id === p.id)) { msg.textContent = 'Already in My picks.'; return; }
            mine.unshift(p.kind === 'youtube'
                ? { kind: 'youtube', id: p.id, vid: p.vid, list: p.list, title: p.list && !p.vid ? 'YouTube playlist' : (p.music ? 'YouTube Music' : 'YouTube video'), by: '', note: p.list ? 'Playlist' : '' }
                : { kind: p.kind, id: p.id, title: KIND_LABEL[p.kind] + ' from Spotify', by: '', note: '' });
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
        const src = p.kind === 'youtube'
            ? 'https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent(openUrl(p))
            : 'https://open.spotify.com/oembed?url=' + encodeURIComponent('https://open.spotify.com/' + (p.kind === 'audiobook' ? 'show' : p.kind) + '/' + p.id);
        fetch(src)
            .then(r => r.ok ? r.json() : null)
            .then(j => {
                if (!j || !j.title) return;
                const mine = loadMine();
                const it = mine.find(m => m.id === p.id);
                if (!it) return;
                it.title = j.title; if (j.author_name && !it.by) it.by = j.author_name; saveMine(mine);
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

    window.HisabRadio = { STATIONS, parseSpotifyLink, parseYouTubeLink, onAirToday, render, deck, SP, isRendered: () => rendered };
    SP.handleRedirect().catch(() => { });
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch();
})();
