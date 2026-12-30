import { readFileSync, readdirSync, mkdirSync, writeFileSync, copyFileSync } from 'node:fs';
import { extname } from 'node:path';
const types = { '.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.gif':'image/gif','.webmanifest':'application/manifest+json' };
const assets = {};
for (const path of readdirSync('dist-beta', { recursive:true })) {
  const type = types[extname(path)];
  if (type) assets['/' + path] = [type, readFileSync('dist-beta/' + path).toString('base64')];
}
mkdirSync('dist/server',{recursive:true});
mkdirSync('dist/.openai',{recursive:true});
copyFileSync('.openai/hosting.json','dist/.openai/hosting.json');
writeFileSync('dist/server/index.js', 'const assets = ' + JSON.stringify(assets) + ';\n' + readFileSync('beta/worker.mjs','utf8'));
