import {EquipmentAudit,ComputerHistory} from "./EquipmentAudit";
import {ResetUserPassword} from "./ResetUserPassword";
import {CreateUser} from "./CreateUser";
import { PrinterPanel } from "./PrinterPanel";
import { FleetOverview } from "./FleetOverview";
import { AccessHistory } from "./AccessHistory";
import {DeviceMetricHistory} from "./DeviceMetricHistory";
import { useEffect, useState } from "react";
import { api,date,type User,type Device } from "./api";
import { ActivationAdmin } from "./ActivationAdmin";
import "./monitoring.css";
import { Users, Printer, Monitor, LayoutDashboard, Activity, History, LogOut, Search, SlidersHorizontal, Plus, ChevronRight, Moon, Sun, CheckCircle2, CircleOff } from "lucide-react";
import { DashboardOverview } from "./DashboardOverview";
import { DeviceActions } from "./DeviceActions";
import { WebSession } from "./WebSession";
import "./panel-design.css";
type Row=Record<string,any>;
const states:Record<string,string>={ONLINE:"Online",OFFLINE:"Offline",IN_SESSION:"Sessão ativa",DISABLED:"Desativado",ERROR:"Com erro"};
const num=(v:unknown,unit="")=>typeof v==="number"?v.toLocaleString("pt-BR",{maximumFractionDigits:1})+unit:"Não informado";
const bytes=(v:number)=>num(v/1073741824," GiB");
function disks(value:unknown):Row[]{try{return typeof value==="string"?JSON.parse(value):[];}catch{return [];}}
export function MonitoringPanel({user,onLogout}:{user:User;onLogout:()=>void}){
 const [page,setPage]=useState(0),[q,setQ]=useState(""),[city,setCity]=useState(""),[department,setDepartment]=useState(""),[version,setVersion]=useState(""),[state,setState]=useState(""),[filter,setFilter]=useState("");
 const [list,setList]=useState<Row>({items:[],total:0}),[summary,setSummary]=useState<Row|null>(null),[detail,setDetail]=useState<Row|null>(null),[selected,setSelected]=useState("");
 const [error,setError]=useState(""),[busy,setBusy]=useState(false),[loaded,setLoaded]=useState(false),[section,setSection]=useState("home"),[settings,setSettings]=useState<Row|null>(null),[users,setUsers]=useState<User[]|null>(null),[userRetry,setUserRetry]=useState(0),[userError,setUserError]=useState(false),[message,setMessage]=useState("");
 const [archiveRevision,setArchiveRevision]=useState(0);
 const [publicCode,setPublicCode]=useState("");
 const [requestedCode,setRequestedCode]=useState("");
 const normalizedCode=publicCode.replace(/\s/g,"").toUpperCase();
 const [connect,setConnect]=useState(false);
 const [showFilters,setShowFilters]=useState(false),[showActivation,setShowActivation]=useState(false);
 const [theme,setTheme]=useState<"light"|"dark">(()=>{try{return localStorage.getItem("uai-panel-theme")==="dark"?"dark":"light";}catch{return "light";}});
 const [action,setAction]=useState<{device:Row;left:number;top:number}|null>(null),[activationDevice,setActivationDevice]=useState<Row|null>(null);
 useEffect(()=>{try{localStorage.setItem("uai-panel-theme",theme);}catch{}},[theme]);

 const admin=user.role==="ADMIN";
 useEffect(()=>{
  if(section!=="users"||!admin)return;
  let live=true;
  setUsers(null);setUserError(false);
  api<User[]>("/users").then(rows=>{if(live)setUsers(rows);}).catch(()=>{if(live)setUserError(true);});
  return()=>{live=false;};
 },[section,admin,userRetry]);
 async function run(work:()=>Promise<void>){setBusy(true);setError("");try{await work();}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 async function load(signal?:AbortSignal){
  const query=new URLSearchParams({page:String(page),size:"25",q,city,department,version,state});if(filter)query.set(filter,"true");
  const [inventory,overview]=await Promise.all([api<Row>("/inventory?"+query),api<Row>("/monitoring/summary")]);
  if(!signal?.aborted){setList(inventory);setSummary(overview);setLoaded(true);}
 }
 useEffect(()=>{if(section!=="computers")return;const controller=new AbortController();const fetch=()=>void load(controller.signal).catch(e=>{if(!controller.signal.aborted){setError(e.message);setLoaded(true);}});const delay=setTimeout(fetch,250);const timer=setInterval(fetch,15000);return()=>{controller.abort();clearTimeout(delay);clearInterval(timer);};},[page,q,city,department,version,state,filter,section]);
 useEffect(()=>{if(!selected){setDetail(null);return;}let alive=true;const fetch=async()=>{try{const d=await api<Row>("/inventory/"+selected);if(alive)setDetail(d);}catch(e){if(alive)setError((e as Error).message);}};void fetch();const timer=setInterval(()=>void fetch(),15000);return()=>{alive=false;clearInterval(timer);};},[selected]);
 function removeComputer(device:Row){
  if(!window.confirm("Remover "+(device.friendly_name||device.name)+" do inventário e bloquear o acesso deste PC? O histórico será preservado."))return;
  void run(async()=>{
   await api("/inventory/"+device.id,"DELETE");
   setAction(null);setSelected("");setConnect(false);setSection("computers");
   setArchiveRevision(n=>n+1);setMessage("Computador removido. O histórico está em Histórico de alterações.");await load();
  });
 }
 function navigate(target:string){setRequestedCode("");setPublicCode("");setSection(target);setSelected("");setConnect(false);setShowActivation(false);setActivationDevice(null);setAction(null);setMessage("");}
 const field=(setter:(v:string)=>void)=>(e:React.ChangeEvent<HTMLInputElement|HTMLSelectElement>)=>{setter(e.target.value);setPage(0);};
 return <div className="monitor uai-shell uai-panel-design" data-theme={theme}>
 <a className="panel-skip" href="#panel-content">Ir para o conteúdo</a>
 <aside className="mon-sidebar"><div className="mon-brand"><img src="/brand/uai-logo.png" alt="Uai Telecom"/><div><b>Uai Suporte</b><small>Acesso remoto interno</small></div></div>
 <nav aria-label="Painel"><button aria-current={section==="home"?"page":undefined} onClick={()=>navigate("home")}><LayoutDashboard size={18}/>Visão geral</button><button aria-current={section==="computers"?"page":undefined} onClick={()=>navigate("computers")}><Monitor size={18}/>Computadores</button><button aria-current={section==="printers"?"page":undefined} onClick={()=>navigate("printers")}><Printer size={18}/>Impressoras</button><button aria-current={section==="monitoring"?"page":undefined} onClick={()=>navigate("monitoring")}><Activity size={18}/><span>Monitoramento</span></button><button aria-current={section==="history"?"page":undefined} onClick={()=>navigate("history")}><History size={18}/><span>Histórico de acessos</span></button>{admin&&<button aria-current={section==="users"?"page":undefined} onClick={()=>navigate("users")}><Users size={18}/>Usuários</button>}</nav>
 <div className="panel-sidebar-account">
   <span className="mon-avatar">TI</span><div className="panel-account-name"><b>Equipe de TI</b><small>On-Premises • LAB</small></div>
   <div className="panel-account-actions"><button aria-label={theme==="light"?"Ativar tema escuro":"Ativar tema claro"} title={theme==="light"?"Tema escuro":"Tema claro"} onClick={()=>setTheme(theme==="light"?"dark":"light")}>{theme==="light"?<Moon size={18}/>:<Sun size={18}/>}</button><button aria-label="Sair" title="Sair" onClick={()=>void run(async()=>{await api("/auth/logout","POST",{});onLogout();})}><LogOut size={17}/></button></div>
 </div></aside>
 <div className="mon-workspace">
 <main id="panel-content" tabIndex={-1}>{error&&<div role="alert" className="mon-error">{error}<button onClick={()=>setError("")}>Fechar aviso</button></div>}{message&&<p role="status">{message}</p>}
 {section==="home"&&!selected&&<DashboardOverview onOpen={id=>{setSelected(id);setDetail(null);}}/> }
 {section==="printers"&&!selected&&<PrinterPanel admin={admin}/>}
 {section==="monitoring"&&!selected&&<div className="panel-monitoring"><div className="mon-page-title"><div><h1>Monitoramento</h1><p>Disponibilidade e consumo ao longo do tempo.</p></div><span className="mon-update">Coletas atualizadas a cada 30 s</span></div><FleetOverview/></div>}
 {section==="history"&&!selected&&<AccessHistory onOpen={id=>{setSelected(id);setDetail(null);}}/>}
 {section==="computers"&&requestedCode&&<WebSession key={requestedCode} code={requestedCode} csrf={user.csrf} onClose={()=>setRequestedCode("")}/>}
 {section==="computers"&&!selected&&!requestedCode&&<>
 <div className="mon-page-title"><div><h1>Computadores</h1><p>Seus computadores, em um só lugar.</p></div><span className="mon-update">Atualização automática · 15 s</span></div>
 <section className="mon-inventory"><div className="mon-list-title"><div><h2>Computadores da Uai</h2><p>Consulte o estado e acesse os detalhes de cada computador.</p></div>{admin&&section==="computers"&&<button className="mon-primary" onClick={()=>{setActivationDevice(null);setShowActivation(!showActivation);}} aria-expanded={showActivation}><Plus size={17}/>Ativar computador</button>}</div>
 {["ADMIN","TECNICO","OPERADOR"].includes(user.role)&&<form className="mon-connect-code" onSubmit={event=>{
   event.preventDefault();
   if(/^[A-Z0-9]{12}$/.test(normalizedCode))setRequestedCode(normalizedCode);
 }}>
   <label htmlFor="connect-code">Conectar pelo código do aplicativo</label>
   <input id="connect-code" value={publicCode} onChange={e=>setPublicCode(e.target.value)} maxLength={24}
     autoComplete="off" spellCheck={false} placeholder="XXXX XXXX XXXX" />
   <button type="submit" disabled={!/^[A-Z0-9]{12}$/.test(normalizedCode)}>Solicitar acesso</button>
 </form>}
 <ComputerHistory revision={archiveRevision}/>
 {showActivation&&admin&&section==="computers"&&<ActivationAdmin key={activationDevice?.id||"new"} devices={activationDevice?[activationDevice as Device]:list.items as Device[]} initialRecovery={activationDevice?.id}/>}
 <div className="mon-toolbar"><label className="mon-search"><Search size={18}/><input aria-label="Pesquisar código, computador ou colaborador" placeholder="Buscar computador, código ou colaborador..." value={q} onChange={field(setQ)}/></label><label className="mon-state-filter"><span className="sr-only">Estado</span><select value={state} onChange={field(setState)}><option value="">Todos os estados</option>{Object.entries(states).map(([key,value])=><option key={key} value={key}>{value}</option>)}</select></label><button onClick={()=>setShowFilters(!showFilters)} aria-expanded={showFilters}><SlidersHorizontal size={16}/>Filtros</button></div>
 {showFilters&&<div className="mon-filters"><label>Cidade<input value={city} onChange={field(setCity)}/></label><label>Setor<input value={department} onChange={field(setDepartment)}/></label><label>Versão do aplicativo<input value={version} onChange={field(setVersion)}/></label><label>Alertas sustentados<select value={filter} onChange={field(setFilter)}><option value="">Todos</option><option value="lowDisk">Pouco armazenamento</option><option value="highCpu">CPU elevada</option><option value="highMemory">Memória elevada</option></select></label></div>}
 {!loaded&&<p role="status" className="mon-empty">Carregando computadores…</p>}
 <div className="mon-table"><table><thead><tr>{["Computador","Código","Colaborador","Loja","Cidade / setor","Estado","Última comunicação","Auditoria",""].map((x,i)=><th key={i}>{x||<span className="sr-only">Detalhes</span>}</th>)}</tr></thead><tbody>{list.items.map((d:Row)=><tr key={d.id}><td><div className="mon-computer"><span className="mon-device-icon"><Monitor size={20}/></span><div><button className="mon-name" onClick={()=>{setSelected(d.id);setDetail(null);}}>{d.friendly_name||d.name}</button><small>{d.friendly_name?d.name:d.os||"Sistema não informado"}</small></div></div></td><td><button className="mon-code" onClick={()=>{setSelected(d.id);setDetail(null);}}>{d.public_code||d.id}</button></td><td>{d.responsible||"Não definido"}</td><td>{d.store_name||"Não informada"}</td><td>{d.city||"Não definida"}<small>{d.department||"Sem setor"}</small></td><td><span className={"mon-state "+(d.online?"ONLINE":"OFFLINE")}>{d.online?<CheckCircle2 size={14}/>:<CircleOff size={14}/ >}{d.online?"Online":"Offline"}</span></td><td className="mon-date">{date(d.last_seen)}</td><td><EquipmentAudit kind="computers" id={d.id} name={d.friendly_name||d.name} code={d.public_code} shortLabel/></td><td><button className="mon-row-action" aria-label={"Ações de "+d.name} aria-haspopup="dialog" aria-expanded={action?.device.id===d.id} onClick={e=>{const rect=e.currentTarget.getBoundingClientRect();setAction({device:d,left:rect.right,top:rect.bottom+6});}}><ChevronRight size={18}/></button></td></tr>)}</tbody></table></div>
 {loaded&&list.items.length===0&&<div className="mon-empty"><Monitor size={28}/><h3>Nenhum computador encontrado</h3><p>Os computadores ativados aparecerão aqui. Confira também os filtros.</p></div>}
 <div className="mon-pagination"><span>Página {page+1} · {list.total} computadores</span><div><button disabled={page===0} onClick={()=>setPage(page-1)}>Anterior</button><button disabled={(page+1)*25>=list.total} onClick={()=>setPage(page+1)}>Próxima</button></div></div></section></>}
 {selected&&!detail&&<p>Carregando detalhes…</p>}
 {selected&&detail&&<div className="panel-device-detail"><button onClick={()=>{setSelected("");setConnect(false);}}>Voltar aos computadores</button><h1>{detail.device.friendly_name||detail.device.name}</h1><div className="mon-actions"><button onClick={()=>void run(async()=>{await navigator.clipboard.writeText(detail.device.public_code||detail.device.id);setMessage("Código público copiado.");})}>Copiar código público</button>{detail.canConnect&&<button onClick={()=>setConnect(true)}>Conectar</button>}{admin&&<><button disabled={busy||detail.device.revoked} onClick={()=>{if(window.confirm("Revogar este computador? Novos acessos e métricas serão bloqueados; o histórico será preservado."))void run(async()=>{await api("/devices/"+selected+"/revoke","POST",{});setDetail(await api<Row>("/inventory/"+selected));await load();});}}>Revogar dispositivo</button></>}</div>
 <EquipmentAudit key={"audit-"+selected} kind="computers" id={selected} name={detail.device.friendly_name||detail.device.name} code={detail.device.public_code}
   beforeAction={admin&&<button disabled={busy||!detail.device.revoked} title={detail.device.revoked?undefined:"Revogue o cadastro para autorizar uma nova ativação."} onClick={()=>{if(window.confirm("Autorizar nova ativação deste cadastro, preservando o código público?"))void run(async()=>{const t=await api<Row>("/activation-tokens","POST",{lifetimeSeconds:600,recoverDeviceId:selected});setMessage("Token de recuperação (10 minutos, uso único): "+t.token);});}}>Gerar nova ativação</button>}
   afterAction={admin&&<button disabled={busy} onClick={()=>removeComputer(detail.device)}>Remover computador</button>}/>
 {connect&&<WebSession code={detail.device.public_code||selected} csrf={user.csrf} onClose={()=>setConnect(false)}/>}
 <section className="mon-card"><h2>Identificação e dados detectados</h2><dl className="mon-facts">{[["Código público","public_code"],["Nome real no Windows","name"],["Usuário conectado no Windows","windows_user"],["Colaborador responsável","responsible"],["Loja","store_name"],["Cidade","city"],["Setor","department"],["Sistema operacional","os"],["Versão Uai Suporte","app_version"],["Versão do agente","agent_version"],["Integridade do agente","agent_health"],["Estado do serviço","service_state"],["IP interno","internal_ip"],["IP público observado","public_ip"]].map(([label,key])=><div key={key}><dt>{label}</dt><dd>{detail.device[key]||"Não informado"}</dd></div>)}<div><dt>Última inicialização do Windows</dt><dd>{date(detail.device.boot_at)}</dd></div><div><dt>Última comunicação</dt><dd>{date(detail.device.last_seen)}</dd></div><div><dt>Tempo desde inicialização</dt><dd>{num(detail.device.uptime_seconds," segundos")}</dd></div><div><dt>Online desde</dt><dd>{date(detail.device.online_since)}</dd></div><div><dt>Tempo online observado</dt><dd>{detail.device.online&&detail.device.online_since?num(Math.max(0,(Date.now()-Date.parse(detail.device.online_since))/60000)," minutos"):"Computador offline ou sem medição"}</dd></div></dl></section>
 {admin&&<form className="mon-card" key={selected} onSubmit={e=>{e.preventDefault();const body=Object.fromEntries(new FormData(e.currentTarget));void run(async()=>{await api("/inventory/"+selected,"PUT",body);setDetail(await api<Row>("/inventory/"+selected));setMessage("Dados administrativos atualizados. Código público preservado.");});}}><h2>Dados administrativos</h2><div className="mon-filters">{[["Nome amigável","friendlyName","friendly_name"],["Colaborador responsável","responsible","responsible"],["Loja","storeName","store_name"],["Cidade","city","city"],["Setor","department","department"],["Observações","notes","notes"],["Motivo da alteração","reason","reason"]].map(([label,name,key])=><label key={name}>{label}<input name={name} defaultValue={detail.device[key]||""} maxLength={name==="notes"?2000:name==="reason"?500:120}/></label>)}</div><button disabled={busy}>Salvar dados administrativos</button></form>}
 <DeviceMetricHistory id={selected}/><section className="mon-card"><h2>Recursos na última coleta</h2><p>CPU: {num(detail.device.cpu_pct,"%")} · Memória: {num(detail.device.memory_pct,"%")} · Menor espaço livre em disco: {num(detail.device.disk_free_pct,"%")}</p><p>Coleta: {date(detail.device.metric_at)} · {states[detail.device.state]}. Valores antigos não representam utilização atual.</p></section>
 <section className="mon-card"><h2>Memória na última coleta</h2>{detail.latest.length>0?<p>{bytes(detail.latest[0].memory_total-detail.latest[0].memory_available)} utilizados · {bytes(detail.latest[0].memory_available)} disponíveis de {bytes(detail.latest[0].memory_total)}</p>:<p>Sem métricas de memória recebidas.</p>}</section><section className="mon-card"><h2>Armazenamento por disco</h2>{disks(detail.latest[0]?.disks).map(d=><p key={d.volume}>{d.volume} · {bytes(d.totalBytes-d.freeBytes)} utilizados · {bytes(d.freeBytes)} livres de {bytes(d.totalBytes)}</p>)}{detail.latest.length===0&&<p>Sem métricas de armazenamento recebidas.</p>}</section>
 <section className="mon-card"><h2>Alterações administrativas</h2>{detail.changes.map((c:Row)=><p key={c.id}>{date(c.changed_at)} · {c.admin_name} · {c.field_name}: “{c.old_value}” → “{c.new_value}” {c.reason&&"· "+c.reason}</p>)}{detail.changes.length===0&&<p>Nenhuma alteração registrada.</p>}</section>
 <section className="mon-card"><h2>Conexões remotas — últimas 100</h2>{detail.connections.map((c:Row)=><p key={c.id}>{date(c.requested_at)} · {c.requester_name||"Usuário registrado na auditoria"} · {c.mode} · {c.result||c.status}</p>)}</section><section className="mon-card"><h2>Eventos do aplicativo e agente — últimos 100</h2>{detail.events.map((c:Row,i:number)=><p key={i}>{date(c.observed_at)} · {c.event_code}</p>)}</section></div>}
 {section==="settings"&&admin&&settings&&<ConfigForm settings={settings} save={body=>run(async()=>{await api("/monitoring/config","PUT",body);setSettings(await api<Row>("/monitoring/config"));setMessage("Configuração aplicada. Alertas sustentados serão reavaliados.");})}/>}
 {section==="users"&&admin&&<section className="mon-card panel-users"><CreateUser onCreated={()=>setUserRetry(n=>n+1)}/>{userError?<p role="alert">Falha ao consultar usuários. <button onClick={()=>setUserRetry(n=>n+1)}>Tentar novamente</button></p>:users===null?<p role="status">Carregando usuários…</p>:users.length===0?<p>Nenhuma conta cadastrada.</p>:<div className="mon-table"><table><caption>Contas cadastradas no painel</caption><thead><tr><th>Nome</th><th>Login</th><th>Estado</th><th>Ações</th></tr></thead><tbody>{users.map(u=><tr key={u.id}><td>{u.name}</td><td>{u.login}</td><td>{u.active?"Ativo":"Inativo"}</td><td>{u.active&&u.id!==user.id&&<ResetUserPassword user={u}/>}</td></tr>)}</tbody></table></div>}</section>}
 {action&&<DeviceActions device={action.device} anchor={action} admin={admin&&section==="computers"} onClose={()=>setAction(null)} onDetail={()=>{setSelected(action.device.id);setDetail(null);setAction(null);}} onConnect={()=>{setSelected(action.device.id);setDetail(null);setConnect(true);setAction(null);}} onActivation={()=>{setActivationDevice(action.device);setShowActivation(true);setAction(null);}} onRemove={()=>{const target=action.device;setAction(null);removeComputer(target);}} onCopied={()=>{setMessage("Código público copiado.");setAction(null);}}/>}
 </main></div></div>;
}
function ConfigForm({settings,save}:{settings:Row;save:(body:Row)=>Promise<void>}){
 const fields=[["heartbeatSeconds","heartbeat_seconds","Presença (segundos)",15,120],["metricsSeconds","metrics_seconds","Métricas (segundos)",30,600],["offlineSeconds","offline_seconds","Considerar offline após (segundos)",45,600],["cpuLimit","cpu_limit","Limite de CPU (%)",1,100],["memoryLimit","memory_limit","Limite de RAM (%)",1,100],["diskFreeLimit","disk_free_limit","Disco livre mínimo (%)",1,99],["durationSeconds","duration_seconds","Duração mínima do alerta (segundos)",60,3600],["silentSeconds","silent_seconds","Sem comunicação prolongada (segundos)",120,604800],["detailDays","detail_days","Retenção detalhada (dias)",1,7],["hourlyDays","hourly_days","Retenção por hora (dias)",7,365],["eventDays","event_days","Retenção de eventos (dias)",30,3650]];
 return <form className="mon-card" onSubmit={e=>{e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget));for(const [name] of fields)data[String(name)]=Number(data[String(name)]) as any;void save(data);}}><h1>Alertas e retenção</h1><div className="mon-filters">{fields.map(([name,key,label,min,max])=><label key={name}>{label}<input name={String(name)} type="number" required min={Number(min)} max={Number(max)} defaultValue={settings[String(key)]}/></label>)}<label>Versão esperada do aplicativo<input name="expectedApp" maxLength={40} defaultValue={settings.expected_app}/></label><label>Versão esperada do agente<input name="expectedAgent" maxLength={80} defaultValue={settings.expected_agent}/></label></div><p>Campos de versão vazios desativam esses alertas. Auditoria administrativa não é apagada pela retenção de métricas.</p><button>Salvar configurações</button></form>;
}
