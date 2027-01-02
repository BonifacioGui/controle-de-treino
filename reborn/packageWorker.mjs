import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { build } from 'esbuild';
const destination = process.argv[2];
if (!destination) throw Error('Provide a separate worker output directory');
const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.woff2':'font/woff2',
  '.webp':'image/webp','.svg':'image/svg+xml','.txt':'text/plain; charset=utf-8','.css':'text/css'};
const assets = {};
for (const path of readdirSync('dist',{recursive:true})) {
  const type = types[extname(path)];
  if (type) assets['/' + path.replaceAll('\\','/')] = [type,readFileSync(join('dist',path)).toString('base64')];
}
const source = readFileSync('worker.js','utf8').replace('/*__ASSETS__*/ {}',JSON.stringify(assets));
const result = await build({stdin:{contents:source,resolveDir:process.cwd()},resolveExtensions:['.js','.jsx','.json'],format:'esm',bundle:true,minify:true,write:false});
mkdirSync(join(destination,'server'),{recursive:true});
writeFileSync(join(destination,'server/index.js'),result.outputFiles[0].contents);
