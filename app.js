'use strict';
const E=window.MedePallet,$=id=>document.getElementById(id),KEY='medepallet_v2',OLD='gplog_rack_v1';
const esc=v=>String(v??'').replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
const fmt=n=>n===null||!Number.isFinite(n)?'—':n.toLocaleString('pt-BR',{maximumFractionDigits:2});
const kg=n=>n===null||!Number.isFinite(n)?'—':fmt(n)+' kg', mm=n=>n===null||!Number.isFinite(n)?'—':fmt(n)+' mm';
const now=()=>{let d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const uid=()=>globalThis.crypto?.randomUUID?.()||'mp-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
const str=v=>typeof v==='string'?v.slice(0,200000):typeof v==='number'&&Number.isFinite(v)?String(v):'';
const machineBlank=()=>({id:uid(),name:'',serial:'',type:'Retrátil',configuration:'',source:'',reviewer:'',date:'',vertical:'',curve:'',origin:'pending',reviewSignature:null});
const facilityBlank=()=>({address:'',rackDoc:'',floorDoc:'',reviewer:'',date:'',moduleCap:'',floorCap:'',palletType:'',allowance:'',pattern:false,approvedMachines:[],origin:'pending',reviewSignature:null});
const levelBlank=()=>({id:uid(),label:'',kind:'beam',h:'',positions:'',unitCap:'',levelCap:'',maxW:'',maxD:'',maxH:'',maxLift:''});
const queryBlank=()=>({weight:'',cc:'',vertical:'',height:'',width:'',depth:'',quantity:'',palletType:'',checked:false});
const fresh=()=>({version:2,mode:'real',machines:[],selectedMachine:'',facility:facilityBlank(),levels:[],occupancy:{},query:queryBlank(),history:[],migrated:false});
let real=fresh(),demo=null,state=real,editing=null,toastTimer,storageWarning='',lastEv=null,viewLoaded=false;
const statusText={pending:'Pendente',blocked:'Bloqueado',demo:'Exemplo · dentro dos valores',compatible:'Compatível com os dados',neutral:'Sem avaliação'};
const badge=(s,l)=>'<span class="badge '+esc(s)+'">'+esc(l||statusText[s]||s)+'</span>';
const pages={consulta:'Consulta de carga',resultados:'Resultados por nível',equipamentos:'Empilhadeiras',estrutura:'Estrutura e piso',comparativo:'Comparativo',memoria:'Memória de cálculo',orientacoes:'Segurança'};
let page='consulta',saveDisabled=false;
let quickGroup=false,groupReal=[],groupDemo=[],quickSnapshot=null;
function notify(t){$('toast').textContent=t;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,5500)}
function showStorage(t){storageWarning=t;$('storageAlert').textContent=t;$('storageAlert').hidden=!t}
function log(action,target=''){state.history??=[];state.history.unshift({at:new Date().toISOString(),action,target});state.history=state.history.slice(0,200)}
function save(){
 if(state.mode==='demo')return true;
 if(saveDisabled){real.storageBlocked=true;return false}
 try{
  const snapshot=E.copy(real);snapshot.query.checked=false;snapshot.mode='real';delete snapshot.storageBlocked;
  localStorage.setItem(KEY,JSON.stringify(snapshot));delete real.storageBlocked;if(storageWarning&&storageWarning.startsWith('Falha ao salvar'))showStorage('');return true;
 }catch(e){real.storageBlocked=true;showStorage('Falha ao salvar os dados neste navegador. Exporte um backup e resolva o armazenamento antes de confiar no cadastro.');return false}
}
function changed(){state.query.checked=state.mode==='demo';if($('queryChecked'))$('queryChecked').checked=state.query.checked;save()}
function invalidateMachine(m){m.origin=state.mode==='demo'?'example':'pending';m.reviewSignature=null;$('machineReview').checked=false;changed()}
function invalidateStructure(){state.facility.origin=state.mode==='demo'?'example':'pending';state.facility.reviewSignature=null;$('structureReview').checked=false;changed()}
const dateOk=E.dateValid;
function currentMachine(){return state.machines.find(m=>m.id===state.selectedMachine)||null}
function machineReady(m){return !state.storageBlocked&&!!m&&m.origin==='reviewed'&&!E.machineErrors(m).length&&m.reviewSignature===E.machineSignature(m)}
function structureReady(){return !state.storageBlocked&&state.facility.origin==='reviewed'&&!E.structureErrors(state.facility,state.levels).length&&state.facility.reviewSignature===E.facilitySignature(state.facility,state.levels)}
function initial(){
 try {
  const raw=localStorage.getItem(KEY);
  if(raw){
   const obj=JSON.parse(raw);
   if(obj.version!==2||!Array.isArray(obj.machines)||!Array.isArray(obj.levels)||!obj.occupancy||!obj.facility||!obj.query||!Array.isArray(obj.history))throw Error('Cadastro incompatível');
   real=obj;real.mode='real';real.query.checked=false;
   if(!real.machines.some(m=>m.id===real.selectedMachine))real.selectedMachine='';
  }else{
   const old=JSON.parse(localStorage.getItem(OLD)||'null');
   if(old&&Array.isArray(old.equip)&&Array.isArray(old.levels)){
    const byLegacy=new Map();
    for(const [i,x] of old.equip.entries()){
     if(x.origem==='exemplo'||/\(exemplo\)/i.test(x.name||''))continue;
     const m={...machineBlank(),name:str(x.name),serial:str(x.ident),type:str(x.type)||'Outro',date:str(x.conferidoEm),source:'',reviewer:'',configuration:'',curve:(Array.isArray(x.table)?x.table:[]).filter(r=>Array.isArray(r)&&r.length===2).map(r=>[r[0],r[0],x.cc,r[1]].map(str).join(';')).join('\n')};
     byLegacy.set(i,m.id);real.machines.push(m);
    }
    real.selectedMachine=byLegacy.get(old.inputs?.equip)||'';
    real.levels=old.levels.slice(0,E.MAX_LEVELS).map((l,i)=>({...levelBlank(),label:'N'+(i+1),kind:E.mm(str(l.h),true)===0?'floor':'beam',h:str(l.h),levelCap:str(l.cap)}));
    real.history.unshift({at:new Date().toISOString(),action:'Migração do cadastro anterior como pendente',target:'Cadastro original preservado'});
    real.migrated=true;
   }
  }
 }catch(e){showStorage('Não foi possível ler o cadastro local. Os arquivos anteriores não foram apagados. Exporte o cadastro anterior e revise os dados.');real=fresh();real.storageBlocked=true;saveDisabled=true}
 state=real;
 if(!storageWarning)save();
}
const DEMO_EQ=[
 ['Retrátil 1,4 t · 8,5 m','Retrátil',600,[[6000,1400],[7000,1250],[8000,1050],[8500,900]]],
 ['Retrátil 1,6 t · 10,5 m','Retrátil',600,[[6500,1600],[8000,1400],[9500,1150],[10500,950]]],
 ['Retrátil 2,0 t · 12,5 m','Retrátil',600,[[7000,2000],[9000,1700],[11000,1300],[12500,1000]]],
 ['Contrabalançada elétrica 1,8 t','Contrabalançada elétrica',500,[[3300,1800],[4300,1650],[4800,1500]]],
 ['Contrabalançada GLP 2,5 t','Contrabalançada GLP',500,[[3000,2500],[4000,2300],[4500,2100]]],
 ['Contrabalançada diesel 3,0 t','Contrabalançada diesel',500,[[3000,3000],[4500,2700],[6000,2200]]],
 ['Patolada 1,2 t','Empilhadeira patolada',600,[[3000,1200],[4500,1000],[5400,800]]],
 ['Trilateral 1,5 t','Trilateral',600,[[8000,1500],[10000,1350],[12000,1100]]]];
function makeDemo(){
 let d=fresh();d.mode='demo';
 d.machines=DEMO_EQ.map(([name,type,cc,table],i)=>({...machineBlank(),id:'demo'+i,name:name+' (exemplo)',serial:'EXEMPLO '+(i+1),type,configuration:'Configuração fictícia',source:'Curva fictícia para treinamento',reviewer:'SIMULAÇÃO',date:now(),vertical:'700',curve:table.map(([h,cap],j)=>[j?table[j-1][0]+1:0,h,cc,cap].join(';')).join('\n'),origin:'example'}));
 d.selectedMachine=d.machines[2].id;
 d.facility={...facilityBlank(),address:'Módulo fictício',rackDoc:'Exemplo didático',floorDoc:'Exemplo didático',reviewer:'SIMULAÇÃO',date:now(),moduleCap:'12000',floorCap:'2000',palletType:'PBR EXEMPLO',allowance:'150',pattern:true,approvedMachines:d.machines.map(E.machineKey),origin:'example'};
 d.levels=Array.from({length:7},(_,i)=>({...levelBlank(),label:'N'+(i+1),kind:i?'beam':'floor',h:String(i*1800),positions:'2',unitCap:'1000',levelCap:'2000',maxW:'1000',maxD:'1200',maxH:'1400',maxLift:'12500'}));
 d.occupancy=Object.fromEntries(d.levels.map(l=>[l.id,'0;0']));
 d.query={weight:'900',cc:'600',vertical:'500',height:'1100',width:'1000',depth:'1200',quantity:'2',palletType:'PBR EXEMPLO',checked:true};
 return d;
}
function toggleDemo(){
 if(state.mode==='demo'){state=real;state.query.checked=false;demo=null;notify('Cadastro real preservado.');}
 else{demo=makeDemo();state=demo;notify('Exemplo aberto. Nenhum cadastro real foi modificado.')}
 quickGroup=false;editing=null;$('machineEditor').hidden=true;renderAll();navigate('consulta')
}
const F={
 query:[['weight','Peso bruto por palete (kg)','decimal','Ex.: 950,50'],['quantity','Paletes a adicionar neste nível','numeric','Ex.: 1'],['cc','Centro horizontal (mm)','numeric','Medido / documentado'],['vertical','Centro vertical (mm)','numeric','Condição da placa'],['height','Altura total da unidade (mm)','numeric','Incluindo o palete'],['width','Largura total (mm)','numeric','Dimensão externa'],['depth','Profundidade total (mm)','numeric','Sentido de entrada'],['palletType','Padrão de palete e apoio','text','Mesmo padrão do projeto']],
 machine:[['name','Nome / modelo','text','Ex.: Retrátil modelo XYZ'],['serial','Frota / número de série','text','Identificação única'],['type','Tipo','select',['Retrátil','Contrabalançada elétrica','Contrabalançada GLP','Contrabalançada diesel','Empilhadeira patolada','Trilateral','Outro']],['configuration','Mastro, garfos e implementos','text','Mastro, extensão, clamp, deslocamento...'],['vertical','Centro vertical máximo documentado (mm)','numeric','Limite da configuração/placa'],['source','Referência da placa / diagrama','text','Documento, revisão, foto arquivada'],['reviewer','Responsável pela conferência','text','Nome / identificação'],['date','Data da conferência','date','']],
 structure:[['address','Endereço do módulo','text','Ex.: Warehouse C / módulo 03'],['rackDoc','Referência do projeto / placa / inspeção','text','Documento e revisão'],['floorDoc','Referência do parecer do piso e circulação','text','Documento, bases e rodas'],['reviewer','Responsável técnico','text','Nome / identificação e registro quando aplicável'],['date','Data de conferência','date',''],['moduleCap','Carga total admissível nas longarinas do módulo (kg)','decimal','Conforme projeto'],['floorCap','Carga total adicional admissível direta no piso (kg)','decimal','0 se não autorizado'],['allowance','Adicional de elevação dos garfos (mm)','numeric','Verificado para o padrão de palete'],['palletType','Padrão de palete e apoio documentado','text','Identificação do padrão']],
 level:[['label','Identificação do nível','text','Ex.: N2'],['kind','Tipo de posição','select',[['floor','Piso'],['beam','Longarinas']]],['h','Cota de apoio (mm)','numeric','Piso = 0'],['positions','Posições autorizadas','numeric','Inteiro positivo'],['unitCap','Limite por posição (kg)','decimal','Conforme projeto'],['levelCap','Limite total do nível (kg)','decimal','Par de longarinas / piso'],['maxW','Largura máx. da unidade (mm)','numeric','Inclui as folgas previstas'],['maxD','Profundidade máx. da unidade (mm)','numeric','Inclui as folgas previstas'],['maxH','Altura máx. da unidade (mm)','numeric','Inclui as folgas previstas'],['maxLift','Elevação máx. admissível no endereço (mm)','numeric','Sem interferências, conforme projeto']]
};
function field(spec,obj,prefix,attrs=''){
 const [key,label,mode,placeholder]=spec,id=prefix+key,v=obj[key]??'';
 if(mode==='select'){
  const opts=placeholder.map(o=>Array.isArray(o)?o:[o,o]);
  const choices=opts.map(([a,b])=>'<option value="'+esc(a)+'"'+(a===v?' selected':'')+'>'+esc(b)+'</option>').join('');
  return '<label for="'+esc(id)+'">'+esc(label)+'<select id="'+esc(id)+'" name="'+esc(key)+'" '+attrs+'>'+choices+'</select></label>';
 }
 return '<label for="'+esc(id)+'">'+esc(label)+'<input id="'+esc(id)+'" name="'+esc(key)+'" type="'+(mode==='date'?'date':'text')+'" inputmode="'+(mode==='numeric'?'numeric':mode==='decimal'?'decimal':'text')+'" maxlength="'+(mode==='date'?10:mode==='text'?240:22)+'" '+(mode==='date'?'max="'+now()+'"':'')+' autocomplete="off" placeholder="'+esc(placeholder)+'" value="'+esc(v)+'" '+attrs+'></label>';
}
function listErrors(errors){return errors.length?'<ul class="reasons">'+[...new Set(errors)].map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':''}
function updateMode(){
 const example=state.mode==='demo';
 $('modePill').textContent=example?'Simulação fictícia':'Consulta técnica';$('modePill').className='mode-pill'+(example?' demo':'');
 $('demoBtn').textContent=example?'Voltar ao cadastro real':'Testar com exemplo';
 $('modeAlert').hidden=!example&&!state.migrated;
 $('modeAlert').textContent=example?'MODO EXEMPLO · Todos os dados desta simulação são fictícios. Nenhum resultado autoriza uma operação. O cadastro real está separado.':'Cadastro anterior preservado. Os valores migrados estão pendentes e devem ser reconferidos. Não reutilize capacidades antigas sem a documentação.';
 const check=$('queryChecked').closest('label').querySelector('span');check.textContent=example?'Confirmo que carga, ocupação e condições desta consulta são fictícias para treinamento.':'Conferi os pesos e a ocupação reais, o padrão e a estabilidade dos paletes, o estado da estrutura, a máquina/implementos, o piso, a rota e as interferências da manobra para esta consulta.';
 $('newMachine').disabled=example;$('addLevel').disabled=example;
 $('structureForm').inert=example;$('levelFields').inert=example;
 $('saveStructureDraft').disabled=example;$('saveStructureReview').disabled=example;$('structureReview').disabled=example;
 $('downloadLegacy').disabled=!legacyExists();
 $('importBackup').disabled=example;
}
function renderSteps(){
 const ms=currentMachine(),demoMode=state.mode==='demo',mReady=!state.storageBlocked&&machineReady(ms),fReady=!state.storageBlocked&&structureReady(),qReady=!E.queryErrors(state.query).length&&state.levels.length>0&&state.levels.every(l=>E.parseOccupancy(state.occupancy[l.id],E.positions(l.positions))!==null);
 $('steps').innerHTML=[
 ['equipamentos','1. Empilhadeira',demoMode?'demo':mReady?'compatible':'pending',demoMode?'Exemplo':mReady?'Conferência registrada':'Conferência pendente',ms?ms.name||'Sem nome':'Selecione e cadastre a máquina'],
 ['estrutura','2. Estrutura e piso',demoMode?'demo':fReady?'compatible':'pending',demoMode?'Exemplo':fReady?'Conferência registrada':'Conferência pendente',state.facility.address||'Identifique um módulo'],
 ['consulta','3. Carga e ocupação',qReady?'compatible':'pending',qReady?'Dados preenchidos':'Preencher',qReady?'Confira a ocupação de todas as posições':'Peso, dimensões e posições ocupadas']
 ].map(([url,t,s,l,sub])=>'<a class="step-card" href="#'+url+'"><b>'+esc(t)+'</b>'+badge(demoMode?'demo':s,demoMode&&url==='consulta'?'Exemplo · '+l:l)+'<span class="hint">'+esc(sub)+'</span></a>').join('');
}
function renderQuery(){
 const m=currentMachine();
 $('machineSelect').innerHTML='<option value="">Sem empilhadeira selecionada</option>'+state.machines.map(m=>'<option value="'+esc(m.id)+'">'+esc((m.name||'Sem nome')+(m.serial?' · '+m.serial:'')+(state.mode==='demo'?'':machineReady(m)?'':' · pendente'))+'</option>').join('');
 $('machineSelect').value=m?.id||'';
 $('rackLabel').textContent=state.facility.address||'Não cadastrado';
 $('machineNotice').textContent=m?(state.mode==='demo'?'Curva fictícia.':machineReady(m)?'Conferência registrada localmente. A revisão precisa estar vinculada à estrutura e ao piso.':'Máquina pendente. Consulte e registre a conferência do diagrama.'):'Nenhuma máquina selecionada. O resultado permanecerá pendente.';
 $('quickWeight').innerHTML='<div class="quick-weight">'+field(F.query[0],state.query,'q-')+'</div>';
 $('queryFields').innerHTML=F.query.slice(1).map(spec=>field(spec,state.query,'q-')).join('');
 $('queryChecked').checked=state.query.checked===true;
 renderOccupancy();renderSteps();renderGroupEditor();renderQuick();
}
function renderOccupancy(){
 $('occupancyFields').innerHTML=state.levels.length?state.levels.map(l=>{
  const p=E.positions(l.positions),arr=String(state.occupancy[l.id]??'').split(';');
  return '<div class="dynamic-card occupancy-card"><div><h3>'+esc(l.label||'Nível sem identificação')+'</h3><div class="hint">'+esc(mm(E.mm(l.h,true)))+' · '+(l.kind==='floor'?'Piso':'Longarinas')+'</div>'+(p?'<button type="button" class="btn secondary" data-empty="'+esc(l.id)+'" style="margin-top:8px">Nível vazio</button>':'')+'</div><div class="occ-positions">'+(p?Array.from({length:p},(_,i)=>'<label>Posição '+(i+1)+' (kg)<input inputmode="decimal" type="text" maxlength="22" autocomplete="off" placeholder="kg" data-occ="'+esc(l.id)+'" data-pos="'+i+'" value="'+esc(arr[i]??'')+'"></label>').join(''):'<p class="hint">Cadastre primeiro a quantidade de posições autorizadas.</p>')+'</div></div>';
 }).join(''):'<div class="dynamic-card"><p>Cadastre a estrutura para informar sua ocupação.</p><a class="btn secondary" href="#estrutura">Cadastrar módulo</a></div>';
}
function renderMachineList(){
 const demoMode=state.mode==='demo';
 $('machineList').innerHTML=state.machines.length?state.machines.map(m=>{
  const ready=machineReady(m),s=demoMode?'demo':ready?'compatible':'pending';
  let cc='';try{const b=E.parseBands(m.curve);cc=[...new Set(b.map(x=>x.cc))].map(x=>fmt(x)+' mm').join(' · ')}catch(e){}
  return '<div class="dynamic-card machine-item"><div><h3>'+esc(m.name||'Novo equipamento')+'</h3>'+badge(s,demoMode?'Curva fictícia':ready?'Conferido localmente':'Pendente')+'<p>'+esc([m.serial,m.type,cc].filter(Boolean).join(' · '))+'</p>'+(m.id===state.selectedMachine?'<p><b>Selecionado para a consulta</b></p>':'')+'</div><div class="actions"><button class="btn secondary" data-selectmachine="'+esc(m.id)+'" type="button">Selecionar</button><button class="btn secondary" data-editmachine="'+esc(m.id)+'" type="button">'+(demoMode?'Visualizar':'Editar')+'</button>'+(demoMode?'':'<button class="btn danger" data-deletemachine="'+esc(m.id)+'" type="button">Excluir</button>')+'</div></div>';
 }).join(''):'<div class="dynamic-card"><p>Nenhum equipamento real cadastrado. Cadastre uma máquina usando a placa identificada por frota ou número de série.</p></div>';
}
function renderMachineEditor(){
 const m=state.machines.find(m=>m.id===editing);
 $('machineEditor').hidden=!m;if(!m)return;
 $('machineTitle').textContent=m.name||'Novo equipamento';
 $('machineFields').innerHTML=F.machine.map(spec=>field(spec,m,'m-')).join('');
 $('m-curve').value=m.curve||'';$('machineReview').checked=false;
 const example=state.mode==='demo';
 $('machineForm').querySelectorAll('input,select,textarea').forEach(x=>x.disabled=example);
 $('saveMachineDraft').disabled=example;$('saveMachineReview').disabled=example;
 $('machineErrors').innerHTML='';
 renderCurvePreview(m);
}
function renderCurvePreview(m){
 const host=$('curvePreview');
 try{
  const b=E.parseBands(m.curve);
  host.innerHTML='<div class="curve-preview"><b>'+b.length+' faixas cadastradas</b>'+b.slice(0,18).map(x=>'<div>'+fmt(x.cc)+' mm CC · '+fmt(x.from)+' a '+fmt(x.to)+' mm · '+kg(x.cap/100)+'</div>').join('')+(b.length>18?'<div>… demais faixas no campo acima</div>':'')+'</div>';
 }catch(e){host.innerHTML='<div class="hint">'+esc(e.message)+'</div>'}
}
function renderStructure(){
 $('structureFields').innerHTML=F.structure.map(spec=>field(spec,state.facility,'s-')).join('');
 $('s-pattern').checked=state.facility.pattern===true;
 renderLinks();renderLevels();$('structureReview').checked=false;renderStructureBadge();
 $('structureErrors').innerHTML='';
}
function renderLinks(){
 $('machineLinks').innerHTML=state.machines.length?state.machines.map(m=>{
  const mk=E.machineKey(m),ok=state.mode==='demo'||machineReady(m),selected=state.facility.approvedMachines?.includes(mk);
  return '<label class="check dynamic-card"><input type="checkbox" data-linkmachine="'+esc(m.id)+'" '+(selected?'checked':'')+' '+(!ok?'disabled':'')+'><span>'+esc((m.name||'Sem nome')+(m.serial?' · '+m.serial:''))+'<br><span class="hint">'+esc(ok?'Configuração disponível para vincular':'Confira primeiro a máquina')+'</span></span></label>';
 }).join(''):'<p class="hint">Cadastre e confira uma empilhadeira para vincular sua configuração ao módulo.</p>';
}
function renderStructureBadge(){
 $('structureBadge').className='badge '+(state.mode==='demo'?'demo':structureReady()?'compatible':'pending');
 $('structureBadge').textContent=state.mode==='demo'?'Exemplo fictício':structureReady()?'Conferido localmente':'Pendente';
}
function renderLevels(){
 $('levelFields').innerHTML=state.levels.length?state.levels.map((l,i)=>'<div class="dynamic-card"><div class="level-head"><h3>'+esc(l.label||'Novo nível '+(i+1))+'</h3><button data-removelevel="'+esc(l.id)+'" class="btn danger" type="button">Excluir nível</button></div><div class="form-grid level-fields">'+F.level.map(spec=>field(spec,l,'l-'+l.id+'-','data-level="'+esc(l.id)+'"')).join('')+'</div></div>').join(''):'<p class="hint">Adicione os níveis do módulo. Inclua o piso somente onde o projeto autorizar armazenagem direta.</p>';
}
function renderHistory(){
 $('history').innerHTML=state.history?.length?state.history.map(h=>'<div class="dynamic-card"><b>'+esc(h.action)+'</b><div>'+esc(h.target||'')+'</div><span class="hint">'+esc(new Date(h.at).toLocaleString('pt-BR'))+'</span></div>').join(''):'<p class="hint">Nenhum registro de alteração neste cadastro.</p>';
}
function renderAll(){updateMode();renderQuery();renderMachineList();if(editing)renderMachineEditor();renderStructure();renderHistory();renderResults();renderComparison();renderQuick()}
function fallback(ev){
 const rows=ev.rows.filter(r=>r.h!==null).slice().reverse();
 $('rackVisualWrap').innerHTML=rows.length?rows.map(r=>'<div class="fb-level"><b>'+esc(r.label)+' · '+esc(mm(r.h))+'</b>'+badge(r.status)+'</div>').join(''):'<p>Cadastre níveis para visualizar o esquema.</p>';
}
function metric(label,value){return '<div class="metric"><span>'+esc(label)+'</span><b>'+esc(value)+'</b></div>'}
function renderResults(){
 const ev=E.evaluate(state,currentMachine());lastEv=ev;
 if(!ev.demo){
  ev.highest=null;
  ev.rows=ev.rows.map(r=>({...r,slots:[],capCalculated:null,status:r.status==='compatible'?'pending':r.status,reasons:[...r.reasons,ARRANGEMENT]}));
  ev.pending=[...ev.pending,ARRANGEMENT];
 }
 const summary=$('resultSummary'),high=ev.highest;
 let kind=high?(ev.demo?'demo':'compatible'):ev.rows.some(r=>r.status==='pending')||!ev.rows.length?'pending':'blocked';
 summary.className='result-summary '+kind;
 if(high)summary.innerHTML=badge(kind,ev.demo?'SIMULAÇÃO FICTÍCIA':'CONSULTA TÉCNICA')+'<h2 style="margin-top:9px">'+(ev.demo?'Maior nível dentro dos dados fictícios':'Maior cota compatível no cenário')+'</h2><p class="big">'+esc(high.label)+' · '+esc(mm(high.h))+'</p><p>Posições consideradas: '+esc(high.slots.join(', '))+' · '+esc(kg(high.capCalculated))+' de limite calculado por palete nesta alternativa.</p><p class="hint">As demais posições devem ser verificadas individualmente. Não é autorização de movimentação.</p>';
 else summary.innerHTML=badge(kind,kind==='pending'?'DADOS INSUFICIENTES':'BLOQUEADO')+'<h2 style="margin-top:9px">'+(kind==='pending'?'Nenhum nível indicado. Complete os dados.':'Nenhuma posição atende ao cenário informado.')+'</h2><p>'+ (kind==='pending'?'Consulte as pendências abaixo e revise os cadastros.':'Verifique o motivo dos bloqueios por nível.')+'</p>';
 $('resultTotals').innerHTML=[['Módulo',state.facility.address||'Não cadastrado'],['Carga nas longarinas (informada)',kg(ev.elevated)],['Carga direta no piso (informada)',kg(ev.floor)],['Palete a adicionar',kg(E.mass(state.query.weight)===null?null:E.mass(state.query.weight)/100)]].map(([a,b])=>'<div class="stat"><span>'+esc(a)+'</span><b>'+esc(b)+'</b></div>').join('');
 $('resultAlerts').innerHTML=(ev.globalBlocked.length?'<div class="banner safety"><div><b>Restrição do módulo</b>'+listErrors(ev.globalBlocked)+'</div></div>':'')+(ev.pending.length?'<div class="panel"><h2>Pendências da consulta</h2>'+listErrors(ev.pending)+'<div class="actions"><a class="btn secondary" href="#equipamentos">Empilhadeiras</a><a class="btn secondary" href="#estrutura">Estrutura e piso</a><a class="btn primary" href="#consulta">Revisar consulta</a></div></div>':'');
 $('resultRows').innerHTML=ev.rows.length?ev.rows.slice().reverse().map(r=>{
  const reasons=r.reasons.filter(x=>!ev.pending.includes(x)&&!ev.globalBlocked.includes(x));
  return '<article class="result-item '+esc(r.status)+'"><div class="result-head"><h3>'+esc(r.label)+' · '+esc(mm(r.h))+' <span class="hint">('+ (r.kind==='floor'?'piso':'longarinas')+')</span></h3>'+badge(r.status)+'</div><div class="result-metrics">'+metric('Elevação dos garfos',mm(r.lift))+metric('Capacidade da máquina',kg(r.capMachine))+metric('Carga resultante',kg(r.proposed))+metric('Limite calculado por palete',kg(r.capCalculated))+'</div><details class="info"><summary>Detalhes da posição e limites</summary><div class="result-metrics" style="margin-top:8px">'+metric('Limite por posição',kg(r.capUnit))+metric('Limite total do nível',kg(r.capLevel))+metric('Ocupação atual informada',kg(r.total))+metric('Posições consideradas',r.slots.length?r.slots.join(', '):'Não indicado')+'</div></details><div class="actions"><button type="button" class="btn secondary" data-memory="'+esc(r.id)+'">Ver cálculo deste nível</button></div>'+listErrors(reasons)+(ev.pending.length?'<p class="hint" style="margin-top:8px">Veja as pendências gerais da consulta acima.</p>':'')+'</article>'
 }).join(''):'<p>Nenhum nível cadastrado.</p>';
 fallback(ev);window.__rackLast={rows:ev.rows.filter(r=>r.h!==null).map((r,i)=>({idx:i+1,h:r.h,st:r.status==='compatible'?'compatible':r.status==='demo'?'demo':r.status==='blocked'?'bad':'none',label:statusText[r.status],name:r.label,maxTxt:''})),pallets:1,maxOk:0};
 if(page==='consulta')renderQuick();
}
function renderComparison(){
 const q=state.query,cc=E.mm(q.cc),vc=E.mm(q.vertical),h=E.mm(state.facility.allowance,true),example=state.mode==='demo';
 const levels=state.levels.filter(l=>E.mm(l.h,true)!==null).slice().sort((a,b)=>E.mm(b.h,true)-E.mm(a.h,true));
 $('comparison').innerHTML=(!state.machines.length||!levels.length||h===null||cc===null||vc===null)?'<p>Informe os centros de carga, o adicional de elevação, os níveis e os equipamentos antes de comparar.</p>':state.machines.map(m=>{
  const ok=example||machineReady(m);
  return '<div class="dynamic-card"><div class="result-head"><h3>'+esc(m.name||'Sem nome')+'</h3>'+badge(example?'demo':ok?'neutral':'pending',example?'Curva fictícia':ok?'Curva conferida':'Pendente')+'</div><p class="hint">'+esc(m.serial||'Sem identificação')+' · CC '+esc(mm(cc))+'</p>'+(ok?'<div class="result-metrics">'+levels.map(l=>{const lift=E.mm(l.h,true)+h,r=E.capacity(m,lift,cc,vc);return metric((l.label||'Nível')+' · '+mm(lift)+' garfos',r.cap!==null?kg(r.cap/100):(r.blocked?'Fora de alcance':'Sem faixa'));}).join('')+'</div>':'<p class="hint">Capacidade indisponível até nova conferência.</p>')+'</div>';
 }).join('');
}
// Read-only technical explanation: show the actual evaluation, never authorize a new result.
// All quotient calculations use the same integer hundredths of kg as the engine.
const ARRANGEMENT='O arranjo aprovado de carga por posição não é verificado pelo MedePallet. Não use a consulta para escolher vaga ou liberar carga.';
const contextForMemory=()=>{const m=currentMachine();return {m,f:state.facility,q:state.query,ev:E.evaluate(state,m)}};
function memoryContextHTML({m,f,q,ev}){
 const label=v=>typeof v==='string'&&v.trim()?v:'Não informado';
 const massKg=v=>{const x=E.mass(v,true);return x===null?null:x/100};
 const show=(pairs)=>'<div class="result-metrics">'+pairs.map(([a,b])=>metric(a,b)).join('')+'</div>';
 const mode=ev.demo?'SIMULAÇÃO FICTÍCIA · sem uso operacional':'Consulta técnica · documentos informados pelo usuário';
 return '<div class="banner '+(ev.demo?'warning':'safety')+'"><div><b>'+esc(mode)+'</b><p>O registro de conferência local não comprova autenticidade do documento, assinatura ou ART. As referências gerais não fornecem limites para o módulo avaliado.</p></div></div>'+
 '<div class="memory-grid"><article class="memory-card"><div class="result-head"><h3>Documento da máquina</h3>'+badge(ev.demo?'demo':machineReady(m)?'neutral':'pending',ev.demo?'Fictício':machineReady(m)?'Conferência registrada':'Pendente')+'</div>'+show([['Máquina / modelo',label(m?.name)],['Frota / série',label(m?.serial)],['Configuração',label(m?.configuration)],['Placa / diagrama / revisão',label(m?.source)],['Conferente',label(m?.reviewer)],['Data',label(m?.date)]])+'</article>'+
 '<article class="memory-card"><div class="result-head"><h3>Documentos da instalação</h3>'+badge(ev.demo?'demo':structureReady()?'neutral':'pending',ev.demo?'Fictício':structureReady()?'Conferência registrada':'Pendente')+'</div>'+show([['Módulo',label(f.address)],['Projeto / documento estrutural',label(f.rackDoc)],['Documento do piso e circulação',label(f.floorDoc)],['Conferente',label(f.reviewer)],['Data',label(f.date)],['Padrão de palete / apoio',label(f.palletType)],['Capacidade cadastrada do módulo (longarinas)',kg(massKg(f.moduleCap))],['Capacidade cadastrada de armazenagem direta no piso',kg(massKg(f.floorCap))]])+'</article></div>'+
 show([['Peso bruto por palete informado',kg(massKg(q.weight))],['Quantidade proposta',fmt(E.positions(q.quantity))],['Centro horizontal',mm(E.mm(q.cc))],['Centro vertical',mm(E.mm(q.vertical))],['Altura da carga',mm(E.mm(q.height))],['Largura × profundidade',mm(E.mm(q.width))+' × '+mm(E.mm(q.depth))],['Confirmação da consulta',q.checked?'Registrada nesta sessão':'Pendente']]);
}
function renderMemory(){
 const ctx=contextForMemory(),ev=ctx.ev,selector=$('memoryLevel'),prev=selector.value;
 $('memoryContext').innerHTML=memoryContextHTML(ctx);
 selector.innerHTML=ev.rows.length?ev.rows.map(r=>'<option value="'+esc(r.id)+'">'+esc(r.label+' · '+mm(r.h)+' · '+statusText[memoryStatus(r,ev)])+'</option>').join(''):'<option value="">Nenhum nível cadastrado</option>';
 selector.disabled=!ev.rows.length;
 selector.value=ev.rows.some(r=>r.id===prev)?prev:(ev.demo?ev.highest?.id:null)??ev.rows[0]?.id??'';
 $('memoryCalculation').innerHTML=memoryLevelHTML(ctx,ev.rows.find(x=>x.id===selector.value));
}
function memoryStatus(r,ev){return !ev.demo&&r.status==='compatible'?'pending':r.status}
function memoryLevelHTML({m,f,q,ev},r){
 if(!r)return '<div class="memory-note"><b>Memória numérica indisponível</b><p>Cadastre o equipamento, o módulo e a carga.</p>'+listErrors(ev.pending)+'</div>';
 const massKg=v=>{const x=E.mass(v,true);return x===null?null:x/100};
 const show=pairs=>'<div class="result-metrics">'+pairs.map(([a,b])=>metric(a,b)).join('')+'</div>';
 const l=state.levels.find(x=>x.id===r.id),floor=r.kind==='floor',n=E.positions(q.quantity),p=E.mass(q.weight),a=E.mm(f.allowance,true),occ=E.parseOccupancy(state.occupancy[r.id],E.positions(l.positions));
 const h=r.h, cglobal=massKg(floor?f.floorCap:f.moduleCap);
 const complete=state.levels.every(v=>E.parseOccupancy(state.occupancy[v.id],E.positions(v.positions))!==null);
 const globalTotal=complete?(floor?ev.floor:ev.elevated):null;
 const status='<div class="result-head"><h3>'+esc(r.label)+' · '+esc(mm(r.h))+' ('+(floor?'piso':'longarinas')+')</h3>'+badge(memoryStatus(r,ev))+'</div>';
 const geometry=show([['Cota de apoio h',mm(h)],['Adicional a',mm(a)],['Elevação H',mm(r.lift)],['Elevação máxima do endereço',mm(E.mm(l.maxLift,true))],['Altura admissível da carga',mm(E.mm(l.maxH))],['Largura × profundidade admissíveis',mm(E.mm(l.maxW))+' × '+mm(E.mm(l.maxD))]]);
 const occupancy=show([['Ocupação atual S',kg(r.total)],['Carga a adicionar A',kg(p!==null&&n!==null?p*n/100:null)],['Carga resultante S + A',kg(r.proposed)],['Limite por posição',kg(r.capUnit)],['Limite total do nível',kg(r.capLevel)],['Limite global cadastrado',kg(cglobal)],['Ocupação global T (completa)',kg(globalTotal)],['Posições do nível cadastradas',fmt(E.positions(l.positions))],['Posições simuladas',ev.demo&&r.slots.length?r.slots.join(', '):'Não indicadas']]);
 let html=status+'<div class="memory-card"><h3>Elevação e geometria</h3>'+geometry+(r.lift!==null?'<div class="formula">H = '+esc(mm(h))+' + '+esc(mm(a))+' = '+esc(mm(r.lift))+'</div>':'')+'</div><div class="memory-card"><h3>Ocupação e limites cadastrados</h3>'+occupancy+(occ?'<p>Massas informadas por posição: '+esc(occ.map((v,i)=>(i+1)+': '+kg(v/100)).join('; '))+'</p>':'<p>Ocupação incompleta. Um campo em branco não é considerado posição vazia.</p>')+'</div>';
 const upper=ev.rows.find(x=>h!==null&&x.h!==null&&x.h>h);
 const loadH=E.mm(q.height), cGlobal=E.mass(floor?f.floorCap:f.moduleCap,true), tGlobal=E.mass(globalTotal,true), sLevel=E.mass(r.total,true), cLevel=E.mass(l.levelCap,true);
 const yes=v=>v!==null;
 const formula=t=>'<div class="formula">'+esc(t)+'</div>';
 if(upper&&r.lift!==null&&loadH!==null)html+=formula('Comparação com apoio superior: '+mm(r.lift)+' + '+mm(loadH)+' = '+mm(r.lift+loadH)+(r.lift+loadH<upper.h?' < ':' ≥ ')+mm(upper.h));
 const band=r.lift===null||r.capMachine===null?null:E.parseBands(m.curve).find(b=>b.cc===E.mm(q.cc)&&b.from<=r.lift&&r.lift<=b.to);
 if(band&&r.capMachine!==null)html+='<div class="memory-card"><h3>Faixa de capacidade utilizada</h3>'+show([['Faixa de elevação',mm(band.from)+' a '+mm(band.to)],['Centro horizontal da faixa',mm(band.cc)],['Centro vertical máximo documentado',mm(E.mm(m.vertical))],['Capacidade residual da máquina',kg(r.capMachine)]])+'</div>';
 const cands=[['Capacidade residual da máquina',r.capMachine],['Limite cadastrado por posição',r.capUnit],['Saldo do nível por palete',[cLevel,sLevel,n].every(yes)?Math.floor((cLevel-sLevel)/n)/100:null],['Saldo do '+(floor?'piso':'módulo')+' por palete',[cGlobal,tGlobal,n].every(yes)?Math.floor((cGlobal-tGlobal)/n)/100:null]];
 html+='<div class="memory-card"><h3>Substituição numérica</h3>'+
  (r.proposed!==null&&p!==null&&n!==null?formula('Carga resultante = '+kg(r.total)+' + ('+fmt(n)+' × '+kg(p/100)+') = '+kg(r.proposed)):'')+
  (cands[2][1]!==null?formula('Saldo do nível / n = ('+kg(r.capLevel)+' − '+kg(r.total)+') / '+fmt(n)+' = '+kg(cands[2][1])):'')+
  (cands[3][1]!==null?formula('Saldo do '+(floor?'piso':'módulo')+' / n = ('+kg(cglobal)+' − '+kg(globalTotal)+') / '+fmt(n)+' = '+kg(cands[3][1])):'')+
  show(cands)+'<p>Parcelas divididas arredondadas para baixo ao centésimo de kg. Traço indica dado não disponível.</p></div>';
 if(ev.demo&&r.status==='demo'&&r.capCalculated!==null){
  html+=formula('Limite fictício = mínimo de ['+cands.map(x=>kg(x[1])).join('; ')+'] = '+kg(r.capCalculated))+
  '<p><b>Critério limitante:</b> '+esc(cands.filter(x=>x[1]===r.capCalculated).map(x=>x[0]).join('; '))+'. Exemplo exclusivamente didático.</p>';
 }else{
  html+='<div class="banner safety"><div><b>Limite final não apresentado</b>'+listErrors([...r.reasons,...(ev.demo?[]:[ARRANGEMENT])])+'</div></div>';
 }
 return html;
}
function printMemory(){
 const ctx=contextForMemory(),ev=ctx.ev;
 const section=$('page-memoria');
 const references=[...section.querySelectorAll('.panel')].slice(1).map(el=>el.outerHTML).join('');
 const report=document.createElement('article');report.id='mp-print-report';
 report.innerHTML='<h1>MedePallet · Memória de cálculo</h1><p>Consulta em '+esc(new Date().toLocaleString('pt-BR'))+' (horário local) · revisão do relatório 2.2 · motor 2.0</p><p><b>Não é laudo, projeto estrutural ou autorização de movimentação.</b></p>'+memoryContextHTML(ctx)+
  (ev.demo&&ev.highest?'<p><b>Maior cota do exemplo:</b> '+esc(ev.highest.label)+' · '+esc(mm(ev.highest.h))+' (maior cota entre os níveis que passaram no teste fictício).</p>':'')+
  (ev.rows.length?ev.rows.map(r=>'<section class="print-level">'+memoryLevelHTML(ctx,r)+'</section>').join(''):memoryLevelHTML(ctx,null))+references;
 document.getElementById(report.id)?.remove();document.body.append(report);document.body.classList.add('mp-printing');
 try{window.print()}catch{clearMemoryPrint();notify('Não foi possível abrir a impressão neste navegador.')}
}
function clearMemoryPrint(){document.getElementById('mp-print-report')?.remove();document.body.classList.remove('mp-printing')}
function bindMemoryReport(){
 for(const name of ['resultados','memoria']){
  const button=document.createElement('button');button.type='button';button.className='btn secondary';button.textContent='Imprimir / salvar PDF';button.onclick=printMemory;
  const head=$('page-'+name).querySelector('.page-head');(head.querySelector('.header-actions')||head).append(button);
 }
 $('resultRows').addEventListener('click',e=>{const b=e.target.closest('[data-memory]');if(!b)return;navigate('memoria');$('memoryLevel').value=b.dataset.memory;renderMemory()});
 const style=document.createElement('style');style.textContent=`
 #mp-print-report{display:none}
 @page{size:A4 portrait;margin:12mm}
 @media print{
 body.mp-printing>:not(#mp-print-report){display:none!important}
 html,body{background:white!important;color:#10223b!important;height:auto!important;overflow:visible!important}
 body.mp-printing>#mp-print-report{display:block!important;color:#10223b!important;font-family:Montserrat,Arial,sans-serif;font-size:10pt;line-height:1.35}
 #mp-print-report h1{font-size:19pt}#mp-print-report h2{font-size:14pt}#mp-print-report h3{font-size:11pt}
 #mp-print-report :is(h1,h2,h3,p,b,span,li,a){color:#10223b!important;overflow-wrap:anywhere}
 #mp-print-report :is(h2,h3){break-after:avoid}#mp-print-report .print-level{break-before:page}
 #mp-print-report :is(.metric,.formula,.banner,.sources li){break-inside:avoid}
 #mp-print-report :is(.memory-card,.panel,.banner,.memory-note,.result-head,.metric,.formula,.badge){background:white!important;color:#10223b!important;box-shadow:none!important;border-color:#b7c6d7!important}
 #mp-print-report .result-metrics{grid-template-columns:repeat(2,minmax(0,1fr));gap:4px}
 #mp-print-report .memory-grid{display:block}#mp-print-report .memory-card{margin:5px 0;padding:8px}
 #mp-print-report .actions,#mp-print-report a[href^="#"]{display:none!important}
 #mp-print-report .sources a[href^="http"]::after{content:" — " attr(href);display:block;font-size:8pt}
 }`;
 document.head.append(style);
 window.addEventListener('afterprint',clearMemoryPrint);
}

function groupList(){return state.mode==='demo'?groupDemo:groupReal}
function newPallet(){return {id:uid(),description:'',weight:'',height:state.query.height||'',cc:state.query.cc||'',vertical:state.query.vertical||''}}
function renderGroupEditor(){
 $('groupEditor').hidden=!quickGroup;$('quickWeight').hidden=quickGroup;
 $('singleTab').className='btn '+(!quickGroup?'primary':'secondary');$('groupTab').className='btn '+(quickGroup?'primary':'secondary');$('singleTab').setAttribute('aria-pressed',String(!quickGroup));$('groupTab').setAttribute('aria-pressed',String(quickGroup));
 $('evaluateBtn').textContent=quickGroup?'Gerar distribuição':'Consultar níveis';$('quickTitle').textContent=quickGroup?'Distribuição do conjunto':'Resultado por nível';
 $('quickDetailLink').hidden=quickGroup;
 for(const key of ['quantity','height','cc','vertical']){const el=$('q-'+key);if(el)el.closest('label').hidden=quickGroup;}

 $('groupItems').innerHTML=groupList().map((x,i)=>'<div class="group-pallet"><div class="result-head"><h3>Palete '+(i+1)+'</h3><button type="button" class="btn danger" data-removepallet="'+esc(x.id)+'">Remover</button></div>'+field(['description','Descrição / código','text','Ex.: Ref. ABC'],x,'p-'+x.id+'-','data-pallet="'+esc(x.id)+'"')+'<div class="form-grid">'+[['weight','Peso bruto (kg)','decimal','kg'],['height','Altura total (mm)','numeric','mm'],['cc','Centro horizontal (mm)','numeric','mm'],['vertical','Centro vertical (mm)','numeric','mm']].map(f=>field(f,x,'p-'+x.id+'-','data-pallet="'+esc(x.id)+'"')).join('')+'</div></div>').join('');
}
function quickState(){const v={...state,query:{...state.query}};if(v.mode==='demo')v.query.checked=true;return v}
function machineOnly(v,m){
 const w=E.mass(v.query.weight),cc=E.mm(v.query.cc),vc=E.mm(v.query.vertical),a=E.mm(v.facility.allowance,true),ready=v.mode==='demo'||machineReady(m);
 return v.levels.map(l=>{const h=E.mm(l.h,true),lift=h===null||a===null?null:h+a,c=ready?E.capacity(m,lift,cc,vc):{cap:null,reason:'Curva real pendente de conferência.'};return {id:l.id,label:l.label,h,lift,cap:c.cap===null?null:c.cap/100,ok:w!==null&&c.cap!==null&&w<=c.cap,reason:w===null?'Informe o peso':c.reason||(w>c.cap?'Peso excede a curva':'Dentro da curva')}})
}
function distribute(v,items,m){
 const work={...v,occupancy:{...v.occupancy}},placed=[],unplaced=[];
 const valid=items.map((item,i)=>({...item,index:i+1}));
 valid.sort((a,b)=>(E.mass(b.weight)||0)-(E.mass(a.weight)||0)||a.index-b.index);
 for(const item of valid){
  const q={...v.query,weight:item.weight,height:item.height,cc:item.cc,vertical:item.vertical,quantity:'1'};
  const ev=E.evaluate({...work,query:q},m);
  if(v.mode!=='demo'){unplaced.push({item,reasons:[ARRANGEMENT,...new Set([...ev.pending,...ev.globalBlocked,...ev.rows.flatMap(r=>r.reasons)])]});continue}
  const passing=ev.rows.find(r=>r.status===(v.mode==='demo'?'demo':'compatible'));
  if(!passing){unplaced.push({item,reasons:[...new Set([...ev.pending,...ev.globalBlocked,...ev.rows.flatMap(r=>r.reasons)])]});continue}
  const l=v.levels.find(x=>x.id===passing.id),idx=passing.slots[0],values=work.occupancy[l.id].split(';');
  values[idx-1]=item.weight;work.occupancy[l.id]=values.join(';');placed.push({item,levelId:l.id,label:passing.label,h:passing.h,slot:idx,trace:passing});
 }
 return {placed,unplaced,occupancy:work.occupancy};
}
function drawFront(v,ev,allocation){
 const rows=v.levels.slice().sort((a,b)=>(E.mm(b.h,true)??-1)-(E.mm(a.h,true)??-1));
 let model=[];
 const markup=rows.map((l,i)=>{
  const count=E.positions(l.positions)||0,occ=E.parseOccupancy(v.occupancy[l.id],count),r=ev?.rows.find(x=>x.id===l.id),pass=r&&['demo','compatible'].includes(r.status),draw=[];
  const h=E.mm(l.h,true),slots=Array.from({length:count},(_,j)=>{
   const a=allocation?.placed.find(x=>x.levelId===l.id&&x.slot===j+1),exist=occ&&occ[j]>0;
   const suggestion=!allocation&&pass&&r.slots.includes(j+1);
   const title=a?(a.item.description||'Palete '+a.item.index):exist?'Ocupado':suggestion?'Alternativa':'P'+(j+1);
   const value=a?kg(E.mass(a.item.weight)/100):exist?kg(occ[j]/100):suggestion?kg(E.mass(v.query.weight)/100):occ?'Vazio':'Não informado';
   if(a||suggestion)draw.push({slot:j+1,name:title,weight:value,width:E.mm(v.query.width),depth:E.mm(v.query.depth),height:E.mm(a?a.item.height:v.query.height),demo:v.mode==='demo'});
   return '<div class="rack-slot '+(a?'loaded':exist?'existing':suggestion?(v.mode==='demo'?'suggestion':'real-suggestion'):'')+'"><b>'+esc(title)+'</b><span>'+esc(value)+'</span></div>'
  }).join('');
  if(h!==null)model.push({h,name:l.label,idx:rows.length-i,st:allocation?(allocation.placed.some(a=>a.levelId===l.id)?(v.mode==='demo'?'demo':'compatible'):'none'):pass?(v.mode==='demo'?'demo':'compatible'):r?.status==='blocked'?'bad':'none',label:allocation?'Distribuição proposta':r?statusText[r.status]:'Sem avaliação',positions:count,loads:draw});
  return '<div class="rack-tier"><div class="rack-tier-info"><b>'+esc(l.label||'Nível')+'</b><span>'+esc(mm(h))+'</span></div><div class="rack-slot-grid">'+(slots||'<span>Posições não cadastradas</span>')+'</div></div>'
 }).join('');$('rackFront').innerHTML=markup||'<p style="padding:12px">Cadastre ou simule os níveis do módulo.</p>';
 $('rackVisualWrap').innerHTML='<div class="rack-front">'+markup+'</div>';
 window.__rackLast={rows:model,pallets:1,maxOk:0};if(!$('visualWrap').hidden&&window.rack3dView)window.rack3dView.update(window.__rackLast)
}
function renderQuick(){
 const v=quickState(),m=currentMachine(),ev=E.evaluate(v,m),demo=v.mode==='demo',single=machineOnly(v,m);
 let output='',allocation=null;
 if(!demo){ev.highest=null;ev.rows=ev.rows.map(r=>({...r,slots:[],capCalculated:null,status:r.status==='compatible'?'pending':r.status,reasons:[ARRANGEMENT,...r.reasons]}));ev.pending=[...ev.pending,ARRANGEMENT];}
 if(quickGroup){
  allocation=distribute(v,groupList(),m);const p=allocation.placed,u=allocation.unplaced;
  output='<div class="result-summary '+(demo?'demo':u.length||!groupList().length?'pending':'compatible')+'"><h2>'+p.length+' de '+groupList().length+' paletes distribuídos</h2><p>'+ (demo?'Simulação fictícia. ':'Modo real: o arranjo aprovado precisa ser verificado. ')+'Paletes mais pesados primeiro, nos níveis mais baixos disponíveis. Não garante solução ótima.</p></div>'+
  p.map(a=>'<div class="quick-result-row"><b>'+esc(a.item.description||'Palete '+a.item.index)+' · '+esc(kg(E.mass(a.item.weight)/100))+'</b><span>'+esc(a.label+' / posição '+a.slot)+'</span><details class="info" style="width:100%"><summary>Memória desta posição</summary><p>Elevação: '+esc(mm(a.trace.lift))+'; máquina: '+esc(kg(a.trace.capMachine))+'; limite por posição: '+esc(kg(a.trace.capUnit))+'; carga acumulada do nível: '+esc(kg(a.trace.proposed))+' de '+esc(kg(a.trace.capLevel))+'; saldo global antes da inclusão: '+esc(kg(a.trace.capRemainingModule))+'; limite calculado: '+esc(kg(a.trace.capCalculated))+'.</p></details></div>').join('')+
  u.map(a=>'<details class="info"><summary>'+esc(a.item.description||'Palete '+a.item.index)+' · Não distribuído</summary>'+listErrors(a.reasons.length?a.reasons:['Nenhuma posição cadastrada.'])+'</details>').join('');
 }else{
  const high=ev.highest;
  output='<div class="result-summary '+(high?(demo?'demo':'compatible'):'pending')+'"><h2>'+ (high?(demo?'Simulação: até '+esc(high.label):'Maior nível compatível: '+esc(high.label)):'Nenhum nível confirmado')+'</h2><p>'+ (high?esc(mm(high.h))+' · '+esc(kg(high.capCalculated))+' de limite por palete.': 'Veja a capacidade da máquina e as pendências do módulo.')+'</p><p class="hint">Cada nível é uma alternativa independente, não uma distribuição simultânea.</p></div>';
  const onlyMax=single.filter(r=>r.ok&&r.h!==null).sort((a,b)=>b.h-a.h)[0];if(onlyMax&&!high)output+='<div class="memory-note"><b>Somente pela curva da máquina: '+esc(onlyMax.label)+' · '+esc(mm(onlyMax.h))+'</b><p>Não indica nível liberado para armazenagem. Confira o arranjo e a estrutura com o responsável técnico.</p></div>';
  output+=ev.rows.slice().reverse().map(r=>{const c=single.find(x=>x.id===r.id);return '<div class="quick-result-row"><div><b>'+esc(r.label)+' · '+esc(mm(r.h))+'</b><div class="hint">'+esc(c?.cap==null?'Sem capacidade documentada': 'Máquina: '+kg(c?.cap)+(c.ok?' · dentro da curva':' · não atende ao peso'))+'</div></div>'+badge(r.status,demo&&r.status==='demo'?'Exemplo compatível':statusText[r.status])+(r.reasons.length?'<details class="info" style="width:100%"><summary>'+esc(c?.ok?'Máquina dentro da curva; conferir demais critérios':'Ver restrições')+'</summary>'+listErrors(r.reasons)+'</details>':'')+'</div>'}).join('');
 }
 $('quickResult').innerHTML=output;
 $('quickCompare').innerHTML=quickGroup?'<p>O conjunto usa a máquina selecionada. Altere o equipamento para recalcular a distribuição.</p>':v.machines.map(x=>{const rs=machineOnly(v,x).filter(r=>r.ok&&r.h!==null).sort((a,b)=>b.h-a.h);return '<div class="quick-result-row"><b>'+esc(x.name)+'</b><span>'+esc(rs.length?(demo?'Exemplo: ':'Somente máquina: ')+rs[0].label+' · '+mm(rs[0].h):'Sem faixa compatível')+'</span></div>'}).join('')||'<p>Cadastre um equipamento para comparar.</p>';
 drawFront(v,quickGroup?null:ev,allocation);
 quickSnapshot={v,ev,m,allocation};
}
function printQuick(){
 renderQuick();const {v,ev,m,allocation}=quickSnapshot;
 const sources=document.querySelector('#page-memoria .sources')?.parentElement?.innerHTML||'';
 const lines=allocation?allocation.placed.map(a=>({r:a.trace,title:(a.item.description||'Palete '+a.item.index)+' / '+a.label+' / P'+a.slot,w:E.mass(a.item.weight)/100,n:1})):ev.rows.map(r=>({r,title:r.label,w:E.mass(v.query.weight)===null?null:E.mass(v.query.weight)/100,n:E.positions(v.query.quantity)}));
 const calc=lines.map(({r,title,w,n})=>'<div class="print-block"><h3>'+esc(title)+' · '+esc(mm(r.h))+'</h3><p>Elevação: '+esc(mm(r.lift))+' = cota + adicional '+esc(mm(E.mm(v.facility.allowance,true)))+'. Carga proposta: '+esc(kg(w))+' × '+esc(fmt(n))+'; carga atual: '+esc(kg(r.total))+'; total: '+esc(kg(r.proposed))+'.</p><p>Máquina: '+esc(kg(r.capMachine))+'; posição: '+esc(kg(r.capUnit))+'; nível: '+esc(kg(r.capLevel))+'; saldo global: '+esc(kg(r.capRemainingModule))+'; limite calculado por palete: '+esc(kg(r.capCalculated))+'. '+esc(statusText[r.status])+'.</p>'+listErrors(r.reasons)+'</div>').join('');
 $('printReport').innerHTML='<h1>MEDEPALLET · Memória de cálculo</h1><p>'+esc(now())+' · '+(v.mode==='demo'?'SIMULAÇÃO FICTÍCIA':'CONSULTA TÉCNICA')+' · Sem autorização de movimentação.</p><p>Equipamento: '+esc(m?.name||'Não informado')+'; placa/revisão: '+esc(m?.source||'Não informada')+'; módulo: '+esc(v.facility.address)+'; projeto: '+esc(v.facility.rackDoc)+'; piso: '+esc(v.facility.floorDoc)+'.</p><div class="print-block"><h2>'+ (allocation?'Distribuição proposta':'Níveis alternativos')+'</h2><div class="rack-front">'+$('rackFront').innerHTML+'</div></div><h2>Resultados</h2>'+$('quickResult').innerHTML+'<h2>Memória numérica</h2><p>Limite = menor entre capacidade residual da máquina, limite por posição, saldo do nível dividido pela quantidade e saldo do módulo ou piso dividido pela quantidade. Sem extrapolação; parcelas arredondadas para baixo ao centésimo de kg.</p>'+calc+'<div class="print-block">'+sources+'</div>';
 $('printReport').hidden=false;window.print();$('printReport').hidden=true;
}

function refreshChecks(){renderSteps();renderStructureBadge();renderResults();renderComparison();renderQuick()}
function navigate(name,focus=true){
 if(!pages[name])name='consulta';
 if(location.hash!=='#'+name)history.replaceState(null,'','#'+name);
 page=name;
 for(const key of Object.keys(pages)){$('page-'+key).hidden=key!==name;const a=document.querySelector('nav [data-page="'+key+'"]');if(key===name)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')}
 $('breadcrumb').textContent=pages[name];
 document.querySelector('.sidebar').classList.remove('menu-open');$('menuToggle').setAttribute('aria-expanded','false');
 if(name==='consulta')renderQuery();if(name==='resultados')renderResults();if(name==='comparativo')renderComparison();if(name==='estrutura'){renderLinks();renderStructureBadge()}if(name==='orientacoes')renderHistory();if(name==='memoria')renderMemory();
 if(focus){window.scrollTo(0,0);$('title-'+name).focus({preventScroll:true})}
}
function legacyExists(){try{return !!localStorage.getItem(OLD)}catch(e){return false}}
function download(name,data){
 const href=URL.createObjectURL(new Blob([data],{type:'application/json'}));const a=document.createElement('a');a.href=href;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),3000)
}
function normalizeImport(x){
 if(x?.version!==2||!Array.isArray(x.machines)||!Array.isArray(x.levels)||x.machines.length>200||x.levels.length>E.MAX_LEVELS||x.mode==='demo')throw Error('Backup incompatível ou fictício.');
 let y=fresh();
 y.machines=x.machines.map(m=>{let t=machineBlank();for(const k of ['name','serial','type','configuration','source','reviewer','date','vertical','curve'])t[k]=str(m[k]);return t});
 for(const k of ['address','rackDoc','floorDoc','reviewer','date','moduleCap','floorCap','palletType','allowance'])y.facility[k]=str(x.facility?.[k]);
 y.levels=x.levels.map(l=>{let t=levelBlank();for(const k of ['label','kind','h','positions','unitCap','levelCap','maxW','maxD','maxH','maxLift'])t[k]=str(l[k]);return t});
 for(const k of ['weight','cc','vertical','height','width','depth','quantity','palletType'])y.query[k]=str(x.query?.[k]);
 y.history=[{at:new Date().toISOString(),action:'Backup importado como pendente',target:'Ocupação e vínculos devem ser refeitos'}];return y;
}
function bind(){
 document.querySelectorAll('form').forEach(form=>form.addEventListener('submit',e=>e.preventDefault()));
 window.addEventListener('hashchange',()=>navigate(location.hash.slice(1)));
 $('menuToggle').addEventListener('click',()=>{let a=document.querySelector('.sidebar').classList.toggle('menu-open');$('menuToggle').setAttribute('aria-expanded',String(a))});
 const theme=()=>{$('themeToggle').textContent=document.documentElement.dataset.theme==='light'?'Tema escuro':'Tema claro'};theme();
 $('themeToggle').addEventListener('click',()=>{const v=document.documentElement.dataset.theme==='light'?'dark':'light';document.documentElement.dataset.theme=v;try{localStorage.setItem('actionflow_theme',v)}catch(e){}theme()});
 $('demoBtn').onclick=toggleDemo;
 $('singleTab').onclick=()=>{if(quickGroup)changed();quickGroup=false;renderGroupEditor();renderQuick()};
 $('groupTab').onclick=()=>{if(!quickGroup)changed();quickGroup=true;$('quickMeasures').open=true;if(!groupList().length)groupList().push(newPallet());renderGroupEditor();renderQuick()};
 $('addPallet').onclick=()=>{if(groupList().length>=60){notify('Limite de 60 paletes por conjunto.');return}groupList().push(newPallet());changed();renderGroupEditor();renderQuick()};
 $('groupItems').oninput=e=>{const item=groupList().find(x=>x.id===e.target.dataset.pallet);if(!item||!['description','weight','height','cc','vertical'].includes(e.target.name))return;item[e.target.name]=e.target.value;changed();renderQuick()};
 $('groupItems').onclick=e=>{const b=e.target.closest('[data-removepallet]');if(!b)return;const items=groupList(),i=items.findIndex(x=>x.id===b.dataset.removepallet);if(i>=0){items.splice(i,1);changed();renderGroupEditor();renderQuick()}};
 $('printQuick').onclick=printQuick;

 $('memoryLevel').onchange=()=>renderMemory();
 bindMemoryReport();
 $('machineSelect').onchange=e=>{state.selectedMachine=state.machines.some(m=>m.id===e.target.value)?e.target.value:'';changed();renderQuery();renderMachineList();refreshChecks()};
 $('queryFields').oninput=$('quickWeight').oninput=e=>{if(!F.query.some(s=>s[0]===e.target.name))return;state.query[e.target.name]=e.target.value;changed();renderSteps();renderQuick()};
 $('occupancyFields').oninput=e=>{const id=e.target.dataset.occ,p=Number(e.target.dataset.pos);const l=state.levels.find(x=>x.id===id),count=l&&E.positions(l.positions);if(!count||p<0||p>=count)return;const vals=String(state.occupancy[id]??'').split(';');while(vals.length<count)vals.push('');vals[p]=e.target.value;state.occupancy[id]=vals.slice(0,count).join(';');changed();renderSteps();renderQuick()};
 $('occupancyFields').onclick=e=>{const b=e.target.closest('[data-empty]');if(!b)return;const l=state.levels.find(x=>x.id===b.dataset.empty),n=l&&E.positions(l.positions);if(!n)return;if(!confirm('Confirma que todas as '+n+' posições de '+(l.label||'este nível')+' estão vazias?'))return;state.occupancy[l.id]=Array(n).fill('0').join(';');changed();renderOccupancy();renderSteps();renderQuick()};
 $('queryChecked').onchange=e=>{state.query.checked=e.target.checked;save();renderSteps();renderQuick()};
 $('evaluateBtn').onclick=()=>{renderQuick();$('quickResult').scrollIntoView({block:'start'});};
 $('newMachine').onclick=()=>{if(state.mode==='demo')return;if(state.machines.length>=200){notify('Limite técnico de 200 equipamentos.');return}const m=machineBlank();state.machines.push(m);editing=m.id;log('Novo equipamento pendente',m.id);changed();renderMachineList();renderMachineEditor();$('machineEditor').scrollIntoView({block:'start'})};
 $('machineList').onclick=e=>{
  let b=e.target.closest('button');if(!b)return;
  if(b.dataset.selectmachine){state.selectedMachine=b.dataset.selectmachine;changed();renderMachineList();renderSteps();notify('Equipamento selecionado.');return}
  if(b.dataset.editmachine){editing=b.dataset.editmachine;renderMachineEditor();$('machineEditor').scrollIntoView({block:'start'});return}
  if(b.dataset.deletemachine&&state.mode!=='demo'){
   const m=state.machines.find(x=>x.id===b.dataset.deletemachine);if(!m||!confirm('Excluir '+(m.name||'este cadastro')+'? A máquina será removida da lista e dos vínculos da revisão atual.'))return;
   // Preserva registro completo, sem mudar a seleção para outro equipamento.
   try{localStorage.setItem('medepallet_deleted_'+Date.now()+'_'+m.id,JSON.stringify(m))}catch(e){notify('Não foi possível arquivar o cadastro. Exporte um backup antes de excluir.');return}
   state.machines=state.machines.filter(x=>x.id!==m.id);
   if(state.selectedMachine===m.id)state.selectedMachine='';
   if(editing===m.id){editing=null;$('machineEditor').hidden=true}
   state.facility.approvedMachines=(state.facility.approvedMachines||[]).filter(k=>{try{return JSON.parse(k)[0]!==m.id}catch(e){return false}});
   invalidateStructure();log('Equipamento excluído e arquivado',m.name||m.id);changed();renderMachineList();renderSteps();renderLinks();
  }
 };
 $('cancelMachine').onclick=()=>{editing=null;$('machineEditor').hidden=true};
 $('machineForm').oninput=e=>{
  const m=state.machines.find(m=>m.id===editing);if(!m||state.mode==='demo'||e.target.id==='machineReview')return;
  let k=e.target.name;if(!k||!['curve',...F.machine.map(s=>s[0])].includes(k))return;
  if(m[k]===e.target.value)return;m[k]=e.target.value;invalidateMachine(m);$('machineTitle').textContent=m.name||'Novo equipamento';$('machineErrors').innerHTML='';renderCurvePreview(m);renderMachineList();renderSteps();
 };
 $('saveMachineDraft').onclick=()=>{
  let m=state.machines.find(x=>x.id===editing);if(!m||state.mode==='demo')return;
  invalidateMachine(m);log('Equipamento salvo pendente',m.name||m.id);save();renderMachineList();renderSteps();notify('Cadastro salvo como pendente.')
 };
 $('saveMachineReview').onclick=()=>{
  let m=state.machines.find(x=>x.id===editing);if(!m||state.mode==='demo')return;
  let errors=E.machineErrors(m);
  if(state.machines.some(x=>x.id!==m.id&&x.serial.trim()&&x.serial.trim().toLowerCase()===m.serial.trim().toLowerCase()))errors.push('Frota/número de série duplicado.');
  if(!errors.length){if(/\bexemplo\b|\bfict[íi]c/i.test([m.name,m.serial,m.configuration,m.source,m.reviewer].join(' ')))errors.push('Substitua todos os dados de exemplo por documentação real.')}
  if(!$('machineReview').checked)errors.push('Confirme a conferência documental antes de registrar.');
  if(errors.length){$('machineErrors').innerHTML='<div class="banner warning"><div><b>Cadastro pendente</b>'+listErrors(errors)+'</div></div>';notify('Revise os campos destacados.');return}
  m.origin='reviewed';m.reviewSignature=E.machineSignature(m);log('Conferência de equipamento registrada',m.name+' · '+m.serial);changed();renderMachineList();renderSteps();renderLinks();$('machineErrors').innerHTML='';$('machineReview').checked=false;
  notify('Conferência registrada localmente. Vincule a máquina à estrutura.');
 };
 $('structureFields').oninput=e=>{if(state.mode==='demo'||!F.structure.some(s=>s[0]===e.target.name))return;if(state.facility[e.target.name]===e.target.value)return;state.facility[e.target.name]=e.target.value;invalidateStructure();renderStructureBadge();renderSteps()};
 $('s-pattern').onchange=e=>{if(state.mode==='demo')return;state.facility.pattern=e.target.checked;invalidateStructure();renderStructureBadge();renderSteps()};
 $('machineLinks').onchange=e=>{
  if(state.mode==='demo')return;let m=state.machines.find(x=>x.id===e.target.dataset.linkmachine);if(!machineReady(m))return;
  state.facility.approvedMachines=(state.facility.approvedMachines||[]).filter(k=>state.machines.some(x=>E.machineKey(x)===k)&&k!==E.machineKey(m));
  if(e.target.checked)state.facility.approvedMachines.push(E.machineKey(m));invalidateStructure();renderStructureBadge();renderSteps()
 };
 $('addLevel').onclick=()=>{if(state.mode==='demo'||state.levels.length>=E.MAX_LEVELS){notify('Limite técnico de níveis atingido.');return}const l=levelBlank();l.label='N'+(state.levels.length+1);state.levels.push(l);invalidateStructure();log('Novo nível pendente',l.label);save();renderLevels();renderStructureBadge();renderSteps()};
 $('levelFields').oninput=e=>{
  if(state.mode==='demo')return;let l=state.levels.find(x=>x.id===e.target.dataset.level);if(!l||!F.level.some(s=>s[0]===e.target.name))return;
  if(l[e.target.name]===e.target.value)return;if(['h','kind','positions'].includes(e.target.name))delete state.occupancy[l.id];
  l[e.target.name]=e.target.value;invalidateStructure();renderStructureBadge();renderSteps()
 };
 $('levelFields').onclick=e=>{const b=e.target.closest('[data-removelevel]');if(!b||state.mode==='demo')return;const l=state.levels.find(x=>x.id===b.dataset.removelevel);if(!l||!confirm('Excluir '+(l.label||'este nível')+'? O cadastro e a ocupação deste nível serão arquivados.'))return;try{localStorage.setItem('medepallet_deleted_'+Date.now()+'_'+l.id,JSON.stringify({level:l,occupancy:state.occupancy[l.id]}))}catch(e){notify('Não foi possível arquivar. Exporte um backup antes de excluir.');return}state.levels=state.levels.filter(x=>x.id!==l.id);delete state.occupancy[l.id];invalidateStructure();log('Nível excluído e arquivado',l.label);save();renderLevels();renderStructureBadge();renderSteps()};
 $('saveStructureDraft').onclick=()=>{if(state.mode==='demo')return;invalidateStructure();log('Estrutura salva pendente',state.facility.address);save();renderStructureBadge();notify('Estrutura salva como pendente.')};
 $('saveStructureReview').onclick=()=>{
  if(state.mode==='demo')return;const f=state.facility;
  f.approvedMachines=(f.approvedMachines||[]).filter(k=>state.machines.some(m=>machineReady(m)&&E.machineKey(m)===k));
  let errors=E.structureErrors(f,state.levels);
  if(/\bexemplo\b|\bfict[íi]c/i.test([f.address,f.rackDoc,f.floorDoc,f.reviewer].join(' ')))errors.push('Documentos fictícios não podem ser conferidos no modo real.');
  if(!$('structureReview').checked)errors.push('Confirme a conferência da estrutura, piso e manobra.');
  if(errors.length){$('structureErrors').innerHTML='<div class="banner warning"><div><b>Cadastro pendente</b>'+listErrors(errors)+'</div></div>';notify('Revise os dados antes de registrar.');return}
  f.origin='reviewed';f.reviewSignature=E.facilitySignature(f,state.levels);log('Conferência de estrutura e piso registrada',f.address);changed();$('structureReview').checked=false;$('structureErrors').innerHTML='';renderStructureBadge();renderSteps();notify('Conferência registrada localmente.')
 };
 $('show3d').onclick=()=>{
  const open=$('visualWrap').hidden;$('visualWrap').hidden=!open;$('show3d').textContent=open?'Fechar vista 3D':'Abrir vista 3D';$('show3d').setAttribute('aria-expanded',String(open));
  if(open){renderQuick();if(!viewLoaded){viewLoaded=true;const script=document.createElement('script');script.type='module';script.src='rack3d.js?v=20261217.5';script.onerror=()=>{viewLoaded=false;notify('Visualização esquemática 2D disponível.');};document.body.appendChild(script)}else if(window.rack3dView)window.rack3dView.update(window.__rackLast)}
 };
 $('reset3d').onclick=()=>window.rack3dView?.resetView();
 for(const id of ['machineForm','structureFields','levelFields','queryFields','occupancyFields']) $(id).addEventListener('change',e=>{if(e.target.tagName==='SELECT'||e.target.type==='date')$(id).oninput?.(e)});
 $('exportBackup').onclick=()=>{const x=E.copy(state);x.query.checked=false;download((state.mode==='demo'?'MedePallet_exemplo_':'MedePallet_backup_')+now()+'.json',JSON.stringify(x,null,2))};
 $('downloadLegacy').onclick=()=>{try{let old=localStorage.getItem(OLD);if(old)download('MedePallet_cadastro_anterior.json',old)}catch(e){notify('Cadastro anterior indisponível.')}};
 $('importBackup').onchange=async e=>{
  const file=e.target.files?.[0];e.target.value='';if(!file||state.mode==='demo')return;
  try{if(file.size>8000000)throw Error('Arquivo acima do limite técnico de 8 MB.');
   const y=normalizeImport(JSON.parse(await file.text()));
   if(!confirm('Substituir o cadastro local pelo backup? Os registros importados ficarão pendentes. A ocupação e os vínculos deverão ser refeitos.'))return;
   localStorage.setItem('medepallet_backup_before_import_'+Date.now(),localStorage.getItem(KEY)||JSON.stringify(real));
   localStorage.setItem(KEY,JSON.stringify(y));state=real=y;saveDisabled=false;showStorage('');editing=null;$('machineEditor').hidden=true;renderAll();navigate('consulta');notify('Backup importado como pendente.');
  }catch(err){notify('Importação não realizada: '+err.message)}
 };
}
initial();
 if(!real.query.width&&!real.query.depth){real.query.width='1000';real.query.depth='1200';}
 if(!real.query.quantity)real.query.quantity='1';
 if(!real.machines.length&&!real.levels.length&&!real.storageBlocked&&(!location.hash||location.hash==='#consulta')){demo=makeDemo();demo.query.weight='';demo.query.quantity='1';state=demo;}
 bind();renderAll();navigate(location.hash.slice(1)||'consulta',false);
