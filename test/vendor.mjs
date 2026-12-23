import fs from 'node:fs';
import path from 'node:path';
export function vendor(route,url){
 const rel=url.slice('/fab3d_static/vendor/'.length);
 if(!/^(build|examples)\/[\w./-]+\.js$/.test(rel)||rel.includes('..'))return route.abort();
 const file=path.join(process.env.THREE_TEST_ROOT||'node_modules/three',rel);
 const body=fs.readFileSync(file,'utf8').replace(/from\s+(['"])three\1/g,"from '/fab3d_static/vendor/build/three.module.js'");
 return route.fulfill({body,contentType:'application/javascript'});
}
