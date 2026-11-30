import { useEffect, useState } from "react";
import { api } from "./api";

const messages: Record<string,string> = {
  IDLE: "Pronto para testar.", PENDING: "Aguardando aceite no computador.",
  ACCEPTED: "Aceito no computador. Teste concluído sem acesso remoto.",
  DECLINED: "Pedido fechado no computador.", EXPIRED: "Pedido expirado.",
};

export function LabConsent({device}: {device:string}) {
  const path = "/lab/consent/" + device;
  const [state,setState] = useState(""), [busy,setBusy] = useState(false), [error,setError] = useState("");
  const [refresh,setRefresh] = useState(0);
  useEffect(() => {
    let live = true, timer: ReturnType<typeof setTimeout>;
    async function read() {
      try {
        const result = await api<{state:string}>(path);
        if (!live) return;
        setState(result.state); setError("");
        if (result.state === "PENDING") timer = setTimeout(read,1500);
      } catch { if (live) setError("Falha ao consultar a resposta."); }
    }
    void read();
    return () => { live = false; clearTimeout(timer); };
  }, [path,refresh]);
  async function ask() {
    setBusy(true);
    try { const result = await api<{state:string}>(path,"POST"); setState(result.state); setRefresh(r=>r+1); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  return <section className="mon-card"><h2>Teste de consentimento · RustDesk LAB</h2>
    <p>Envia um pedido local sem transmitir imagem ou habilitar controle.</p>
    <button disabled={busy || !state || state==="PENDING"} onClick={ask}>Solicitar aceite</button>
    <p role="status">{error || messages[state] || "Consultando…"}</p>
    {error && <button onClick={()=>setRefresh(r=>r+1)}>Consultar novamente</button>}
  </section>;
}
