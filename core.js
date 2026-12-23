/* Build Reach: deterministic, bounded dependency-impact planning. */
(function (root) {
  'use strict';
  const NAME = /^[a-zA-Z][a-zA-Z0-9_-]{0,39}$/;
  const cmp = (a,b) => a < b ? -1 : a > b ? 1 : 0;
  const sort = xs => [...xs].sort(cmp);
  function parse(source) {
    if (typeof source !== 'string' || source.length > 12000) throw Error('Graph must be text, up to 12,000 characters.');
    const graph = new Map();
    for (const [i,raw] of source.split(/\r?\n/).entries()) {
      const line = raw.split('#')[0].trim();
      if (!line) continue;
      const m = line.match(/^([^:]+):([^:]*)$/);
      if (!m) throw Error('Line '+(i+1)+': use module: dependency, dependency');
      const name=m[1].trim(), deps=m[2].trim() ? m[2].split(',').map(s=>s.trim()) : [];
      if(!NAME.test(name)||deps.some(d=>!NAME.test(d))) throw Error('Line '+(i+1)+': names must start with a letter and contain only letters, digits, _ or -.');
      if(graph.has(name)) throw Error('Line '+(i+1)+': duplicate module '+name+'.');
      if(new Set(deps).size!==deps.length) throw Error('Line '+(i+1)+': duplicate dependency.');
      graph.set(name,sort(deps));
    }
    if(!graph.size||graph.size>100) throw Error('Declare 1 to 100 modules.');
    for(const [name,deps] of graph) for(const dep of deps) if(!graph.has(dep)) throw Error(name+' depends on undeclared module '+dep+'.');
    return new Map(sort(graph.keys()).map(k=>[k,graph.get(k)]));
  }
  function analyze(source, changedText) {
    const graph=parse(source);
    if(typeof changedText!=='string') throw Error('Enter changed modules.');
    const changes=changedText.split(',').map(s=>s.trim());
    if(!changes.length||changes.some(s=>!graph.has(s))) throw Error('Enter declared changed module names, separated by commas.');
    const changed=sort(new Set(changes));
    const names=[...graph.keys()];
    const downstream=new Map(names.map(n=>[n,[]]));
    for(const [n,deps] of graph) for(const d of deps) downstream.get(d).push(n);
    for(const d of downstream.values()) d.sort(cmp);

    // Multi-source BFS on reversed dependency edges records shortest concrete cause.
    const paths=new Map(changed.map(n=>[n,[n]]));
    const todo=[...changed];
    for(let i=0;i<todo.length;i++){
      const n=todo[i];
      for(const d of downstream.get(n)) if(!paths.has(d)){
        paths.set(d,[...paths.get(n),d]);todo.push(d);
      }
    }
    // Tarjan: a component is the maximal mutually reachable group.
    let index=0;
    const seen=new Map(), low=new Map(), active=new Set(), stack=[], groups=[];
    function visit(n){
      seen.set(n,index); low.set(n,index++); stack.push(n); active.add(n);
      for(const d of graph.get(n)){
        if(!seen.has(d)){visit(d);low.set(n,Math.min(low.get(n),low.get(d)));}
        else if(active.has(d)) low.set(n,Math.min(low.get(n),seen.get(d)));
      }
      if(low.get(n)===seen.get(n)){
        const members=[];let d;
        do {d=stack.pop();active.delete(d);members.push(d);} while(d!==n);
        groups.push(sort(members));
      }
    }
    names.forEach(n=>{if(!seen.has(n))visit(n);});
    groups.sort((a,b)=>cmp(a[0],b[0]));
    const groupOf=new Map();
    groups.forEach((g,i)=>g.forEach(n=>groupOf.set(n,i)));
    const groupRecord=g=>({members:g,cycle:g.length>1||graph.get(g[0]).includes(g[0])});
    const cycles=groups.filter(g=>groupRecord(g).cycle).map(g=>({...groupRecord(g),affected:g.some(n=>paths.has(n))}));
    // Collapsed DAG: only dependencies within the affected subgraph wait.
    // Dependencies outside it are assumed already built and available.
    const remaining=new Map();
    groups.forEach((g,i)=>{
      if(!paths.has(g[0])) return;
      const deps=new Set();
      for(const n of g) for(const d of graph.get(n)){
        const j=groupOf.get(d);
        if(j!==i&&paths.has(d)) deps.add(j);
      }
      remaining.set(i,deps);
    });
    const waves=[];
    while(remaining.size){
      const ready=[...remaining].filter(([,ds])=>!ds.size).map(([i])=>i);
      if(!ready.length) throw Error('Internal error: collapsed graph must be acyclic.');
      waves.push({wave:waves.length+1,groups:ready.map(i=>groupRecord(groups[i]))});
      for(const i of ready) remaining.delete(i);
      for(const deps of remaining.values()) for(const i of ready) deps.delete(i);
    }
    const impacted=names.filter(n=>paths.has(n)).map(module=>({module,changed:changed.includes(module),path:paths.get(module)}));
    return {
      schemaVersion:1,
      graph:names.map(module=>({module,dependsOn:graph.get(module)})),
      changed,impacted,unaffected:names.filter(n=>!paths.has(n)),cycles,waves,
      assumptions:['Unchanged prerequisites are already built and available.','A wave is a dependency-order group, not a duration or build command.','Cycles are grouped for planning only; build feasibility is not guaranteed.']
    };
  }
  const api={parse,analyze};
  if(typeof module==='object'&&module.exports) module.exports=api;
  else root.BuildReach=api;
})(typeof globalThis!=='undefined'?globalThis:this);
