import {ChevronDown} from "lucide-react";
import {EquipmentAudit,RemovedEquipment} from "./EquipmentAudit";
import { useEffect, useRef, useState } from "react";
import { api, date } from "./api";

type Panel = {
  printers: {id:string; label:string; serial:string|null; ip:string|null; supported:boolean; collector:string|null}[];
  collectors: {id:string; name:string}[];
  jobs: {batch:string; printer_id:string; status:string; received_at:string|null}[];
};
const labels:Record<string,string> = {CANCELLED:"Coleta cancelada",UNSUPPORTED:"Coleta em desenvolvimento",UNASSIGNED:"Sem coletor",WAITING:"Aguardando o coletor",EXPIRED:"Tempo de coleta expirado",FAILED:"Falha na coleta",READY:"PDF disponível"};

type Printer=Panel["printers"][number];

function PrinterEditor({printer,onClose,onSaved}:{printer:Printer|null;onClose:()=>void;onSaved:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [saving,setSaving]=useState(false),[error,setError]=useState("");
  useEffect(()=>{
    const element=dialog.current!;
    element.showModal();
    return ()=>element.close();
  },[]);
  const [lexmark,setLexmark]=useState(!!printer?.supported);
  async function save(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();
    const values=Object.fromEntries(new FormData(e.currentTarget));
    if(printer && !values.ip)delete values.ip;
    setSaving(true);setError("");
    try{
      await api(printer?"/printers/"+printer.id:"/printers",printer?"PUT":"POST",values);
      dialog.current?.close();onSaved();
    }catch(e){setError((e as Error).message);setSaving(false);}
  }
  function close(){dialog.current?.close();onClose();}
  return <dialog ref={dialog} className="equipment-audit-dialog printer-editor" aria-labelledby="printer-editor-title"
    onCancel={e=>{e.preventDefault();if(!saving)close();}}>
    <header><h2 id="printer-editor-title">{printer?"Editar impressora · "+printer.label:"Cadastrar impressora"}</h2></header>
    <form onSubmit={save}>
      <div className="equipment-audit-body">
        <label>Nome da impressora<input name="label" required maxLength={100} defaultValue={printer?.label}/></label>
        <label>IP da impressora<input name="ip" required={!printer||!!printer.ip||lexmark} maxLength={15}
          placeholder="192.168.1.200" defaultValue={printer?.ip||""} spellCheck={false}/></label>
        <label>Modelo para coleta<select name="profile" value={lexmark?"LEXMARK_MX511DE":"INVENTORY"} disabled={printer?.supported}
          onChange={e=>setLexmark(e.target.value==="LEXMARK_MX511DE")}>
          <option value="INVENTORY">Somente cadastro</option><option value="LEXMARK_MX511DE">Lexmark MX511de (LAB)</option>
        </select></label>
        <label>Número de série<input name="serial" required={lexmark} maxLength={60} readOnly={printer?.supported} defaultValue={printer?.serial||""}
          aria-describedby={printer?.supported?"printer-serial-note":undefined}/></label>
        {printer?.supported&&<small id="printer-serial-note">A série identifica o equipamento homologado e é somente leitura.</small>}
        {error&&<p role="alert">{error}</p>}
      </div>
      <footer><button type="button" disabled={saving} onClick={close}>Cancelar</button>
        <button disabled={saving}>{saving?"Salvando…":"Salvar cadastro"}</button></footer>
    </form>
  </dialog>;
}

export function PrinterPanel({admin}:{admin:boolean}){
  const [editor,setEditor]=useState<Printer|"new"|null>(null);
  const requestedBatch=useRef<string|null>(null);
  const [data,setData]=useState<Panel|null>(null);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [revision,refresh]=useState(0);
  useEffect(()=>{
    let live=true;
    let timer:ReturnType<typeof setTimeout>;
    async function load(){
      try {
        const next=await api<Panel>("/printers");
        if(live){setData(next);setError("");}
      }catch{if(live)setError("Não foi possível atualizar os relatórios.");}
      if(live)timer=setTimeout(load,5000);
    }
    void load();
    return ()=>{live=false;clearTimeout(timer);};
  },[revision]);
  useEffect(()=>{
    const jobs=data?.jobs;
    if(!jobs?.length || requestedBatch.current!==jobs[0].batch || jobs.some(job=>job.status==="WAITING"))return;
    requestedBatch.current=null;
    if(jobs.some(job=>job.status==="READY")){
      const link=document.createElement("a");
      link.href="/api/printers/batches/"+jobs[0].batch+"/download";
      link.download="relatorios-"+jobs[0].batch+".zip";
      document.body.appendChild(link);
      link.click();
      link.remove();
    }
  },[data]);
  async function change(path:string,method:string,body?:unknown){
    setBusy(true);
    try{const result=await api<{batch:string}|undefined>(path,method,body);if(result?.batch)requestedBatch.current=result.batch;setData(await api<Panel>("/printers"));refresh(x=>x+1);}
    catch{setError("Não foi possível concluir a operação. Confira o estado da coleta antes de tentar novamente.");}
    finally{setBusy(false);}
  }
  const ready=data?.jobs.filter(j=>j.status==="READY")??[];
  const waiting=data?.jobs.some(j=>j.status==="WAITING");
  return <section className="mon-card printer-panel"><div className="mon-page-title"><div><h1>Impressoras</h1><p>Solicite uma leitura nas lojas e baixe os relatórios em um arquivo ZIP.</p></div></div>
    {error&&<p role="alert">{error} <button onClick={()=>refresh(x=>x+1)}>Tentar novamente</button></p>}
    {!data&&!error&&<p role="status">Carregando impressoras…</p>}
    {data&&<><div className="printer-toolbar"><RemovedEquipment kind="printers" revision={revision}/>
    {admin&&<button aria-haspopup="dialog" onClick={()=>setEditor("new")}>Cadastrar impressora</button>}</div>
    {admin&&editor&&<PrinterEditor printer={editor==="new"?null:editor} onClose={()=>setEditor(null)}
      onSaved={()=>{setEditor(null);refresh(n=>n+1);}}/>}
    <div className="mon-actions"><button disabled={busy||waiting||!data.printers.some(p=>p.supported&&p.collector)} onClick={()=>void change("/printers/batches","POST")}>Solicitar relatórios de todas as impressoras</button>
    {ready.length>0&&<a href={'/api/printers/batches/'+ready[0].batch+'/download'}>Baixar ZIP ({ready.length} de {data.printers.length} disponíveis)</a>}</div>
    <div className="mon-table"><table><thead><tr><th>Equipamento</th><th>Computador coletor</th><th>Última solicitação</th><th>Ações</th></tr></thead><tbody>
    {data.printers.map(p=>{const job=data.jobs.find(j=>j.printer_id===p.id);return <tr key={p.id}><td><strong>{p.label}</strong><br/>{p.serial??"Série a confirmar"}{p.ip&&<div>IP {p.ip}</div>}</td><td><span className="printer-field" aria-hidden="true">Computador coletor</span>{p.supported?<span className="printer-collector-select"><select aria-label={'Coletor de '+p.label} value={p.collector??""} disabled={busy||waiting} onChange={e=>void change('/printers/'+p.id+'/collector','PUT',{collector:e.target.value||null})}><option value="">Selecione o computador da loja</option>{data.collectors.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select><ChevronDown size={16} aria-hidden="true"/></span>:"Coleta em desenvolvimento"}</td><td><span className="printer-field" aria-hidden="true">Última solicitação</span>{job?labels[job.status]:"Sem solicitação"}{job?.received_at&&<div>{date(job.received_at)}</div>}</td><td>
      <EquipmentAudit kind="printers" id={p.id} name={p.label} code={p.serial} shortLabel
        beforeAction={admin&&<button aria-haspopup="dialog" onClick={()=>setEditor(p)}>Editar</button>}
        afterAction={admin&&<button className="printer-remove" disabled={busy} onClick={()=>{
          if(window.confirm("Remover "+p.label+" e cancelar coletas pendentes? O histórico será preservado."))void change("/printers/"+p.id,"DELETE");
        }}>Remover</button>}/>
    </td></tr>;})}
    </tbody></table></div>{!data.printers.length&&<p>Nenhuma impressora cadastrada.</p>}</>}</section>;
}
