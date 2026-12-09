import {build} from 'esbuild';
import {readFile,writeFile,access} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const root=fileURLToPath(new URL('../../../',import.meta.url));
const result=await build({
  absWorkingDir:root,entryPoints:['project/src/charts/flint-entry.js'],
  bundle:true,minify:true,format:'iife',globalName:'CourtChartCompiler',
  outfile:'project/src/vendor/flint-compiler.min.js',metafile:true,legalComments:'none',
  banner:{js:'/*! Court Atlas + Microsoft Flint. Third-party licenses: flint-LICENSE.txt */'}
});
const dependencies=new Set();
for(const file of Object.keys(result.metafile.inputs)) {
  const match=file.match(/node_modules\/((?:@[^/]+\/)?[^/]+)/);
  if(match)dependencies.add(match[1]);
}
if(['echarts','vega','vega-lite','plotly.js-dist-min','chart.js'].some(name=>dependencies.has(name))) {
  throw new Error('The semantic compiler bundle unexpectedly includes a rendering engine.');
}
const notices=['Court Atlas local semantic chart compiler. npm versions are pinned in package-lock.json.'];
for(const name of [...dependencies].sort()) {
  const dir=path.join(root,'node_modules',name),pkg=JSON.parse(await readFile(path.join(dir,'package.json'),'utf8'));
  let license;
  for(const file of ['LICENSE','LICENSE.md','LICENSE.txt','LICENSE.TXT','LICENSE-MIT']) {
    try{await access(path.join(dir,file));license=await readFile(path.join(dir,file),'utf8');break;}catch{}
  }
  if(!license)throw new Error('Missing bundled license: '+name);
  notices.push(`${name}@${pkg.version} (${pkg.license})\n\n${license}`);
}
await writeFile(path.join(root,'project/src/vendor/flint-LICENSE.txt'),notices.join('\n\n--------------------\n\n'));
const output=Object.values(result.metafile.outputs).find(o=>o.entryPoint);
console.log(`Chart compiler: ${(output.bytes/1024).toFixed(1)} KiB; bundled dependencies: ${[...dependencies].join(', ')}`);
