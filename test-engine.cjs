'use strict';
const assert=require('node:assert/strict'), E=require('./engine.js');
let checks=0;function equal(a,b,msg){assert.equal(a,b,msg);checks++}
function ok(b,msg){assert.ok(b,msg);checks++}
const date='2026-01-01';
function machine(over={}){const m={id:'m-1',name:'Modelo teste',serial:'F12',type:'Retrátil',configuration:'Mastro/garfos do ensaio fictício',source:'Documento teste',reviewer:'Teste',date,vertical:'700',curve:'0;6000;600;1400\n6001;8000;600;1050\n8001;8500;600;900\n8000;8000;1000;550',origin:'reviewed',...over};m.reviewSignature=E.machineSignature(m);return m}
function level(id,h,over={}){return {id,label:id,kind:h===0?'floor':'beam',h:String(h),positions:'2',unitCap:'1500',levelCap:'3000',maxW:'1300',maxD:'1600',maxH:'1400',maxLift:'12500',...over}}
function setup(over={}){const m=machine();const s={mode:'real',machines:[m],selectedMachine:m.id,facility:{address:'A1',rackDoc:'DOC-1',floorDoc:'DOC-2',reviewer:'Teste',date,moduleCap:'5000',floorCap:'3000',palletType:'PBR',allowance:'150',pattern:true,approvedMachines:[E.machineKey(m)],origin:'reviewed'},levels:[level('N1',0),level('N2',1800),level('N3',3600),level('N4',7850)],occupancy:{N1:'0;0',N2:'0;0',N3:'0;0',N4:'0;0'},query:{weight:'560',cc:'600',vertical:'500',height:'1100',width:'1000',depth:'1200',quantity:'1',palletType:'PBR',checked:true},...over};s.facility.reviewSignature=E.facilitySignature(s.facility,s.levels);return s}
function run(s){return E.evaluate(s,s.machines.find(m=>m.id===s.selectedMachine))}
function row(s,id){return run(s).rows.find(r=>r.id===id)}
function revise(s){s.facility.reviewSignature=E.facilitySignature(s.facility,s.levels);return s}
function remachine(s,m){s.machines=[m];s.selectedMachine=m.id;s.facility.approvedMachines=[E.machineKey(m)];return revise(s)}
let s=setup();
equal(run(s).highest.label,'N4','scenario valid');equal(row(s,'N4').capCalculated,1050);
s.query.cc='1000';equal(row(s,'N4').status,'blocked');equal(row(s,'N4').capMachine,550);ok(row(s,'N4').reasons.some(x=>x.includes('residual')));
s.query.cc='900';equal(row(s,'N4').status,'pending');equal(run(s).highest,null);
s=setup();s.query.cc='';equal(run(s).highest,null);
s=setup();s.query.vertical='800';equal(row(s,'N4').status,'blocked');
s=setup();s.query.checked=false;equal(run(s).highest,null);
s=setup();s.storageBlocked=true;equal(run(s).highest,null);
s=setup();s.machines[0].origin='pending';equal(run(s).highest,null);
s=setup();s.machines[0].curve='0;12500;600;99999';equal(run(s).highest,null,'changed review invalidates');
s=setup();s.facility.moduleCap='';equal(run(s).highest,null);
s=setup();s.facility.rackDoc='';equal(run(s).highest,null);
s=setup();s.facility.floorDoc='';equal(run(s).highest,null);
for(const bad of ['','-10','ab','1.200']){
 s=setup();s.levels[1].levelCap=bad;revise(s);equal(run(s).highest,null);ok(row(s,'N2').status!=='compatible')
}
s=setup();s.levels[1].levelCap='0';revise(s);equal(row(s,'N2').status,'blocked');equal(row(s,'N4').status,'compatible');
s=setup();s.levels[1].h='';revise(s);equal(run(s).highest,null);
s=setup();s.levels[1].h='0';revise(s);equal(run(s).highest,null);
s=setup();s.levels[1].h='3600';revise(s);equal(run(s).highest,null);
s=setup();s.levels[1].kind='floor';revise(s);equal(run(s).highest,null);
s=setup();s.levels[1].positions='1.9';revise(s);equal(run(s).highest,null);
s=setup();s.query.quantity='1.9';equal(run(s).highest,null);
s=setup();s.query.quantity='';equal(run(s).highest,null);
s=setup();s.facility.allowance='';revise(s);equal(run(s).highest,null);
s=setup();s.occupancy.N4='';equal(run(s).highest,null);
s=setup();s.occupancy.N4='0';equal(run(s).highest,null);
s=setup();s.occupancy.N3='1520;0';equal(run(s).highest,null);equal(row(s,'N4').status,'blocked');
s=setup();s.occupancy.N2='1300;1300';s.occupancy.N3='1200;1100';equal(row(s,'N4').status,'blocked');ok(row(s,'N4').reasons.some(x=>x.includes('módulo')));
s=setup();s.occupancy.N4='1000;0';s.levels[3].levelCap='1500';revise(s);equal(row(s,'N4').status,'blocked');ok(row(s,'N4').reasons.some(x=>x.includes('nível')));
s=setup();s.occupancy.N4='1000;0';s.query.quantity='2';equal(row(s,'N4').status,'blocked');ok(row(s,'N4').reasons.some(x=>x.includes('vazias')));
s=setup();s.facility.floorCap='0';revise(s);equal(row(s,'N1').status,'blocked');equal(row(s,'N2').status,'compatible');
s=setup();s.query.width='1400';equal(row(s,'N4').status,'blocked');
s=setup();s.query.depth='1700';equal(row(s,'N4').status,'blocked');
s=setup();s.query.height='1450';equal(row(s,'N4').status,'blocked');
s=setup();s.levels[3].maxLift='7999';revise(s);equal(row(s,'N4').status,'blocked');
s=setup();s.query.palletType='Outro';equal(run(s).highest,null);
s=setup();s.facility.approvedMachines=[];revise(s);equal(run(s).highest,null);
s=setup();s.levels[1].levelCap='3001';equal(run(s).highest,null,'alteração invalida conferência');
s=setup();s.selectedMachine='';equal(run(s).highest,null);
s=setup();s.mode='demo';s.machines[0].origin='example';s.facility.origin='example';equal(row(s,'N4').status,'demo');ok(run(s).rows.every(x=>x.status!=='compatible'));
s=setup();s.levels[3].positions='3';s.levels[3].levelCap='2000';s.occupancy.N4='0;0;0';s.query.quantity='3';s.query.weight='666,66';revise(s);equal(row(s,'N4').capCalculated,666.66);s.query.weight='666,67';equal(row(s,'N4').status,'blocked');
equal(E.parseBands('0;6000;600;1200,5')[0].cap,120050);equal(E.parseBands('0;6000;600;1200.5')[0].cap,120050);
for(let i=0,curve='0;6000;600;1200,5';i<10;i++){let [b]=E.parseBands(curve);curve=[b.from,b.to,b.cc,b.cap/100].join(';');equal(E.parseBands(curve)[0].cap,120050)}
for(const v of ['0;6000;600;1200.500','0;6000;600;1.200','0;6000;600;0xFF','0;6000;600;300;extra','0;6000;600;2\n6000;8000;600;1','0;6000;600;-1','6000;0;600;1200','0;6000;0;1200','0;6000;600;1200abc','0;6000;600;']){assert.throws(()=>E.parseBands(v));checks++}
equal(E.capacity(machine(),6000,600,500).cap,140000);equal(E.capacity(machine(),6001,600,500).cap,105000);equal(E.capacity(machine(),8500,600,500).cap,90000);equal(E.capacity(machine(),8501,600,500).blocked,true);
equal(E.capacity(machine({curve:'0;6000;600;1400\n7000;8500;600;900'}),6500,600,500).cap,null);
equal(E.capacity(machine({curve:'0;6000;600;1400\n8000;8000;1000;0'}),8000,1000,500).cap,0);
const refs={
 Hangcha:[[600,700,800,900,1000,1100,1200],[6000,1400,1210,1070,920,780,660,550],[6500,1300,1120,990,840,720,600,490],[7000,1200,1030,910,770,650,540,430],[7500,1100,940,830,700,580,470,370],[8000,1050,900,790,660,550,440,350],[8500,1000,850,750,620,510,410,320],[9000,900,770,670,550,450,350,260],[9500,800,680,590,480,380,290,200],[10000,700,590,510,400,310,230,150],[10500,550,450,390,300,210,130,60],[11000,350,280,230,150,80,10,0]],
 Toyota:[[500,600,1000],[3000,1600,1420,990],[4000,1600,1420,990],[5000,1600,1320,930],[6000,1510,1160,800],[7000,750,660,460],[7500,550,490,340]]
};
let audited=0;
for(const [name,[cc,...data]] of Object.entries(refs)){
 const base=machine({curve:data.map(r=>[r[0],r[0],cc[0],r[1]].join(';')).join('\n')});
 const actual=machine({curve:data.flatMap(r=>cc.map((v,i)=>[r[0],r[0],v,r[i+1]].join(';'))).join('\n')});
 for(const r of data) for(let j=1;j<cc.length;j++){
  const h=r[0],v=cc[j],limit=r[j+1];
  equal(E.capacity(base,h,v,500).cap,null,'A curva de outro CC deve bloquear a estimativa');
  const c=E.capacity(actual,h,v,500);equal(c.cap,limit*100);
  let sample=remachine(setup(),actual);sample.levels=[level('A',h-150,{positions:'1',unitCap:'10000',levelCap:'10000'})];sample.occupancy={A:'0'};sample.query.cc=String(v);sample.query.weight=String(limit+1);revise(sample);equal(run(sample).highest,null);equal(row(sample,'A').status,'blocked');audited++;
 }
}
equal(audited,78);
console.log('PASS',checks,'assertions; 78 comparative cases repeated (matching curve and wrong center).');
