'use strict';
const fs=require('node:fs');
const path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,p),'utf8');
let html=read('template.html');
for(const [marker,file] of [['/*STYLE*/','style.css'],['/*CORE*/','core.js'],['/*APP*/','app.js']]){
  if(!html.includes(marker))throw Error('Missing build marker '+marker);
  html=html.replace(marker,()=>read(file));
}
fs.writeFileSync(path.join(__dirname,'index.html'),html);
console.log('Built index.html');
