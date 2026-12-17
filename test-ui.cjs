// Smoke test of the app controllers using a minimal simulated DOM.
// Browser layout still needs validation on real devices.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),E=require('./engine.js');
const html=fs.readFileSync(__dirname+'/index.html','utf8');
const src=fs.readFileSync(__dirname+'/app.js','utf8');
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
const elms={},elements=[];
const n=()=>{};
class El{
 constructor(id){this.id=id;this.hidden=false;this.checked=false;this.disabled=false;this.value='';this.textContent='';this.innerHTML='';this.className='';this.dataset={};this.style={};this.listeners={};this.classList={add:n,remove:n,toggle:()=>true};elements.push(this)}
 setAttribute(k,v){this[k]=v} removeAttribute(k){delete this[k]} addEventListener(k,v){this.listeners[k]=v}
 querySelectorAll(){return []} querySelector(s){return elm(this.id+'-'+s)} closest(s){return elm(this.id+'-'+s)} focus(){} scrollIntoView(){} appendChild(){} append(){} remove(){} click(){}
}
const elm=id=>elms[id]??(elms[id]=new El(id));
ids.forEach(elm);
const storage={};
const ctx=vm.createContext({console,window:{MedePallet:E,addEventListener:n,scrollTo:n},document:{getElementById:elm,querySelector:elm,querySelectorAll:()=>[],documentElement:{dataset:{theme:'dark'}},createElement:()=>new El('x'),body:elm('body'),head:elm('head')},localStorage:{getItem:k=>storage[k]??null,setItem:(k,v)=>storage[k]=String(v)},location:{hash:''},history:{replaceState:(a,b,h)=>ctx.location.hash=h},confirm:()=>true,setTimeout:n,clearTimeout:n,crypto:{randomUUID:()=>require('crypto').randomUUID()}});
const r=s=>vm.runInContext(s,ctx);
r(src);
assert.equal(r('state.mode'),'demo');assert.equal(r('state.query.weight'),'');assert.equal(r('real.machines.length'),0);r('toggleDemo()');assert.equal(r('state.mode'),'real');assert.equal(r('state.machines.length'),0);
assert.ok(elm('resultSummary').innerHTML.includes('DADOS INSUFICIENTES'));
r("navigate('memoria')");assert.ok(!elm('page-memoria').hidden);assert.ok(elm('memoryCalculation').innerHTML.includes('Memória numérica indisponível'));
r('toggleDemo()');assert.equal(r('state.mode'),'demo');assert.equal(r('lastEv.highest.label'),'N7');assert.ok(elm('resultSummary').innerHTML.includes('SIMULAÇÃO FICTÍCIA'));assert.ok(!elm('resultRows').innerHTML.includes('Compatível com os dados'));
r("navigate('memoria')");assert.ok(elm('memoryContext').innerHTML.includes('SIMULAÇÃO FICTÍCIA'));assert.ok(elm('memoryContext').innerHTML.includes('Curva fictícia para treinamento'));assert.ok(elm('memoryCalculation').innerHTML.includes('Substituição numérica'));assert.ok(elm('memoryCalculation').innerHTML.includes('Limite fictício = mínimo de [1.300 kg; 1.000 kg; 1.000 kg; 6.000 kg] = 1.000 kg'));assert.ok(elm('memoryCalculation').innerHTML.includes('10.950 mm'));
r("$('memoryLevel').value=state.levels[0].id;renderMemory()");assert.ok(elm('memoryCalculation').innerHTML.includes('Saldo do piso / n'));
r("state.query.cc='1000';renderResults();renderMemory()");assert.equal(r('lastEv.highest'),null);assert.ok(elm('memoryCalculation').innerHTML.includes('Limite final não apresentado'));assert.ok(!elm('memoryCalculation').innerHTML.includes('Limite fictício = mínimo'));
r("state.query.cc='600';state.query.weight='1100';renderMemory()");assert.ok(elm('memoryCalculation').innerHTML.includes('Limite final não apresentado'));assert.ok(elm('memoryCalculation').innerHTML.includes('Peso bruto excede limite por posição.'));

r("state.query.weight='900';state.query.cc='600';state.query.checked=true;quickGroup=true;groupDemo=[{id:'A',description:'A',weight:'1000',height:'1100',cc:'600',vertical:'500'},{id:'B',description:'B',weight:'900',height:'1100',cc:'600',vertical:'500'},{id:'C',description:'C',weight:'1100',height:'1100',cc:'600',vertical:'500'}];renderQuick()");
assert.equal(r('quickSnapshot.allocation.placed.length'),2);assert.equal(r('quickSnapshot.allocation.unplaced.length'),1);assert.equal(r('quickSnapshot.allocation.placed[0].slot'),1);assert.equal(r('quickSnapshot.allocation.placed[1].slot'),2);assert.equal(r('state.occupancy[state.levels[0].id]'),'0;0');
assert.ok(elm('rackFront').innerHTML.includes('A'));assert.ok(elm('quickResult').innerHTML.includes('Não distribuído'));
r('toggleDemo()');assert.equal(r('state.machines.length'),0);
r("$('newMachine').onclick();$('newMachine').onclick();$('newMachine').onclick();state.machines[0].name='A';state.machines[1].name='B';state.machines[2].name='C';state.selectedMachine=state.machines[1].id; let first=state.machines[0].id,chosen=state.selectedMachine;$('machineList').onclick({target:{closest(){return {dataset:{deletemachine:first}}}}});");
assert.equal(r('state.selectedMachine===chosen'),true);assert.equal(r("currentMachine().name"),'B');
r("$('machineList').onclick({target:{closest(){return {dataset:{deletemachine:chosen}}}}});");assert.equal(r('state.selectedMachine'),'');
r("state.levels=[];$('addLevel').onclick(); let h=state.levels[0].h;");assert.equal(r('h'),'');
assert.equal(r('state.levels[0].levelCap'),'');
assert.equal(r('state.levels[0].unitCap'),'');
assert.equal(r('state.query.checked'),false);
r("state.query.checked=true;save()");assert.equal(JSON.parse(storage.medepallet_v2).query.checked,false);
assert.ok(elm('page-resultados').hidden);
r("navigate('equipamentos')");assert.ok(!elm('page-equipamentos').hidden);assert.ok(elm('page-consulta').hidden);
console.log('PASS controller smoke test: initial lock, demo separation, no selection drift, blank level, persisted confirmation reset, navigation, trace and blocked trace.');
