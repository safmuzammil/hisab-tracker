// node test/handlers.test.mjs — every onclick/onchange/… in the page must call a function the page can reach.
// app.js is a module, so a function that isn't put on window does nothing when tapped.
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const reachable = new Set();
for (const m of app.matchAll(/Object\.assign\(window,\s*\{([\s\S]*?)\}\);/g))
    for (const part of m[1].split(',')) { const k = part.trim().match(/^([A-Za-z_$][\w$]*)/); if (k) reachable.add(k[1]); }
for (const m of app.matchAll(/window\.([A-Za-z_$][\w$]*)\s*=/g)) reachable.add(m[1]);
for (const s of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
    for (const m of s[1].matchAll(/function\s+([\w$]+)/g)) reachable.add(m[1]);
    for (const m of s[1].matchAll(/window\.([\w$]+)\s*=/g)) reachable.add(m[1]);
}
const builtins = new Set('this event document window localStorage sessionStorage location alert confirm prompt history navigator setTimeout clearTimeout Math JSON String Number parseInt parseFloat Date console if return false true null undefined new typeof void Array Object encodeURIComponent open print Boolean'.split(' '));
const missing = new Map();
const re = /\bon(?:click|change|input|submit|keydown|keyup|keypress|blur|focus|load|error|dblclick|contextmenu|touchstart|touchend|mousedown|mouseup|pointerdown|pointerup|scroll|toggle|paste)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
for (const src of [html, app]) for (const m of src.matchAll(re)) {
    let code = (m[1] ?? m[2]);
    code = code.replace(/\$\{[^}]*\}/g, '0');                  // template values are filled in when the button is drawn
    code = code.replace(/'[^']*'|"[^"]*"|`[^`]*`/g, "''");
    for (const f of code.matchAll(/(?<![.\w$])([A-Za-z_$][\w$]*)\s*\(/g)) {
        const name = f[1];
        if (builtins.has(name) || reachable.has(name)) continue;
        missing.set(name, (missing.get(name) || 0) + 1);
    }
}
assert.equal(missing.size, 0, 'Buttons call functions that are not on window: ' + [...missing.keys()].join(', '));
console.log(`handlers: all inline handlers reach a function (${reachable.size} exposed)`);
