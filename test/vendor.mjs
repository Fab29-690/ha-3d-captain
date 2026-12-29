// three.js the way Home Assistant serves it: the files next to the bundle. Tests can count what was asked for.
import path from 'node:path';
export function vendor(route,url){
 const rel=url.slice('/fab3d_static/'.length);
 if(!/^vendor\/three-[\d.]+\/[\w./-]+\.js$/.test(rel)||rel.includes('..'))return route.abort();
 return route.fulfill({path:path.join('custom_components/fab3d/frontend',rel),contentType:'application/javascript'});
}
