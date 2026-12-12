import fs from 'node:fs';
const index = new URL('../index.html',import.meta.url);
const path = new URL('../release.json',import.meta.url);
const id = process.argv[2] || '';
const old = JSON.parse(fs.readFileSync(path,'utf8'));
const html = fs.readFileSync(index,'utf8');
const marker = /(<meta name="clipit-release" content=")([1-9][0-9]{0,11})(">)/;
if (!marker.test(html) || html.match(marker)[2] !== old.releaseId)
  throw Error('Existing HTML and manifest release IDs must match before stamping.');
if (!/^[1-9][0-9]{0,11}$/.test(id) || Number(id) <= Number(old.releaseId))
  throw Error('Pass a monotonically increasing release ID, e.g. YYYYMMDD01.');
fs.writeFileSync(index,html.replace(marker,(_,a,_old,b)=>a+id+b));
fs.writeFileSync(path,JSON.stringify({schema:1,releaseId:id})+'\n');
