/* MedePallet | Motor de conferência de dados, sem autorização operacional. */
(function(root,factory){
  const api=factory();
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.MedePallet=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const MAX_LEVELS=40, MAX_POSITIONS=30, MAX_BANDS=1500;
  const filled=v=>typeof v==='string'&&v.trim().length>0;
  const copy=o=>JSON.parse(JSON.stringify(o));
  const validId=v=>filled(v);
  function num(v,{zero=false,int=false,max=100000000}={}){
    if(typeof v==='number'){
      if(!Number.isFinite(v))return null;
      v=String(v);
    }
    if(typeof v!=='string')return null;
    const s=v.trim();
    if(!(int?/^\d+$/:/^\d+(?:[,.]\d{1,2})?$/).test(s))return null;
    const n=Number(s.replace(',','.'));
    return Number.isFinite(n)&&n<=max&&(zero?n>=0:n>0)?n:null;
  }
  const mm=(v,zero=false)=>num(v,{zero,int:true,max:100000});
  const mass=(v,zero=false)=>{let n=num(v,{zero});return n===null?null:Math.round(n*100)};
  const positions=v=>num(v,{int:true,max:MAX_POSITIONS});
  const qty=positions;
  function parseBands(text){
    if(!filled(text))throw Error('Informe as faixas da placa.');
    const rows=text.trim().split(/\r?\n/).filter(s=>s.trim());
    if(rows.length>MAX_BANDS)throw Error('Divida o cadastro. Limite técnico de '+MAX_BANDS+' linhas.');
    const bands=rows.map((line,i)=>{
      let p=line.split(';').map(s=>s.trim());
      if(p.length!==4)throw Error('Linha '+(i+1)+': informe quatro campos separados por ponto e vírgula.');
      let from=mm(p[0],true),to=mm(p[1],true),cc=mm(p[2]),cap=mass(p[3],true);
      if([from,to,cc,cap].includes(null)||from>to)throw Error('Linha '+(i+1)+': faixa, centro ou capacidade inválida. Use milímetros inteiros e kg sem separador de milhar.');
      return {from,to,cc,cap};
    }).sort((a,b)=>a.cc-b.cc||a.from-b.from||a.to-b.to);
    for(let i=1;i<bands.length;i++){
      const a=bands[i-1],b=bands[i];
      if(a.cc===b.cc&&b.from<=a.to)throw Error('Faixas sobrepostas ou repetidas no centro de '+b.cc+' mm. Revise a placa.');
    }
    return bands;
  }
  // Sem extrapolação, interpolação ou fórmula proporcional. Só consulta a faixa explícita.
  function capacity(machine,lift,cc,vertical){
    if(!machine||![lift,cc,vertical].every(Number.isSafeInteger)||lift<0||cc<=0||vertical<=0)return {cap:null,reason:'Dados da máquina ou centro de gravidade incompletos.'};
    const v=mm(machine.vertical);
    if(v===null)return {cap:null,reason:'Limite vertical do centro de gravidade não informado.'};
    if(vertical>v)return {cap:null,reason:'Centro de gravidade vertical acima da condição cadastrada.',blocked:true};
    let bands;
    try{bands=parseBands(machine.curve)}catch(e){return {cap:null,reason:e.message}}
    const matching=bands.filter(b=>b.cc===cc);
    if(!matching.length)return {cap:null,reason:'Sem curva aplicável ao centro horizontal de '+cc+' mm.'};
    const band=matching.find(b=>b.from<=lift&&lift<=b.to);
    if(!band){
      if(lift>Math.max(...matching.map(b=>b.to)))return {cap:null,reason:'Elevação acima da faixa documentada para esse centro.',blocked:true};
      return {cap:null,reason:'Elevação sem faixa correspondente na placa cadastrada.'};
    }
    if(band.cap===0)return {cap:0,reason:'Capacidade zero na faixa documentada.',blocked:true};
    return {cap:band.cap,reason:''};
  }
  function dateValid(s){if(!/^\d{4}-\d{2}-\d{2}$/.test(String(s)))return false;const d=new Date(s+'T00:00:00Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==s)return false;const now=new Date();const today=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0');return s<=today}
  const machineFields=['name','serial','type','configuration','source','reviewer','date','vertical','curve'];
  const facilityFields=['address','rackDoc','floorDoc','reviewer','date','moduleCap','floorCap','palletType','allowance','pattern','approvedMachines'];
  const levelFields=['id','label','kind','h','positions','unitCap','levelCap','maxW','maxD','maxH','maxLift'];
  function signature(o,keys){return JSON.stringify(keys.map(k=>o?.[k]??null))}
  const machineSignature=m=>signature(m,machineFields);
  const facilitySignature=(f,levels)=>JSON.stringify([signature(f,facilityFields),levels.map(l=>signature(l,levelFields))]);
  const machineKey=m=>JSON.stringify([m.id,machineSignature(m)]);
  function machineErrors(m){
    let errs=[];
    if(!m||!validId(m.id))return ['Selecione uma máquina cadastrada.'];
    for(const [k,label] of [['name','Nome/modelo'],['serial','Frota ou número de série'],['type','Tipo'],['configuration','Configuração e implementos'],['source','Referência da placa/diagrama'],['reviewer','Responsável pela conferência']])if(!filled(m[k]))errs.push(label+' não informado.');
    if(!dateValid(m.date))errs.push('Data de conferência inválida ou futura.');
    if(mm(m.vertical)===null)errs.push('Limite documentado do centro de gravidade vertical inválido.');
    try{parseBands(m.curve)}catch(e){errs.push(e.message)}
    return errs;
  }
  function levelNumbers(l){
    let n={h:mm(l.h,true),positions:positions(l.positions),unitCap:mass(l.unitCap,true),levelCap:mass(l.levelCap,true),maxW:mm(l.maxW),maxD:mm(l.maxD),maxH:mm(l.maxH),maxLift:mm(l.maxLift,true)};
    return n;
  }
  function structureErrors(f,levels){
    let errs=[];
    if(!f)return ['Cadastre a estrutura e o piso.'];
    for(const [k,label] of [['address','Endereço do módulo'],['rackDoc','Documento estrutural'],['floorDoc','Documento do piso e circulação'],['reviewer','Responsável técnico'],['palletType','Padrão de palete e apoio']])if(!filled(f[k]))errs.push(label+' não informado.');
    if(!dateValid(f.date))errs.push('Data de conferência da estrutura inválida ou futura.');
    if(mass(f.moduleCap,true)===null)errs.push('Capacidade total admissível do módulo não informada.');
    if(mass(f.floorCap,true)===null)errs.push('Limite de armazenagem direta no piso não informado (zero se não autorizado).');
    if(mm(f.allowance,true)===null)errs.push('Adicional de elevação dos garfos não informado.');
    if(f.pattern!==true)errs.push('Arranjo, distribuição e carga parcial precisam estar documentados.');
    if(!Array.isArray(f.approvedMachines)||!f.approvedMachines.length)errs.push('Nenhuma configuração de máquina foi vinculada ao documento do piso/estrutura.');
    if(!Array.isArray(levels)||!levels.length||levels.length>MAX_LEVELS)return errs.concat('Cadastre de 1 a '+MAX_LEVELS+' níveis.');
    let hs=new Set(),ids=new Set(),labels=new Set();
    for(const l of levels){
      const key=String(l.label||'').trim().toLowerCase(),n=levelNumbers(l);
      if(!key||!validId(l.id)||ids.has(l.id)||labels.has(key))errs.push('Identificações de nível ausentes ou repetidas.');
      ids.add(l.id);labels.add(key);
      if(Object.values(n).includes(null)){errs.push((l.label||'Nível')+': medidas, posições e capacidades incompletas ou inválidas.');continue}
      if(hs.has(n.h))errs.push('Alturas repetidas: '+n.h+' mm.');hs.add(n.h);
      if((l.kind==='floor'&&n.h!==0)||(l.kind==='beam'&&n.h===0)||!['floor','beam'].includes(l.kind))errs.push(l.label+': tipo e cota incompatíveis.');
      if(n.maxLift<n.h)errs.push(l.label+': limite de elevação inferior à cota de apoio.');
      if(n.maxH+n.h>100000)errs.push(l.label+': dimensões fora do intervalo suportado pela ferramenta.');
    }
    return errs;
  }
  function queryNumbers(q){
    return {w:mass(q.weight),cc:mm(q.cc),vertical:mm(q.vertical),height:mm(q.height),width:mm(q.width),depth:mm(q.depth),qty:qty(q.quantity)};
  }
  function queryErrors(q){
    const n=queryNumbers(q);
    let errs=[];
    for(const [k,l] of [['w','Peso bruto'],['cc','Centro horizontal'],['vertical','Centro vertical'],['height','Altura da unidade'],['width','Largura da unidade'],['depth','Profundidade da unidade'],['qty','Quantidade a adicionar']])if(n[k]===null)errs.push(l+' não informado ou inválido.');
    if(n.vertical!==null&&n.height!==null&&n.vertical>n.height)errs.push('Centro vertical acima da altura total da unidade.');
    if(!filled(q.palletType))errs.push('Informe o padrão de palete e apoio.');
    if(q.checked!==true)errs.push('Confirme a carga, a ocupação, a integridade da estrutura, a rota e as condições da manobra.');
    return errs;
  }
  function parseOccupancy(s,p){
    if(typeof s!=='string'||p===null||!s.trim())return null;
    const xs=s.split(';').map(v=>mass(v,true));
    return xs.length===p&&!xs.includes(null)?xs:null;
  }
  const sum=arr=>arr.reduce((a,b)=>a+b,0);
  const kg=c=>c===null?null:c/100;
  function evaluate(state,machine){
    const f=state.facility||{},q=state.query||{},levels=Array.isArray(state.levels)?state.levels:[],n=queryNumbers(q),demo=state.mode==='demo';
    let pending=[],globalBlocked=[];
    pending.push(...machineErrors(machine),...structureErrors(f,levels),...queryErrors(q));
    if(state.storageBlocked&&!demo)pending.push('Armazenamento local indisponível ou cadastro local incompatível.');
    if(!demo){
      if(machine?.origin!=='reviewed'||machine?.reviewSignature!==machineSignature(machine))pending.push('Máquina sem conferência registrada para a revisão atual.');
      if(f.origin!=='reviewed'||f.reviewSignature!==facilitySignature(f,levels))pending.push('Estrutura/piso sem conferência registrada para a revisão atual.');
    }
    if(machine&&!f.approvedMachines?.includes?.(machineKey(machine)))pending.push('Esta revisão da máquina não está vinculada à configuração estrutural e do piso.');
    if(filled(q.palletType)&&filled(f.palletType)&&q.palletType.trim()!==f.palletType.trim())globalBlocked.push('Padrão de palete/apoio diferente do cadastrado para este módulo.');
    let elevated=0,floor=0;
    const data=levels.map(l=>{
      const v=levelNumbers(l),occ=parseOccupancy((state.occupancy||{})[l.id],v.positions);
      if(!occ){pending.push((l.label||'Nível')+': informe os pesos de todas as posições (zero = vazia).');return {l,v,occ:null,total:null}}
      const total=sum(occ);
      if(v.unitCap!==null&&occ.some(w=>w>v.unitCap))globalBlocked.push(l.label+': carga existente excede limite unitário.');
      if(v.levelCap!==null&&total>v.levelCap)globalBlocked.push(l.label+': carga existente excede limite do nível.');
      if(l.kind==='floor')floor+=total;else elevated+=total;
      return {l,v,occ,total}
    }).sort((a,b)=>(a.v.h??Number.MAX_SAFE_INTEGER)-(b.v.h??Number.MAX_SAFE_INTEGER));
    const mod=mass(f.moduleCap,true),fl=mass(f.floorCap,true),extra=mm(f.allowance,true);
    if(mod!==null&&elevated>mod)globalBlocked.push('Carga existente excede capacidade total do módulo.');
    if(fl!==null&&floor>fl)globalBlocked.push('Carga existente excede limite de armazenagem direta no piso.');
    const rows=data.map(({l,v,occ,total},i)=>{
      const lift=v.h!==null&&extra!==null?v.h+extra:null;
      let blocked=[...globalBlocked],missing=[...pending],empty=occ?.map((w,j)=>w===0?j+1:null).filter(w=>w!==null)||[],slots=n.qty!==null?empty.slice(0,n.qty):[];
      const load=n.w!==null&&n.qty!==null?n.w*n.qty:null;
      const result={id:l.id,label:l.label||'Nível '+(i+1),kind:l.kind,h:v.h,lift,slots,total:kg(total),proposed:load===null||total===null?null:kg(total+load),capMachine:null,capUnit:kg(v.unitCap),capLevel:kg(v.levelCap),capRemainingModule:null,capCalculated:null};
      const c=capacity(machine,lift,n.cc,n.vertical);
      if(c.cap!==null)result.capMachine=kg(c.cap);
      if(c.reason)(c.blocked?blocked:missing).push(c.reason);
      if(occ&&n.qty!==null&&empty.length<n.qty)blocked.push('Posições vazias insuficientes (disponíveis: '+empty.length+').');
      if(lift!==null&&v.maxLift!==null&&lift>v.maxLift)blocked.push('Elevação necessária supera o limite de manobra do endereço.');
      for(const [k,limit,label] of [['width','maxW','Largura'],['depth','maxD','Profundidade'],['height','maxH','Altura']])if(n[k]!==null&&v[limit]!==null&&n[k]>v[limit])blocked.push(label+' da unidade excede o limite documentado.');
      // A altura de apoio do nível seguinte é apenas uma barreira geométrica adicional.
      const above=data.slice(i+1).find(x=>x.v.h!==null&&v.h!==null&&x.v.h>v.h);
      if(above&&n.height!==null&&lift!==null&&lift+n.height>=above.v.h)blocked.push('Sem espaço vertical entre apoios para a altura de carga durante a manobra.');
      const moduleRemaining=l.kind==='floor'?(fl===null?null:fl-floor):(mod===null?null:mod-elevated);
      if(moduleRemaining!==null&&pending.length===0)result.capRemainingModule=kg(Math.max(0,moduleRemaining));
      if(n.w!==null&&v.unitCap!==null&&n.w>v.unitCap)blocked.push('Peso bruto excede limite por posição.');
      if(n.w!==null&&c.cap!==null&&n.w>c.cap)blocked.push('Peso bruto excede capacidade residual da máquina.');
      if(load!==null&&total!==null&&v.levelCap!==null&&total+load>v.levelCap)blocked.push('Carga resultante excede capacidade do nível.');
      if(load!==null&&moduleRemaining!==null&&load>moduleRemaining)blocked.push(l.kind==='floor'?'Carga resultante excede o limite de armazenagem direta no piso.':'Carga resultante excede capacidade total do módulo.');
      if(missing.length===0&&blocked.length===0&&c.cap!==null&&v.unitCap!==null&&v.levelCap!==null&&total!==null&&n.qty!==null&&moduleRemaining!==null){
        result.capCalculated=kg(Math.max(0,Math.min(c.cap,v.unitCap,Math.floor((v.levelCap-total)/n.qty),Math.floor(moduleRemaining/n.qty))));
      }
      result.status=blocked.length?'blocked':missing.length?'pending':demo?'demo':'compatible';
      if(missing.length&&!demo){result.capMachine=null;result.capRemainingModule=null}
      result.reasons=[...new Set([...blocked,...missing])];
      return result;
    });
    const passing=rows.filter(r=>r.status===(demo?'demo':'compatible'));
    const highest=passing.length?passing[passing.length-1]:null;
    return {demo,rows,highest,pending:[...new Set(pending)],globalBlocked:[...new Set(globalBlocked)],elevated:kg(elevated),floor:kg(floor)};
  }
  return {MAX_LEVELS,MAX_POSITIONS,copy,num,mm,mass,positions,parseBands,capacity,machineErrors,structureErrors,queryErrors,parseOccupancy,machineSignature,facilitySignature,machineKey,evaluate,dateValid};
});
