// Builds custom_components/fab3d/frontend from src/: fab3d.js, version.json and the copy of three.js next to it.
// The version comes from manifest.json. The result is the same on Windows and Linux.
import fs from 'node:fs';
import path from 'node:path';
import {build} from 'esbuild';

const out = 'custom_components/fab3d/frontend/';
const {version} = JSON.parse(fs.readFileSync('custom_components/fab3d/manifest.json', 'utf8'));
const three = JSON.parse(fs.readFileSync('node_modules/three/package.json', 'utf8')).version;
const vendor = `vendor/three-${three}/`;

// ---- three.js: the files of the npm package that are in use, with everything they import
const files = new Map();
function take(file) {
  if (files.has(file)) return;
  files.set(file, '');
  const text = fs.readFileSync('node_modules/three/' + file, 'utf8').replaceAll('\r\n', '\n');
  // browsers cannot resolve the bare name "three"; nothing else in these files is changed
  files.set(file, text.replace(/(\bfrom\s*)(['"])([^'"\n]+)\2/g, (all, from, quote, name) => {
    if (name === 'three') return from + quote + path.posix.relative(path.posix.dirname(file), 'build/three.module.js') + quote;
    if (name.startsWith('.')) take(path.posix.join(path.posix.dirname(file), name));
    return all;
  }));
}
const local = (file) => { take(file); return {path: '/fab3d_static/' + vendor + file, external: true}; };

const bundle = await build({
  entryPoints: ['src/ha-entry.jsx'], bundle: true, format: 'esm', target: 'es2020', minify: true, write: false,
  jsx: 'automatic', loader: {'.js': 'jsx', '.css': 'text'}, legalComments: 'none',
  define: {'process.env.NODE_ENV': '"production"', __CAPTAIN_VERSION__: JSON.stringify(version)},
  plugins: [{name: 'three', setup(b) {
    b.onResolve({filter: /^three$/}, () => local('build/three.module.js'));
    b.onResolve({filter: /^three\/addons\//}, (a) => local('examples/jsm/' + a.path.slice('three/addons/'.length)));
  }}, {name: 'line-ends', setup(b) {
    b.onLoad({filter: /\.css$/}, (a) => ({contents: fs.readFileSync(a.path, 'utf8').replaceAll('\r\n', '\n'), loader: 'text'}));
  }}],
});

fs.writeFileSync(out + 'fab3d.js', bundle.outputFiles[0].text);
fs.writeFileSync(out + 'version.json', JSON.stringify({version}, null, 2) + '\n');
fs.rmSync(out + 'vendor', {recursive: true, force: true});
files.set('LICENSE', fs.readFileSync('node_modules/three/LICENSE', 'utf8').replaceAll('\r\n', '\n'));
for (const [file, text] of files) {
  fs.mkdirSync(path.dirname(out + vendor + file), {recursive: true});
  fs.writeFileSync(out + vendor + file, text);
}
console.log(`3D Captain ${version} with three.js ${three} (${files.size - 1} files)`);
