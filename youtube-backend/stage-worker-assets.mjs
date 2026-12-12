import { readdir, mkdir, copyFile, rm } from 'node:fs/promises';
const root=new URL('../',import.meta.url);
const out=new URL('clipit-worker-assets/',root);
await rm(out,{recursive:true,force:true});await mkdir(out,{recursive:true});
const asset=/^[\w.-]+\.(html|js|css|webmanifest|svg|png|jpg|webp|ico|wasm)$/;
for(const file of await readdir(root,{withFileTypes:true}))if(file.isFile()&&asset.test(file.name)&&!file.name.startsWith('.')){
  await copyFile(new URL(file.name,root),new URL(file.name,out));
}
