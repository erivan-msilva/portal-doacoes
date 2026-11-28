import React, { useEffect, useMemo, useState } from "react";
import { ShieldAlert, ShieldCheck, Lock, LogOut, Plus, Eye, Pencil, Trash2, ArrowLeft, Code2, X, AlertTriangle, CheckCircle2, Clock, Users, ChevronRight, FlaskConical, ScrollText, Home as HomeIcon, HeartHandshake, KeyRound, Timer } from "lucide-react";

type Role = "doador" | "beneficiário" | "admin";
type Mode = "vulnerable" | "secure";
type Tab = "home" | "donations" | "test" | "logs";

type User = { id:number; name:string; role:Role; roleLabel:string; cpf:string; detail:string; initials:string; color:string };
type Donation = { key:string; numericId:number; uuid:string; ownerId:number; ownerName:string; valor:number; tipo:string; destino:string; isBenefit:boolean; recordId?:string | null; localOnly?:boolean };
type LogEntry = { key:string; time:string; user:string; action:string; reason:string; recordId?:string | null };

const USERS: User[] = [
  { id:1, name:"Ana Doadora", role:"doador", roleLabel:"Doador", cpf:"123.456.789-00", detail:"Doa alimentos e dinheiro com frequência.", initials:"AD", color:"#EE1B89" },
  { id:2, name:"Carlos Doador", role:"doador", roleLabel:"Doador", cpf:"987.654.321-00", detail:"Doa valores maiores e apoia o Abrigo.", initials:"CD", color:"#F3C84E" },
  { id:3, name:"Beatriz Beneficiária", role:"beneficiário", roleLabel:"Beneficiário", cpf:"456.789.123-00", detail:"Solicitou benefício. Não é doadora.", initials:"BB", color:"#7C3AED" },
  { id:4, name:"Admin Fictício", role:"admin", roleLabel:"Administrador", cpf:"111.222.333-44", detail:"Gerencia usuários e aprova benefícios.", initials:"AF", color:"#0F766E" },
];

const INITIAL: Donation[] = [
  { key:"init-1", numericId:1, uuid:"9f3a-2b1c", ownerId:1, ownerName:"Ana Doadora", valor:150, tipo:"Alimentos", destino:"Abrigo Esperança", isBenefit:false },
  { key:"init-2", numericId:2, uuid:"4d8e-91a2", ownerId:2, ownerName:"Carlos Doador", valor:500, tipo:"Dinheiro", destino:"Abrigo Esperança", isBenefit:false },
  { key:"init-3", numericId:3, uuid:"c7a1-04f9", ownerId:1, ownerName:"Ana Doadora", valor:80, tipo:"Roupas", destino:"Centro Comunitário", isBenefit:false },
  { key:"init-4", numericId:4, uuid:"b2e6-77c3", ownerId:2, ownerName:"Carlos Doador", valor:200, tipo:"Alimentos", destino:"Centro Comunitário", isBenefit:false },
  { key:"init-5", numericId:5, uuid:"e1d4-5a8b", ownerId:3, ownerName:"Beatriz Beneficiária", valor:0, tipo:"Benefício", destino:"Solicitação pendente", isBenefit:true },
  { key:"init-6", numericId:6, uuid:"0a9c-3f71", ownerId:1, ownerName:"Ana Doadora", valor:300, tipo:"Dinheiro", destino:"Abrigo Esperança", isBenefit:false },
];

function fmt(v:number){ return v.toLocaleString("pt-BR",{style:"currency",currency:"BRL"}); }
function nowTime(){ return new Date().toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit",second:"2-digit"}); }
function shortUuid(){ return Math.random().toString(16).slice(2,6)+"-"+Math.random().toString(16).slice(2,6); }
function maskCpf(cpf:string){ return "***.***.***-"+cpf.slice(-2); }

// CORRIGIDO PARA VS CODE: sem fetch("actions") - esse endpoint só existia no preview.
// Agora tudo é 100% local, sem backend. O CRUD funciona só com estado do React.
async function callRecords(action:string, _args:Record<string,unknown>){
  if(action === "records.list") return { records: [] };
  if(action === "records.create") return { id: `local-${Date.now()}-${Math.random().toString(16).slice(2,6)}` };
  return {};
}

export default function App(){
  const [mode, setMode] = useState<Mode>("vulnerable");
  const [selectedUserId, setSelectedUserId] = useState<number>(1);
  const [password, setPassword] = useState("123456");
  const [mfaStep, setMfaStep] = useState(false);
  const [mfaCode, setMfaCode] = useState("");
  const [loginError, setLoginError] = useState("");
  const [sessionMsg, setSessionMsg] = useState("");
  const [currentUser, setCurrentUser] = useState<User|null>(null);
  const [tab, setTab] = useState<Tab>("home");
  const [donations, setDonations] = useState<Donation[]>(INITIAL);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [apiNote, setApiNote] = useState("Versão VS Code — 100% local, sem backend. Doações e logs ficam só nesta sessão.");
  const [showCode, setShowCode] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [createValor, setCreateValor] = useState("150");
  const [createTipo, setCreateTipo] = useState("Dinheiro");
  const [createDestino, setCreateDestino] = useState("Abrigo Esperança");
  const [createMsg, setCreateMsg] = useState("");
  const [selectedKey, setSelectedKey] = useState<string|null>(null);
  const [editing, setEditing] = useState(false);
  const [editValor, setEditValor] = useState("");
  const [editTipo, setEditTipo] = useState("");
  const [editDestino, setEditDestino] = useState("");
  const [detailMsg, setDetailMsg] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [idorInput, setIdorInput] = useState("2");
  const [idorResult, setIdorResult] = useState<{status:number; donation?:Donation; msg:string}|null>(null);
  const [escalationResult, setEscalationResult] = useState<{status:number; msg:string}|null>(null);
  const [approveMsg, setApproveMsg] = useState("");
  const [sessionResult, setSessionResult] = useState<{status:number; msg:string}|null>(null);
  const [clearMsg, setClearMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const selectedUser = USERS.find(u=>u.id===selectedUserId) || USERS[0];

  // Load saved records on startup — no seed writes.
  useEffect(()=>{
    let cancelled=false;
    (async()=>{
      try{
        const dData = await callRecords("records.list", { collection:"donations" });
        const lData = await callRecords("records.list", { collection:"security_logs" });
        if(cancelled) return;
        const recDonations: Donation[] = (dData?.records||[]).map((r:any)=>{
          const v=r.value||{};
          return { key:`rec-${r.id}`, numericId:v.numericId||0, uuid:v.uuid||shortUuid(), ownerId:v.ownerId||0, ownerName:v.ownerName||"—", valor:Number(v.valor||0), tipo:v.tipo||"Dinheiro", destino:v.destino||"—", isBenefit:!!v.isBenefit, recordId:r.id };
        }).filter((d:Donation)=> d.numericId>0);
        const recLogs: LogEntry[] = (lData?.records||[]).map((r:any)=> ({ key:`log-${r.id}`, time:r.value?.time||"", user:r.value?.user||"", action:r.value?.action||"", reason:r.value?.reason||"", recordId:r.id }));
        if(recDonations.length) setDonations(prev=> [...prev, ...recDonations.filter(rd=> !prev.some(p=>p.recordId===rd.recordId))]);
        if(recLogs.length) setLogs(recLogs);
        setApiNote("Versão VS Code — 100% local, sem backend.");
      }catch(e){ if(!cancelled) setApiNote("Versão VS Code — 100% local, sem backend."); }
    })();
    return ()=>{ cancelled=true; };
  },[]);

  const myDonations = useMemo(()=> currentUser ? donations.filter(d=> d.ownerId===currentUser.id && !d.isBenefit) : [], [donations, currentUser]);
  const myTotal = myDonations.reduce((s,d)=> s+d.valor, 0);
  const visibleDonations = useMemo(()=>{
    if(!currentUser) return donations;
    if(mode==="vulnerable") return donations;
    if(currentUser.role==="admin") return donations;
    return donations.filter(d=> d.ownerId===currentUser.id);
  },[donations, currentUser, mode]);
  const selectedDonation = donations.find(d=> d.key===selectedKey) || null;

  async function addLog(action:string, reason:string){
    const entry: LogEntry = { key:`local-${Date.now()}-${Math.random().toString(16).slice(2,6)}`, time: nowTime(), user: currentUser?.name || "—", action, reason };
    setLogs(prev=> [entry, ...prev]);
    try{
      const data = await callRecords("records.create", { collection:"security_logs", value:{ time:entry.time, user:entry.user, action, reason }, idempotency_key:`log-${entry.key}` });
      if(data?.id) setLogs(prev=> prev.map(l=> l.key===entry.key ? {...l, recordId:data.id, key:`log-${data.id}`} : l));
    }catch{ /* keep local log for demo */ }
  }

  function doLogin(){
    setLoginError(""); setSessionMsg("");
    if(password!=="123456"){ setLoginError("Senha fictícia incorreta — use 123456 para esta demonstração."); return; }
    if(mode==="secure" && selectedUser.role==="admin" && !mfaStep){
      setMfaStep(true); setLoginError(""); return;
    }
    if(mode==="secure" && selectedUser.role==="admin" && mfaStep && mfaCode!=="123456"){
      setLoginError("Código MFA fictício incorreto — use 123456."); return;
    }
    setCurrentUser(selectedUser); setTab("home"); setMfaStep(false); setMfaCode(""); setSelectedKey(null);
  }

  function doLogout(msg=""){
    setCurrentUser(null); setTab("home"); setSelectedKey(null); setMfaStep(false); setMfaCode(""); setIdorResult(null); setEscalationResult(null); setSessionResult(null); setDetailMsg(""); setEditing(false); setConfirmDelete(false);
    if(msg) setSessionMsg(msg);
  }

  async function handleCreate(){
    setCreateMsg(""); setBusy(true);
    const valor = Number(createValor);
    if(!currentUser){ setCreateMsg("Faça login para criar."); setBusy(false); return; }
    if(!valor || valor<=0){ setCreateMsg("Informe um valor maior que zero."); setBusy(false); return; }
    const numericId = Math.max(0, ...donations.map(d=> d.numericId)) + 1;
    const uuid = shortUuid();
    const newDon: Donation = { key:`new-${Date.now()}`, numericId, uuid, ownerId:currentUser.id, ownerName:currentUser.name, valor, tipo:createTipo, destino:createDestino, isBenefit:false, localOnly:true };
    try{
      const data = await callRecords("records.create", { collection:"donations", value:{ numericId, uuid, ownerId:newDon.ownerId, ownerName:newDon.ownerName, valor, tipo:createTipo, destino:createDestino, isBenefit:false }, idempotency_key:`donation-${numericId}-${uuid}` });
      newDon.recordId = data?.id || null; newDon.localOnly=false; newDon.key = data?.id ? `rec-${data.id}` : newDon.key;
      setApiNote("Doação salva nos registros.");
    }catch(e){ setApiNote("Backend indisponível — doação visível só nesta sessão."); }
    setDonations(prev=> [newDon, ...prev]);
    setCreateMsg(`Doação criada! ID no modo atual: ${mode==="vulnerable" ? `#${numericId}` : uuid} • ${fmt(valor)} • ${createTipo} → ${createDestino}`);
    setShowCreate(false); setTab("donations");
    setBusy(false);
  }

  async function handleUpdate(){
    if(!selectedDonation || !currentUser) return;
    const isOwner = selectedDonation.ownerId===currentUser.id;
    const isAdmin = currentUser.role==="admin";
    if(mode==="secure" && !isOwner && !isAdmin){
      setDetailMsg("403 Forbidden — você não é o dono desta doação.");
      await addLog(`UPDATE /doacao/${selectedDonation.numericId}`, "Edição bloqueada — usuário não é dono");
      return;
    }
    const valor = Number(editValor);
    if(!valor || valor<=0){ setDetailMsg("Informe um valor válido."); return; }
    const updated: Donation = {...selectedDonation, valor, tipo:editTipo, destino:editDestino};
    setBusy(true);
    try{
      if(selectedDonation.recordId){
        await callRecords("records.replace", { collection:"donations", id:selectedDonation.recordId, value:{ numericId:updated.numericId, uuid:updated.uuid, ownerId:updated.ownerId, ownerName:updated.ownerName, valor, tipo:editTipo, destino:editDestino, isBenefit:updated.isBenefit } });
      }
      setDetailMsg("Doação atualizada.");
    }catch{ setDetailMsg("Backend indisponível — atualização visível só nesta sessão."); }
    setDonations(prev=> prev.map(d=> d.key===selectedDonation.key ? updated : d));
    setEditing(false); setBusy(false);
  }

  async function handleDelete(){
    if(!selectedDonation || !currentUser) return;
    const isOwner = selectedDonation.ownerId===currentUser.id;
    const isAdmin = currentUser.role==="admin";
    if(mode==="secure" && !isOwner && !isAdmin){
      setDetailMsg("403 Forbidden — você não pode excluir doação de outro usuário.");
      await addLog(`DELETE /doacao/${selectedDonation.numericId}`, "Exclusão bloqueada — usuário não é dono");
      setConfirmDelete(false); return;
    }
    setBusy(true);
    try{
      if(selectedDonation.recordId) await callRecords("records.delete", { collection:"donations", id:selectedDonation.recordId });
    }catch{ /* still remove locally for demo */ }
    setDonations(prev=> prev.filter(d=> d.key!==selectedDonation.key));
    setSelectedKey(null); setEditing(false); setConfirmDelete(false); setDetailMsg(""); setBusy(false);
  }

  function openDetail(d:Donation){
    setSelectedKey(d.key); setEditing(false); setDetailMsg(""); setConfirmDelete(false);
    setEditValor(String(d.valor)); setEditTipo(d.tipo); setEditDestino(d.destino);
  }

  async function testIdor(){
    if(!currentUser) return;
    const id = idorInput.trim();
    const found = donations.find(d=> String(d.numericId)===id || d.uuid===id);
    if(!found){ setIdorResult({status:404, msg:"Doação não encontrada. Tente um ID de 1 a 6."}); return; }
    if(mode==="vulnerable"){
      setIdorResult({status:200, donation:found, msg:"FALHA EXPLORADA: você viu dado de outro usuário sem ser dono!"});
    }else{
      const ok = found.ownerId===currentUser.id || currentUser.role==="admin";
      if(ok) setIdorResult({status:200, donation:found, msg:"Acesso permitido — você é o dono ou admin."});
      else { setIdorResult({status:403, msg:"Acesso negado — você não é o dono."}); await addLog(`IDOR /doacao/${id}`, "Leitura bloqueada — verificação de dono"); }
    }
  }

  async function testEscalation(){
    if(!currentUser) return;
    if(mode==="vulnerable"){ setEscalationResult({status:200, msg:"Falha: lista de usuários exposta sem RBAC no servidor."}); return; }
    // CORRIGIDO: antes até o admin recebia 403 no modo seguro
    if(currentUser.role==="admin"){ setEscalationResult({status:200, msg:"Acesso permitido — você é admin."}); return; }
    setEscalationResult({status:403, msg:"RBAC bloqueou — só admin pode ver /admin/usuarios."}); await addLog("ESCALAÇÃO /admin/usuarios", "RBAC bloqueou — perfil sem permissão de admin");
  }

  function testSession(){
    if(!currentUser) return;
    if(mode==="vulnerable"){ setSessionResult({status:200, msg:"Você continua logado. Falha: sessão sem expiração."}); }
    else { setSessionResult({status:401, msg:"Sessão expirada após 31 minutos."}); doLogout("Sessão expirada, faça login novamente."); }
  }

  async function clearLogs(){
    setBusy(true);
    try{ for(const l of logs){ if(l.recordId) await callRecords("records.delete", { collection:"security_logs", id:l.recordId }); } }catch{ /* keep local clear */ }
    setLogs([]); setClearMsg("Logs limpos."); setBusy(false);
  }

  function switchMode(m:Mode){ setMode(m); setIdorResult(null); setEscalationResult(null); setSessionResult(null); setApproveMsg(""); setDetailMsg(""); setClearMsg(""); setMfaStep(false); setMfaCode(""); setSelectedKey(null); setEditing(false); setConfirmDelete(false); setShowCreate(false); }

  const displayId = (d:Donation)=> mode==="vulnerable" ? `#${d.numericId}` : d.uuid;

  return (
    <div data-safe-area-inset-root style={{boxSizing:"border-box", paddingTop:"var(--safe-area-inset-top)"}} className="min-h-screen w-full overflow-x-clip bg-[#FFF1F1] text-[#22101A] pb-10">
      {/* Cabeçalho da demonstração */}
      <header className="mx-auto max-w-5xl px-4 pt-5 text-center">
        <p className="text-[11px] font-bold tracking-[0.22em] text-[#EE1B89]">BOOTCAMP • CYBERSECURITY • PROTÓTIPO EDUCACIONAL</p>
        <h1 className="font-display mt-2 text-[clamp(1.5rem,4vw,2.4rem)] font-bold leading-[1.05] [overflow-wrap:anywhere]">Simulação de Navegador — Portal de Doações</h1>
        <div className="mt-3 inline-flex flex-wrap items-center justify-center gap-2">
          <span className="rounded-full bg-[#22101A] px-3 py-1.5 text-[11px] font-bold tracking-wide text-white">EDUCACIONAL • DADOS FICTÍCIOS • AMBIENTE ISOLADO</span>
          <span className="rounded-full bg-[#F3C84E] px-3 py-1.5 text-[11px] font-bold">NUNCA USAR EM PRODUÇÃO</span>
        </div>

        <div className="mx-auto mt-5 max-w-2xl rounded-3xl border-2 bg-white p-3 shadow-sm" style={{borderColor: mode==="vulnerable" ? "#FECACA" : "#BBF7D0"}}>
          <div className="flex flex-col items-center gap-2 sm:flex-row sm:justify-between">
            <div className="text-left">
              <p className="text-[11px] font-bold tracking-widest text-[#7A5A68]">MODO ATIVO AGORA</p>
              <p className="font-display text-lg font-bold [overflow-wrap:anywhere]">{mode==="vulnerable" ? "🔴 MODO VULNERÁVEL — com falhas" : "🟢 MODO SEGURO — corrigido"}</p>
            </div>
            <div className="grid w-full grid-cols-2 gap-2 sm:w-[360px]">
              <button onClick={()=>switchMode("vulnerable")} className={`rounded-2xl px-3 py-3 text-left text-[13px] font-bold leading-tight ${mode==="vulnerable" ? "bg-red-600 text-white shadow" : "bg-[#FFF1F1] text-[#7A5A68]"}`}>MODO<br/>VULNERÁVEL<br/><span className="text-[11px] font-medium">com falhas</span></button>
              <button onClick={()=>switchMode("secure")} className={`rounded-2xl px-3 py-3 text-left text-[13px] font-bold leading-tight ${mode==="secure" ? "bg-emerald-600 text-white shadow" : "bg-[#FFF1F1] text-[#7A5A68]"}`}>MODO<br/>SEGURO<br/><span className="text-[11px] font-medium">corrigido</span></button>
            </div>
          </div>
          <p className="mt-2 text-left text-[12px] leading-relaxed text-[#7A5A68] [overflow-wrap:anywhere]">{mode==="vulnerable" ? "O interruptor muda TODO o comportamento: IDs sequenciais, sem dono, sem RBAC, sem log e sem expiração." : "O interruptor muda TODO o comportamento: UUID, verificação de dono, RBAC + 403, logs, MFA e timeout de 30 min."}</p>
        </div>
        <p className="mx-auto mt-3 max-w-2xl text-[12px] leading-relaxed text-[#7A5A68] [overflow-wrap:anywhere]">{apiNote}</p>
      </header>

      {/* Janela do navegador */}
      <main className="mx-auto mt-6 w-full max-w-6xl px-3 sm:px-5">
        <div className="overflow-hidden rounded-2xl border border-[#D8C7CE] bg-white shadow-[0_24px_60px_rgba(34,16,26,0.16)]">
          <div className="flex items-center gap-3 border-b border-[#E8DDE1] bg-[#F8F5F6] px-4 py-3">
            <div className="flex shrink-0 gap-1.5" aria-hidden="true">
              <span className="h-3 w-3 rounded-full bg-[#FF5F57]"/>
              <span className="h-3 w-3 rounded-full bg-[#FEBC2E]"/>
              <span className="h-3 w-3 rounded-full bg-[#28C840]"/>
            </div>
            <div className="mx-auto flex w-full max-w-2xl items-center gap-2 rounded-lg border border-[#E8DDE1] bg-white px-3 py-2 text-[12px] text-[#7A5A68]">
              <Lock size={13} className="shrink-0"/>
              <span className="truncate">https://portal-doacoes.local</span>
            </div>
            <span className="hidden shrink-0 text-[11px] font-medium text-[#7A5A68] sm:block">Navegador simulado</span>
          </div>
          <div>
            {/* Cabeçalho do portal */}
            <div className="shrink-0 bg-[#22101A] px-4 pb-3 pt-3 text-white">
              <div className="flex items-center justify-between gap-2">
                <div><p className="text-[10px] tracking-[0.18em] text-[#F3C84E]">PORTAL WEB • SIMULAÇÃO EDUCACIONAL</p><p className="font-display text-[15px] font-bold">Portal de Doações</p></div>
                <button onClick={()=>setShowCode(true)} className="flex items-center gap-1 rounded-full bg-white px-3 py-2 text-[12px] font-bold text-[#22101A]"><Code2 size={14}/> Ver código</button>
              </div>
              <div className={`mt-2 flex items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-bold ${mode==="vulnerable" ? "bg-red-600 text-white" : "bg-emerald-500 text-white"}`}>
                {mode==="vulnerable" ? <ShieldAlert size={14}/> : <ShieldCheck size={14}/>} {mode==="vulnerable" ? "MODO VULNERÁVEL — COM FALHAS" : "MODO SEGURO — CORRIGIDO"}
                {currentUser && <span className="ml-auto flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-white"/> {currentUser.name.split(" ")[0]}</span>}
              </div>
            </div>

            {/* Navegação do portal */}
            {currentUser && (
              <nav className="border-b border-[#F5D6E0] bg-white px-3 py-2 sm:px-5">
                <div className="mx-auto grid max-w-4xl grid-cols-4 gap-1">
                  {([{k:"home",label:"Início",Icon:HomeIcon},{k:"donations",label:"Doações",Icon:HeartHandshake},{k:"test",label:"Testar Falha",Icon:FlaskConical},{k:"logs",label:"Logs",Icon:ScrollText}] as const).map(({k,label,Icon})=>(
                    <button key={k} onClick={()=>{setTab(k); setSelectedKey(null);}} className={`flex items-center justify-center gap-2 rounded-xl px-2 py-2 text-center text-[12px] ${tab===k ? "bg-[#EE1B89] font-bold text-white" : "text-[#7A5A68] hover:bg-[#FFF1F1]"}`}><Icon size={16}/><span>{label}</span></button>
                  ))}
                </div>
              </nav>
            )}

            {/* Conteúdo do portal */}
            <div className="bg-[#FFF1F1] px-4 pb-6 pt-5 sm:px-6">
              <div className="mx-auto w-full max-w-4xl">
              {!currentUser ? (
                <div className="mx-auto max-w-2xl">
                  <div className="rounded-3xl bg-white p-4 shadow-sm">
                    <div className="flex items-center gap-2"><span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#EE1B89] text-white"><Lock size={18}/></span><div><h2 className="font-display text-xl font-bold">Entrar no protótipo</h2><p className="text-[12px] text-[#7A5A68]">Escolha um usuário fictício. Sem senha real.</p></div></div>
                    {sessionMsg && <div className="mt-3 rounded-2xl bg-amber-100 px-3 py-2 text-[12px] font-bold text-amber-900">⏰ {sessionMsg}</div>}
                    <div className="mt-4 space-y-2">
                      {USERS.map(u=>(
                        <button key={u.id} onClick={()=>{setSelectedUserId(u.id); setLoginError(""); setMfaStep(false);}} className={`w-full rounded-2xl border-2 p-3 text-left ${selectedUserId===u.id ? "border-[#EE1B89] bg-[#FFF1F1]" : "border-[#F5D6E0] bg-white"}`}>
                          <div className="flex items-center gap-3"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[13px] font-bold text-white" style={{background:u.color}}>{u.initials}</span><div className="min-w-0"><p className="font-bold [overflow-wrap:anywhere]">{u.name} <span className="ml-1 rounded-full bg-[#F3C84E] px-2 py-0.5 text-[10px]">ID {u.id}</span></p><p className="text-[11px] text-[#7A5A68] [overflow-wrap:anywhere]">{u.roleLabel} • {u.detail}</p></div>{selectedUserId===u.id && <CheckCircle2 className="ml-auto shrink-0 text-[#EE1B89]" size={20}/>}</div>
                        </button>
                      ))}
                    </div>
                    <label className="mt-4 block text-[12px] font-bold">Senha fictícia</label>
                    <input value={password} onChange={e=>setPassword(e.target.value)} type="password" className="mt-1 w-full rounded-xl border-2 border-[#F5D6E0] px-3 py-3 text-[14px]" placeholder="123456"/>
                    <p className="mt-1 text-[11px] text-[#7A5A68]">Para demonstrar: use <b>123456</b>. No modo seguro, admin exige MFA.</p>
                    {mfaStep && <div className="mt-3 rounded-2xl bg-emerald-50 p-3"><label className="flex items-center gap-1 text-[12px] font-bold text-emerald-800"><KeyRound size={14}/> Código MFA fictício</label><input value={mfaCode} onChange={e=>setMfaCode(e.target.value)} inputMode="numeric" className="mt-1 w-full rounded-xl border-2 border-emerald-200 px-3 py-3" placeholder="123456"/><p className="mt-1 text-[11px] text-emerald-700">No modo seguro, admin exige MFA. Use 123456.</p></div>}
                    {loginError && <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-[12px] font-bold text-red-700">{loginError}</p>}
                    <button onClick={doLogin} className="mt-4 w-full rounded-2xl bg-[#EE1B89] py-3.5 text-[15px] font-bold text-white shadow">Entrar como {selectedUser.name.split(" ")[0]} →</button>
                    <p className="mt-2 text-center text-[11px] text-[#7A5A68]">Dados 100% fictícios. Nenhum dado real é usado.</p>
                  </div>
                  <div className="mt-3 rounded-3xl bg-[#22101A] p-4 text-white"><p className="text-[11px] font-bold tracking-widest text-[#F3C84E]">PARA A BANCA</p><p className="mt-1 text-[13px] leading-relaxed">Entre como <b>Ana</b>, tente abrir a doação <b>#2 do Carlos</b> na aba <b>Testar Falha</b>. Depois mude para <b>Modo Seguro</b> e repita.</p></div>
                </div>
              ) : tab==="home" ? (
                <div>
                  <div className="rounded-3xl bg-[#EE1B89] p-4 text-white">
                    <p className="text-[12px] opacity-90">Olá, {currentUser.name.split(" ")[0]} 👋</p>
                    <h2 className="font-display text-[26px] font-bold leading-tight [overflow-wrap:anywhere]">Vamos doar hoje?</h2>
                    <p className="mt-1 text-[12px] opacity-90">{currentUser.roleLabel} • ID {currentUser.id} • CPF {mode==="secure" ? maskCpf(currentUser.cpf) : currentUser.cpf}</p>
                    <div className="mt-3 grid grid-cols-2 gap-2"><div className="rounded-2xl bg-white/15 p-3"><p className="text-[11px]">Minhas doações</p><p className="font-display text-xl font-bold">{myDonations.length}</p></div><div className="rounded-2xl bg-[#F3C84E] p-3 text-[#22101A]"><p className="text-[11px]">Total doado</p><p className="font-display text-xl font-bold">{fmt(myTotal)}</p></div></div>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    <button onClick={()=>{setShowCreate(true); setTab("donations");}} className="rounded-2xl bg-white p-3 text-center shadow-sm"><Plus className="mx-auto text-[#EE1B89]"/><span className="mt-1 block text-[11px] font-bold leading-tight">Nova Doação</span></button>
                    <button onClick={()=>setTab("donations")} className="rounded-2xl bg-white p-3 text-center shadow-sm"><HeartHandshake className="mx-auto text-[#EE1B89]"/><span className="mt-1 block text-[11px] font-bold leading-tight">Minhas doações</span></button>
                    <button onClick={()=>setTab("test")} className="rounded-2xl bg-white p-3 text-center shadow-sm"><FlaskConical className="mx-auto text-[#EE1B89]"/><span className="mt-1 block text-[11px] font-bold leading-tight">Testar IDOR</span></button>
                  </div>
                  <div className="mt-3 rounded-3xl bg-white p-4 shadow-sm">
                    <div className="flex items-center justify-between"><h3 className="font-bold">Minhas doações recentes</h3><button onClick={()=>setTab("donations")} className="flex items-center text-[12px] font-bold text-[#EE1B89]">Ver todas <ChevronRight size={14}/></button></div>
                    <div className="mt-2 space-y-2">{myDonations.slice(0,3).map(d=> (<button key={d.key} onClick={()=>{openDetail(d); setTab("donations");}} className="w-full rounded-2xl border border-[#F5D6E0] p-3 text-left"><div className="flex justify-between gap-2"><span className="font-bold [overflow-wrap:anywhere]">{d.tipo} • {d.destino}</span><span className="font-bold text-[#EE1B89]">{fmt(d.valor)}</span></div><p className="text-[11px] text-[#7A5A68]">ID {displayId(d)} • {d.ownerName}</p></button>))}{myDonations.length===0 && <p className="text-[12px] text-[#7A5A68]">Você ainda não tem doações neste modo de visualização. Crie a primeira.</p>}</div>
                  </div>
                  <button onClick={()=>doLogout()} className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-white py-3 text-[13px] font-bold"><LogOut size={15}/> Sair da conta fictícia</button>
                </div>
              ) : tab==="donations" ? (
                <div>
                  <div className="flex items-start justify-between gap-2"><div><h2 className="font-display text-xl font-bold">Doações</h2><p className="text-[12px] text-[#7A5A68] [overflow-wrap:anywhere]">{mode==="vulnerable" ? "Vulnerável: você vê TODAS as doações." : currentUser.role==="admin" ? "Seguro: admin vê todas com badge “com log”." : "Seguro: você vê SÓ as suas."}</p></div><button onClick={()=>{setShowCreate(!showCreate); setCreateMsg("");}} className="shrink-0 rounded-full bg-[#EE1B89] px-3 py-2 text-[12px] font-bold text-white">{showCreate ? "Fechar" : "+ Nova"}</button></div>

                  {showCreate && <div className="mt-3 rounded-3xl bg-white p-4 shadow-sm"><h3 className="font-bold">CREATE — Nova doação</h3><label className="mt-3 block text-[12px] font-bold">Valor (R$)</label><input value={createValor} onChange={e=>setCreateValor(e.target.value)} inputMode="decimal" className="mt-1 w-full rounded-xl border-2 border-[#F5D6E0] px-3 py-2.5"/><label className="mt-2 block text-[12px] font-bold">Tipo</label><select value={createTipo} onChange={e=>setCreateTipo(e.target.value)} className="mt-1 w-full rounded-xl border-2 border-[#F5D6E0] bg-white px-3 py-2.5"><option>Dinheiro</option><option>Alimentos</option><option>Roupas</option></select><label className="mt-2 block text-[12px] font-bold">Destino</label><select value={createDestino} onChange={e=>setCreateDestino(e.target.value)} className="mt-1 w-full rounded-xl border-2 border-[#F5D6E0] bg-white px-3 py-2.5"><option>Abrigo Esperança</option><option>Centro Comunitário</option><option>Casa Acolhida</option></select><p className="mt-2 text-[11px] text-[#7A5A68]">ID gerado: {mode==="vulnerable" ? "sequencial" : "UUID fictício"} • Dono: {currentUser.name}</p><button disabled={busy} onClick={handleCreate} className="mt-3 w-full rounded-2xl bg-[#EE1B89] py-3 font-bold text-white disabled:opacity-50">{busy ? "Salvando…" : "Salvar doação"}</button></div>}
                  {createMsg && <p className="mt-2 rounded-xl bg-emerald-50 px-3 py-2 text-[12px] font-bold text-emerald-800">{createMsg}</p>}

                  {selectedDonation ? (
                    <div className="mt-3 rounded-3xl bg-white p-4 shadow-sm">
                      <button onClick={()=>{setSelectedKey(null); setEditing(false);}} className="flex items-center gap-1 text-[12px] font-bold text-[#7A5A68]"><ArrowLeft size={14}/> Voltar para a lista</button>
                      <div className="mt-2 flex items-start justify-between gap-2"><h3 className="font-display text-lg font-bold [overflow-wrap:anywhere]">READ — Detalhe {displayId(selectedDonation)}</h3><span className="shrink-0 rounded-full bg-[#F3C84E] px-2 py-1 text-[10px] font-bold">Dono: {selectedDonation.ownerName.split(" ")[0]}</span></div>
                      {!editing ? <div className="mt-3 space-y-2 text-[14px]"><p><b>Valor:</b> {selectedDonation.isBenefit ? "— (solicitação)" : fmt(selectedDonation.valor)}</p><p><b>Tipo:</b> {selectedDonation.tipo}</p><p><b>Destino:</b> {selectedDonation.destino}</p><p><b>Dono:</b> {selectedDonation.ownerName} (ID {selectedDonation.ownerId})</p><p className="text-[11px] text-[#7A5A68]">ID exibido: {displayId(selectedDonation)} • UUID: {selectedDonation.uuid} • Nº: {selectedDonation.numericId}</p></div> : <div className="mt-3"><label className="block text-[12px] font-bold">Valor</label><input value={editValor} onChange={e=>setEditValor(e.target.value)} className="mt-1 w-full rounded-xl border-2 border-[#F5D6E0] px-3 py-2.5"/><label className="mt-2 block text-[12px] font-bold">Tipo</label><select value={editTipo} onChange={e=>setEditTipo(e.target.value)} className="mt-1 w-full rounded-xl border-2 bg-white px-3 py-2.5"><option>Dinheiro</option><option>Alimentos</option><option>Roupas</option><option>Benefício</option></select><label className="mt-2 block text-[12px] font-bold">Destino</label><input value={editDestino} onChange={e=>setEditDestino(e.target.value)} className="mt-1 w-full rounded-xl border-2 border-[#F5D6E0] px-3 py-2.5"/></div>}
                      {detailMsg && <p className={`mt-2 rounded-xl px-3 py-2 text-[12px] font-bold ${detailMsg.includes("403") ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-800"}`}>{detailMsg}</p>}
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        {!editing ? <button onClick={()=>setEditing(true)} className="flex items-center justify-center gap-1 rounded-2xl bg-[#F3C84E] py-3 text-[13px] font-bold"><Pencil size={14}/> Editar</button> : <button disabled={busy} onClick={handleUpdate} className="rounded-2xl bg-emerald-600 py-3 text-[13px] font-bold text-white disabled:opacity-50">Salvar edição</button>}
                        {!editing ? <button onClick={()=>setConfirmDelete(true)} className="flex items-center justify-center gap-1 rounded-2xl bg-red-100 py-3 text-[13px] font-bold text-red-700"><Trash2 size={14}/> Excluir</button> : <button onClick={()=>setEditing(false)} className="rounded-2xl bg-[#FFF1F1] py-3 text-[13px] font-bold">Cancelar</button>}
                      </div>
                      {confirmDelete && <div className="mt-3 rounded-2xl bg-red-50 p-3"><p className="text-[13px] font-bold text-red-800">Excluir {displayId(selectedDonation)} de {selectedDonation.ownerName}?</p><p className="mt-1 text-[11px] text-red-700">{mode==="vulnerable" ? "No modo vulnerável, qualquer usuário consegue excluir doação de outro." : "No modo seguro, excluir doação de outro retorna 403."}</p><div className="mt-2 grid grid-cols-2 gap-2"><button disabled={busy} onClick={handleDelete} className="rounded-xl bg-red-600 py-2.5 text-[13px] font-bold text-white">Sim, excluir</button><button onClick={()=>setConfirmDelete(false)} className="rounded-xl bg-white py-2.5 text-[13px] font-bold">Não, manter</button></div></div>}
                    </div>
                  ) : (
                    <div className="mt-3 space-y-2">{visibleDonations.map(d=> (<button key={d.key} onClick={()=>openDetail(d)} className="w-full rounded-3xl bg-white p-3 text-left shadow-sm"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="text-[11px] font-bold text-[#EE1B89]">ID {displayId(d)} {mode==="secure" && currentUser.role==="admin" && <span className="ml-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[9px] text-emerald-800">com log</span>}</p><p className="mt-0.5 font-bold [overflow-wrap:anywhere]">{d.isBenefit ? "Solicitação de benefício" : `${d.tipo} • ${fmt(d.valor)}`}</p><p className="text-[12px] text-[#7A5A68] [overflow-wrap:anywhere]">Destino: {d.destino}</p></div><Eye className="shrink-0 text-[#7A5A68]" size={18}/></div><p className="mt-2 border-t border-dashed border-[#F5D6E0] pt-2 text-[11px] text-[#7A5A68]">Dono: <b className="text-[#22101A]">{d.ownerName}</b> {d.ownerId===currentUser.id ? "• sua doação" : "• de outro usuário"}</p></button>))}{visibleDonations.length===0 && <p className="rounded-2xl bg-white p-4 text-[13px] text-[#7A5A68]">Nenhuma doação visível neste modo para este usuário.</p>}</div>
                  )}
                </div>
              ) : tab==="test" ? (
                <div>
                  <h2 className="font-display text-xl font-bold">Testar Falha</h2><p className="text-[12px] text-[#7A5A68]">A aba mais importante para a banca. Teste como <b>{currentUser.name}</b>.</p>

                  <section className="mt-3 rounded-3xl bg-white p-4 shadow-sm">
                    <p className="text-[11px] font-bold tracking-widest text-[#EE1B89]">SEÇÃO A • IDOR / BOLA</p><h3 className="mt-1 font-bold">Teste IDOR — Trocar ID na URL</h3><p className="mt-1 text-[12px] text-[#7A5A68]">Digite um ID de 1 a 6. Tente a doação de outro usuário.</p>
                    <div className="mt-3 flex gap-2"><input value={idorInput} onChange={e=>setIdorInput(e.target.value)} inputMode="numeric" className="min-w-0 flex-1 rounded-xl border-2 border-[#F5D6E0] px-3 py-3 text-center font-bold" placeholder="Ex.: 2"/><button onClick={testIdor} className="shrink-0 rounded-xl bg-[#22101A] px-4 py-3 text-[13px] font-bold text-white">Acessar /doacao/{idorInput || "id"}</button></div>
                    {idorResult && <div className={`mt-3 rounded-2xl p-3 ${idorResult.status===200 ? (idorResult.msg.includes("FALHA") ? "bg-red-50" : "bg-emerald-50") : "bg-red-50"}`}><p className={`font-display text-2xl font-bold ${idorResult.status===200 && !idorResult.msg.includes("FALHA") ? "text-emerald-700" : "text-red-600"}`}>{idorResult.status} {idorResult.status===200 ? "OK" : idorResult.status===403 ? "Forbidden" : "Not Found"}</p><p className="mt-1 text-[12px] font-bold leading-relaxed [overflow-wrap:anywhere]">{idorResult.msg}</p>{idorResult.donation && <div className="mt-2 rounded-xl bg-white p-3 text-[12px]"><p><b>Doação {displayId(idorResult.donation)}:</b> {idorResult.donation.isBenefit ? "Solicitação de benefício" : `${fmt(idorResult.donation.valor)} • ${idorResult.donation.tipo}`}</p><p><b>Dono:</b> {idorResult.donation.ownerName} • <b>Destino:</b> {idorResult.donation.destino}</p></div>}</div>}
                    <p className="mt-2 text-[11px] text-[#7A5A68]">Dica: logado como Ana (ID 1), tente <b>2</b> (do Carlos). No vulnerável aparece tudo. No seguro, 403.</p>
                  </section>

                  <section className="mt-3 rounded-3xl bg-white p-4 shadow-sm">
                    <p className="text-[11px] font-bold tracking-widest text-[#EE1B89]">SEÇÃO B • ESCALAÇÃO DE PRIVILÉGIO</p><h3 className="mt-1 font-bold">Tentar ação de Admin</h3>
                    <button onClick={testEscalation} className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#F3C84E] py-3 text-[13px] font-bold"><Users size={16}/> Acessar /admin/usuarios</button>
                    {escalationResult && <div className={`mt-3 rounded-2xl p-3 ${escalationResult.status===200 ? "bg-red-50" : "bg-red-50"}`}><p className="font-display text-2xl font-bold text-red-600">{escalationResult.status} {escalationResult.status===200 ? "OK" : "Forbidden"}</p><p className="mt-1 text-[12px] font-bold leading-relaxed">{escalationResult.msg}</p>{mode==="vulnerable" && escalationResult.status===200 && <div className="mt-2 space-y-2">{USERS.map(u=> (<div key={u.id} className="rounded-xl bg-white p-3 text-[12px]"><p className="font-bold [overflow-wrap:anywhere]">{u.name} • {u.roleLabel}</p><p>CPF fictício: <b>{u.cpf}</b> <span className="text-red-600">(não mascarado — falha)</span></p></div>))}<button onClick={()=>setApproveMsg("Benefício aprovado (simulado no modo vulnerável) — Beatriz teria o benefício liberado sem verificação de admin.")} className="w-full rounded-xl bg-emerald-600 py-2.5 text-[12px] font-bold text-white">Aprovar benefício de Beatriz</button>{approveMsg && <p className="rounded-xl bg-emerald-50 px-2 py-2 text-[12px] font-bold text-emerald-800">{approveMsg}</p>}</div>}{mode==="secure" && escalationResult.status===403 && <p className="mt-2 rounded-xl bg-white px-3 py-2 text-[12px]">Explicação: <b>RBAC bloqueou</b>. O servidor verifica o perfil antes de devolver a lista. Tentativa registrada em Logs.</p>}</div>}
                  </section>

                  <section className="mt-3 rounded-3xl bg-white p-4 shadow-sm">
                    <p className="text-[11px] font-bold tracking-widest text-[#EE1B89]">SEÇÃO C • SESSÃO</p><h3 className="mt-1 font-bold">Teste Sessão Expirada</h3><p className="mt-1 text-[12px] text-[#7A5A68]">Simule 31 minutos sem atividade.</p>
                    <button onClick={testSession} className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#22101A] py-3 text-[13px] font-bold text-white"><Timer size={16}/> Simular sessão de 31 minutos</button>
                    {sessionResult && <div className={`mt-3 rounded-2xl p-3 ${sessionResult.status===200 ? "bg-red-50" : "bg-amber-50"}`}><p className={`font-display text-2xl font-bold ${sessionResult.status===200 ? "text-red-600" : "text-amber-700"}`}>{sessionResult.status} {sessionResult.status===200 ? "OK" : "Unauthorized"}</p><p className="mt-1 text-[12px] font-bold">{sessionResult.msg}</p></div>}
                  </section>
                </div>
              ) : (
                <div>
                  <div className="flex items-start justify-between gap-2"><div><h2 className="font-display text-xl font-bold">Logs</h2><p className="text-[12px] text-[#7A5A68]">Tentativas registradas no ambiente.</p></div><button disabled={busy || logs.length===0} onClick={clearLogs} className="shrink-0 rounded-full bg-white px-3 py-2 text-[12px] font-bold shadow-sm disabled:opacity-50">Limpar logs</button></div>
                  {clearMsg && <p className="mt-2 rounded-xl bg-emerald-50 px-3 py-2 text-[12px] font-bold text-emerald-800">{clearMsg}</p>}
                  {mode==="vulnerable" ? (
                    <div className="mt-3 rounded-3xl bg-white p-4 text-center shadow-sm"><AlertTriangle className="mx-auto text-amber-500" size={28}/><p className="mt-2 font-bold">Nenhum log de negação</p><p className="mt-1 text-[12px] leading-relaxed text-[#7A5A68]">No modo vulnerável, falhas não foram registradas. Não há trilha de auditoria para investigar tentativas de acesso indevido.</p><p className="mt-2 text-[11px] text-[#7A5A68]">Mude para o Modo Seguro e repita um teste negado para gerar log.</p></div>
                  ) : logs.length===0 ? (
                    <div className="mt-3 rounded-3xl bg-white p-4 text-center shadow-sm"><ScrollText className="mx-auto text-[#7A5A68]" size={28}/><p className="mt-2 font-bold">Nenhuma tentativa negada ainda</p><p className="mt-1 text-[12px] text-[#7A5A68]">No modo seguro, cada 403 aparece aqui com hora, usuário, ação e motivo.</p><button onClick={()=>setTab("test")} className="mt-3 rounded-full bg-[#EE1B89] px-4 py-2 text-[12px] font-bold text-white">Ir para Testar Falha</button></div>
                  ) : (
                    <div className="mt-3 space-y-2">{logs.map(l=> (<div key={l.key} className="rounded-2xl bg-white p-3 shadow-sm"><div className="flex items-center gap-2 text-[11px] font-bold"><span className="rounded-full bg-red-100 px-2 py-0.5 text-red-700">403 • NEGADO</span><span className="flex items-center gap-1 text-[#7A5A68]"><Clock size={12}/> {l.time}</span></div><p className="mt-2 text-[13px] font-bold [overflow-wrap:anywhere]">{l.action}</p><p className="text-[12px] text-[#7A5A68] [overflow-wrap:anywhere]">Usuário: {l.user}</p><p className="text-[12px] [overflow-wrap:anywhere]">Motivo: {l.reason}</p></div>))}</div>
                  )}
                </div>
              )}

              {/* RODAPÉ EDUCACIONAL */}
              {currentUser && (
                <div className={`mt-4 rounded-3xl p-4 ${mode==="vulnerable" ? "bg-red-50" : "bg-emerald-50"}`}>
                  <p className={`flex items-center gap-1 text-[11px] font-bold tracking-widest ${mode==="vulnerable" ? "text-red-700" : "text-emerald-800"}`}>{mode==="vulnerable" ? <ShieldAlert size={14}/> : <ShieldCheck size={14}/>} {mode==="vulnerable" ? "4 FALHAS PRESENTES" : "4 CORREÇÕES APLICADAS"}</p>
                  {mode==="vulnerable" ? <ol className="mt-2 space-y-1 text-[12px] leading-relaxed"><li><b>1)</b> IDOR/BOLA sem verificação de dono</li><li><b>2)</b> IDs sequenciais previsíveis</li><li><b>3)</b> Sem RBAC no servidor</li><li><b>4)</b> Sem log e sem expiração de sessão</li></ol> : <ol className="mt-2 space-y-1 text-[12px] leading-relaxed"><li><b>1)</b> Verificação de dono em toda leitura/edição</li><li><b>2)</b> UUID não previsível</li><li><b>3)</b> RBAC + 403 no servidor</li><li><b>4)</b> Logs + MFA + timeout de 30 min</li></ol>}
                  <p className="mt-2 text-[10px] text-[#7A5A68]">Protótipo educacional • Dados fictícios • Ambiente isolado • Nunca usar em produção.</p>
                </div>
              )}
              </div>
            </div>
          </div>
        </div>
      </main>

      <p className="mx-auto mt-4 max-w-2xl px-4 text-center text-[12px] leading-relaxed text-[#7A5A68]">Como demonstrar: <b>1.</b> Entre como Ana → <b>2.</b> Na aba Testar Falha, acesse /doacao/2 → <b>3.</b> Troque para Modo Seguro e repita → <b>4.</b> Veja o 403 em Logs.</p>

      {/* MODAL VER CÓDIGO */}
      {showCode && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 pt-[max(1rem,var(--safe-area-inset-top))] pb-6" role="dialog" aria-modal="true">
          <div className="min-h-full flex items-center justify-center px-3">
            <div className="w-full max-w-lg rounded-3xl bg-white p-5 shadow-2xl">
              <div className="flex items-start justify-between gap-2"><div><h2 className="font-display text-xl font-bold">Onde está a falha no código?</h2><p className="text-[12px] text-[#7A5A68]">Compare o trecho vulnerável com o corrigido.</p></div><button onClick={()=>setShowCode(false)} className="rounded-full bg-[#FFF1F1] p-2"><X size={16}/></button></div>
              <div className="mt-4 rounded-2xl bg-red-50 p-3"><p className="text-[11px] font-bold tracking-widest text-red-700">❌ VULNERÁVEL — SÓ CHECA LOGIN</p><pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-words rounded-xl bg-[#22101A] p-3 font-mono text-[12px] leading-relaxed text-red-200">{`// GET /doacao/:id
if (isLoggedIn) return doacao`}</pre><p className="mt-2 text-[12px] text-red-800">Qualquer usuário logado lê qualquer doação. Sem checar dono, sem RBAC.</p></div>
              <div className="mt-3 rounded-2xl bg-emerald-50 p-3"><p className="text-[11px] font-bold tracking-widest text-emerald-800">✅ CORRIGIDO — CHECA DONO + PERFIL</p><pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-words rounded-xl bg-[#22101A] p-3 font-mono text-[12px] leading-relaxed text-emerald-200">{`// GET /doacao/:id
if (doacao.donoId !== usuario.id
  && perfil !== ADMIN) return 403`}</pre><p className="mt-2 text-[12px] text-emerald-900">Só o dono ou admin passa. O resto recebe 403 e gera log de auditoria.</p></div>
              <div className="mt-3 rounded-2xl bg-[#FFF1F1] p-3 text-[12px] leading-relaxed"><b>Outras correções no Modo Seguro:</b> IDs viram UUID, rotas de admin exigem RBAC, admin exige MFA 123456, sessão expira em 30 minutos e toda negação vira log.</div>
              <button onClick={()=>setShowCode(false)} className="mt-4 w-full rounded-2xl bg-[#EE1B89] py-3 font-bold text-white">Entendi — voltar ao protótipo</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
