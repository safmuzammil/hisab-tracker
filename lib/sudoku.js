// Daily Sudoku: the same puzzle for everyone on a given date (IST), made on the device from the date.
// Difficulty climbs through the week: Monday is Medium, Sunday is the hardest.
// Pure functions only, shared by the app and the tests.

export const LEVELS = [ // index = day of week (0 = Sunday)
    { name: 'Master', clues: 24 },  // Sun
    { name: 'Medium', clues: 36 },  // Mon
    { name: 'Medium+', clues: 34 }, // Tue
    { name: 'Hard', clues: 32 },    // Wed
    { name: 'Hard+', clues: 30 },   // Thu
    { name: 'Expert', clues: 28 },  // Fri
    { name: 'Expert+', clues: 26 }, // Sat
];

export function seedOf(s) { // FNV-1a 32-bit
    let h = 0x811c9dc5; s = String(s);
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h;
}
export function rng(seed) { // mulberry32
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function shuffle(arr, rand) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
}

const ROW = i => Math.floor(i / 9), COL = i => i % 9, BOX = i => Math.floor(ROW(i) / 3) * 3 + Math.floor(COL(i) / 3);
export const PEERS = Array.from({ length: 81 }, (_, i) => {
    const s = new Set();
    for (let j = 0; j < 81; j++) if (j !== i && (ROW(j) === ROW(i) || COL(j) === COL(i) || BOX(j) === BOX(i))) s.add(j);
    return [...s];
});

// Count solutions up to `limit` (bitmask backtracking, most-constrained cell first).
export function countSolutions(grid, limit = 2, rand = null, out = null) {
    const g = grid.slice();
    const rows = new Array(9).fill(0), cols = new Array(9).fill(0), boxes = new Array(9).fill(0);
    for (let i = 0; i < 81; i++) if (g[i]) {
        const b = 1 << g[i];
        if ((rows[ROW(i)] | cols[COL(i)] | boxes[BOX(i)]) & b) return 0;
        rows[ROW(i)] |= b; cols[COL(i)] |= b; boxes[BOX(i)] |= b;
    }
    let n = 0;
    const go = () => {
        let best = -1, bestMask = 0, bestCount = 10;
        for (let i = 0; i < 81; i++) if (!g[i]) {
            const m = ~(rows[ROW(i)] | cols[COL(i)] | boxes[BOX(i)]) & 0x3FE;
            let c = 0; for (let v = m; v; v &= v - 1) c++;
            if (c < bestCount) { best = i; bestMask = m; bestCount = c; if (c <= 1) break; }
        }
        if (best < 0) { n++; if (out && !out.length) out.push(...g); return n >= limit; }
        if (!bestCount) return false;
        let digits = []; for (let d = 1; d <= 9; d++) if (bestMask & (1 << d)) digits.push(d);
        if (rand) digits = shuffle(digits, rand);
        const r = ROW(best), c = COL(best), bx = BOX(best);
        for (const d of digits) {
            const b = 1 << d;
            g[best] = d; rows[r] |= b; cols[c] |= b; boxes[bx] |= b;
            if (go()) return true;
            g[best] = 0; rows[r] &= ~b; cols[c] &= ~b; boxes[bx] &= ~b;
        }
        return false;
    };
    go();
    return n;
}

export function solve(grid) { const out = []; return countSolutions(grid, 1, null, out) ? out : null; }

// The day's puzzle. dateKey = 'YYYY-MM-DD' (IST). Returns { puzzle, solution, level, clues }.
export function dailySudoku(dateKey) {
    const dow = new Date(dateKey + 'T12:00:00Z').getUTCDay();
    const level = LEVELS[dow];
    let best = null;
    for (let attempt = 0; attempt < 12; attempt++) {
        const rand = rng(seedOf('hisab-sudoku:' + dateKey + (attempt ? ':' + attempt : '')));
        const solution = [];
        countSolutions(new Array(81).fill(0), 1, rand, solution);
        const puzzle = solution.slice();
        let clues = 81;
        const tryRemove = pair => {
            if (clues - pair.length < level.clues || pair.some(k => !puzzle[k])) return;
            const keep = pair.map(k => puzzle[k]);
            pair.forEach(k => { puzzle[k] = 0; });
            if (countSolutions(puzzle, 2) !== 1) pair.forEach((k, x) => { puzzle[k] = keep[x]; });
            else clues -= pair.length;
        };
        // Symmetric pairs first (it looks like a newspaper puzzle), then single cells to reach the level.
        for (const i of shuffle([...Array(41).keys()], rand)) tryRemove(i === 40 ? [40] : [i, 80 - i]);
        for (const i of shuffle([...Array(81).keys()], rand)) tryRemove([i]);
        if (!best || clues < best.clues) best = { puzzle, solution, level: level.name, clues, dow };
        if (clues <= level.clues) break;
    }
    return best;
}

// Cells that clash with a peer (same digit twice in a row, column or box).
export function conflicts(grid) {
    const bad = new Set();
    for (let i = 0; i < 81; i++) if (grid[i]) for (const j of PEERS[i]) if (grid[j] === grid[i]) { bad.add(i); bad.add(j); }
    return bad;
}
export function isSolved(grid, solution) { for (let i = 0; i < 81; i++) if (grid[i] !== solution[i]) return false; return true; }
