// Every license installed with the integration is also in THIRD_PARTY_NOTICES.md, word for word.
import assert from 'node:assert/strict'; import fs from 'node:fs';
const read = (f) => fs.readFileSync(f, 'utf8').replaceAll('\r\n', '\n').trim();
const vendor = 'custom_components/fab3d/frontend/vendor/', notices = read('THIRD_PARTY_NOTICES.md'), folders = fs.readdirSync(vendor);
for (const name of ['neonplan3d', 'react', 'suncalc', 'three']) assert(folders.some((f) => f.startsWith(name)), name + ' is missing in vendor');
for (const f of folders) assert(notices.includes(read(vendor + f + '/LICENSE')), f + ' is missing in THIRD_PARTY_NOTICES.md');
console.log('all licenses are shipped and listed');
