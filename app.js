'use strict';
const sample = `# Document publisher — module: prerequisites
tokens:
lexer: tokens
parser: lexer
formatter: parser
theme:
styles: theme
registry: plugins
plugins: registry, tokens
renderer: formatter, styles, registry
templates: renderer
preview: renderer
bundle: templates
docs:
`;
const el=id=>document.getElementById(id);
const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
let plan=null;
function status(text,kind=''){el('status').textContent=text;el('status').dataset.kind=kind;}
function render(){
  el('results').hidden=false;el('export').disabled=false;
  el('affected-count').textContent=plan.impacted.length+' / '+plan.graph.length;
  el('wave-count').textContent=plan.waves.length;
  el('cycle-count').textContent=plan.cycles.filter(g=>g.affected).length;
  const output=el('waves');output.replaceChildren();
  for(const wave of plan.waves){
    const row=node('div',undefined,'wave');
    row.append(node('div',String(wave.wave).padStart(2,'0'),'wave-index'));
    const body=node('div',undefined,'wave-body');
    for(const group of wave.groups){
      const item=node('div',undefined,group.cycle?'unit cycle':'unit');
      if(group.cycle)item.append(node('span','Cycle · grouped only','cycle-label'));
      const modules=node('div',undefined,'module-list');
      for(const name of group.members){
        const b=node('button',name,plan.changed.includes(name)?'module changed':'module');
        b.type='button';
        b.setAttribute('aria-label','Explain '+name);
        b.onclick=()=>explain(name);
        modules.append(b);
      }
      item.append(modules);body.append(item);
    }
    row.append(body);output.append(row);
  }
  const out=el('unaffected');out.replaceChildren();
  for(const name of plan.unaffected)out.append(node('span',name,'unaffected-module'));
  if(!plan.unaffected.length)out.append(node('p','Every declared module is affected.'));
  const warnings=el('warnings');warnings.replaceChildren();
  if(!plan.cycles.length)warnings.append(node('p','No cycles declared.','muted'));
  for(const g of plan.cycles)warnings.append(node('p',(g.affected?'Affected cycle: ':'Unaffected cycle: ')+g.members.join(', ')+' (mutually reachable; internal order unresolved).','warning'));
  explain(plan.changed[0]);
}
function explain(name){
  if(!plan)return;
  const x=plan.impacted.find(i=>i.module===name);
  if(!x)return;
  el('selected-module').textContent=x.module;
  el('path').replaceChildren();
  x.path.forEach((part,i)=>{
    if(i)el('path').append(node('span','→','path-arrow'));
    el('path').append(node('span',part,i===0?'path-start':'path-node'));
  });
  el('reason').textContent=x.changed?'Explicitly marked changed.':x.path[0]+' changed; each following module directly depends on the previous one.';
  for(const b of el('waves').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.textContent===name));
}
function run(){
  try {
    plan=BuildReach.analyze(el('graph').value,el('changes').value);
    render();status('Plan updated. Select a module for its cause.','ok');
  } catch(error) {
    plan=null;el('results').hidden=true;el('export').disabled=true;status(error.message,'error');
  }
}
function dirty(){
  plan=null;el('results').hidden=true;el('export').disabled=true;status('Inputs changed. Analyze to refresh the rebuild plan.');
}
function reset(){el('graph').value=sample;el('changes').value='tokens';run();}
el('analyze').onclick=run;el('restore').onclick=reset;
el('graph').addEventListener('input',dirty);el('changes').addEventListener('input',dirty);
el('export').onclick=()=>{
  if(!plan)return;
  const b=new Blob([JSON.stringify(plan,null,2)+'\n'],{type:'application/json'});
  const url=URL.createObjectURL(b), a=document.createElement('a');
  a.href=url;a.download='build-reach-plan.json';document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  status('Exported the current plan.','ok');
};
reset();
