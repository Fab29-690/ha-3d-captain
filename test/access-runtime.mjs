// Runs test/access.py against the current integration in Pyodide.
const {loadPyodide}=await import(process.env.PYODIDE_MODULE||'pyodide');
import fs from 'node:fs';
const py=await loadPyodide(),dir='custom_components/fab3d';
py.FS.mkdirTree(dir);
for(const name of fs.readdirSync(dir).filter(n=>n.endsWith('.py')||n==='manifest.json'))py.FS.writeFile(dir+'/'+name,fs.readFileSync(dir+'/'+name));
if(process.env.BACKEND){
 await py.runPythonAsync(fs.readFileSync('test/backend.py','utf8').replace('asyncio.run(test())','await test()'));
 py.FS.mkdirTree('contracts/3.0');py.FS.writeFile('contracts/3.0/fixture.json',fs.readFileSync('contracts/3.0/fixture.json'));
 await py.runPythonAsync(fs.readFileSync('test/connect3.py','utf8'));
}else await py.runPythonAsync('import sys;sys.path.insert(0,".")\n'+fs.readFileSync('test/access.py','utf8')+'\nawait test()');
process.exit(0);
