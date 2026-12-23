'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {analyze,parse}=require('./core.js');

test('branch invalidation follows dependents, not unchanged prerequisites',()=>{
 const p=analyze('a:\nb:\nc: a, b\nd: c\ne: a\nf: b','a');
 assert.deepEqual(p.impacted.map(x=>x.module),['a','c','d','e']);
 assert.deepEqual(p.unaffected,['b','f']);
 assert.deepEqual(p.waves.map(w=>w.groups.map(g=>g.members)),[[['a']],[['c'],['e']],[['d']]]);
 assert.deepEqual(p.impacted.find(x=>x.module==='d').path,['a','c','d']);
});
test('multi-change shortest concrete witness and dependency order',()=>{
 const p=analyze('a:\nb: a\nc: a\nd: b,c\ne: d','a,d');
 assert.deepEqual(p.changed,['a','d']);
 assert.deepEqual(p.impacted.find(x=>x.module==='d').path,['d']);
 assert.deepEqual(p.impacted.find(x=>x.module==='e').path,['d','e']);
 assert.deepEqual(p.waves.map(w=>w.groups.flatMap(g=>g.members)),[['a'],['b','c'],['d'],['e']]);
});
test('cycle collapse, downstream group, and separate unaffected cycle',()=>{
 const p=analyze('a:\nb: a,c\nc: b\nd: c\ne: e\nf: d','a');
 assert.deepEqual(p.waves.map(w=>w.groups),[[{members:['a'],cycle:false}],[{members:['b','c'],cycle:true}],[{members:['d'],cycle:false}],[{members:['f'],cycle:false}]]);
 assert.deepEqual(p.cycles,[{members:['b','c'],cycle:true,affected:true},{members:['e'],cycle:true,affected:false}]);
});
test('self-cycle marks a singleton; 100 chained modules fit 100 waves',()=>{
 const p=analyze('a: a','a');assert.deepEqual(p.waves[0].groups,[{members:['a'],cycle:true}]);
 const graph=Array.from({length:100},(_,i)=>'n'+i+': '+(i?'n'+(i-1):'')).join('\n');
 const chain=analyze(graph,'n0');assert.equal(chain.waves.length,100);assert.equal(chain.impacted.length,100);
});
test('validation rejects malformed, duplicate and undeclared entries, size bounds and invalid changes',()=>{
 for(const s of ['', 'a', 'a::', 'a:\na:', 'a: b', 'a: a,a','a: a,', 'bad name:', '1a:', Array.from({length:101},(_,i)=>'n'+i+':').join('\n'), '#'.repeat(12001)])assert.throws(()=>parse(s));
 for(const changes of ['',',','a,','b','a,,a'])assert.throws(()=>analyze('a:',changes));
 assert.deepEqual(analyze('a:','a,a').changed,['a']);
});
test('comments, CRLF, stable sort, and hostile-looking undeclared strings handled without evaluation',()=>{
 const p=analyze(' # comment\r\nZ: B # after\r\nB:\r\n','B');
 assert.deepEqual(p.graph,[{module:'B',dependsOn:[]},{module:'Z',dependsOn:['B']}]);
 assert.throws(()=>analyze('a: <script>','a'));
 assert.deepEqual(analyze('constructor:\nprototype:','constructor').unaffected,['prototype']);
});
test('350 seeded graphs agree with independent all-pairs shortest-distance oracle',()=>{
 let state=0xb92831c4;
 const rnd=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/2**32;};
 for(let trial=0;trial<350;trial++){
  const N=1+Math.floor(rnd()*12), names=Array.from({length:N},(_,i)=>'m'+String(i).padStart(2,'0'));
  const links=names.map(()=>names.map(()=>rnd()<0.14));
  const changed=names.filter(()=>rnd()<0.26);if(!changed.length)changed.push(names[0]);
  const src=names.map((name,i)=>name+': '+names.filter((_,j)=>links[i][j]).join(',')).join('\n');
  const p=analyze(src,changed.join(','));
  // Floyd-Warshall: edge i→j means j consumes i; zero diagonals allow self path.
  const dist=names.map((_,i)=>names.map((_,j)=>i===j?0:links[j][i]?1:Infinity));
  for(let k=0;k<N;k++)for(let i=0;i<N;i++)for(let j=0;j<N;j++)dist[i][j]=Math.min(dist[i][j],dist[i][k]+dist[k][j]);
  const mins=names.map((_,i)=>Math.min(...changed.map(c=>dist[names.indexOf(c)][i])));
  assert.deepEqual(p.impacted.map(x=>x.module),names.filter((_,i)=>Number.isFinite(mins[i])));
  assert.deepEqual(p.unaffected,names.filter((_,i)=>!Number.isFinite(mins[i])));
  for(const x of p.impacted){
    assert(changed.includes(x.path[0]));assert.equal(x.path.at(-1),x.module);
    assert.equal(x.path.length-1,mins[names.indexOf(x.module)]);
    for(let i=1;i<x.path.length;i++)assert(links[names.indexOf(x.path[i])][names.indexOf(x.path[i-1])]);
  }
  const groups=p.waves.flatMap(w=>w.groups.map(g=>({...g,wave:w.wave})));
  assert.deepEqual(groups.flatMap(g=>g.members).sort(),p.impacted.map(x=>x.module));
  const membership=new Map(groups.flatMap(g=>g.members.map(n=>[n,g])));
  for(let i=0;i<N;i++)for(let j=0;j<N;j++){
    const a=membership.get(names[i]), b=membership.get(names[j]);
    if(a&&b)assert.equal(a===b,Number.isFinite(dist[i][j])&&Number.isFinite(dist[j][i]));
    if(a&&b&&links[i][j]&&a!==b)assert(a.wave>b.wave);
  }
  for(const g of groups){
    const deps=g.members.flatMap(n=>names.filter((_,j)=>links[names.indexOf(n)][j])).map(n=>membership.get(n)).filter(d=>d&&d!==g);
    assert.equal(g.wave,1+Math.max(0,...deps.map(d=>d.wave)));
    assert.equal(g.cycle,g.members.length>1||links[names.indexOf(g.members[0])][names.indexOf(g.members[0])]);
  }
 }
});
