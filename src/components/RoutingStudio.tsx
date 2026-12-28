import { useMemo, useState, type CSSProperties } from "react";
import { RouteDiagnostics } from "@/components/RouteDiagnostics";
import { ArrowRight, AudioLines, CircleAlert, GitBranch, ListFilter, Route, Search, ShieldCheck, SlidersHorizontal } from "lucide-react";
import type { RoutePrintFocus } from "@/lib/printOptions";
import type { MixerScene } from "@/types/routing";
import { buildRouteModel, formatStage, sceneLineEvidence, traceRoutes, type RouteModel, type RouteNode, type RoutePath } from "@/lib/routingStudio";

function Status({ state }: { state: RouteNode["state"] }) {
  return <span className={"rv-status rv-status-"+state}>{state==="configured"?"Configured":state==="off"?"Off":"Review"}</span>;
}
function PathDiagram({ path, compact=false }: { path: RoutePath; compact?: boolean }) {
  return <div className={"rv-flow "+(compact?"rv-flow-compact":"")} aria-label={path.nodes.map(n=>n.title).join(" to ")} style={{"--rv-steps":path.nodes.length} as CSSProperties}>
    {path.nodes.map((n,i)=><div className="rv-flow-cell" key={n.id+"-"+i}>
      {i>0?<div className="rv-flow-connector"><ArrowRight size={15} aria-hidden="true"/>{!compact?<span>{path.edges[i-1]?.description}</span>:null}</div>:null}
      <div className={"rv-node rv-node-"+n.stage+(n.state!=="configured"?" rv-node-review":"")}>
        <span>{formatStage(n.stage)}</span><strong>{n.title}</strong>
        {!compact && n.detail?<small>{n.detail}</small>:null}
      </div>
    </div>)}
  </div>;
}
function pathEvidence(scene:MixerScene,path:RoutePath) {
  const lines = [...new Set([...path.nodes.map(n=>n.line),...path.edges.map(e=>e.line)].filter((v):v is number=>typeof v==="number"))].sort((a,b)=>a-b);
  return lines.map(line=>({line,command:sceneLineEvidence(scene,line)})).filter(x=>x.command);
}
function initialDestination(m:RouteModel) {
  return m.destinations.find(n=>n.id==="port:OUT:5" && n.state==="configured")?.id ?? m.destinations.find(n=>n.stage==="port" && n.state==="configured")?.id ?? m.destinations[0]?.id ?? m.origins[0]?.id ?? "";
}
export function RoutingStudio({scene,onAddToReport}:{scene:MixerScene;onAddToReport?:(focus:RoutePrintFocus)=>void}) {
  const model=useMemo(()=>buildRouteModel(scene),[scene]);
  const [mode,setMode]=useState<"trace"|"patch"|"matrix"|"diagnostics">("trace");
  const [direction,setDirection]=useState<"to"|"from">("to");
  const [selected,setSelected]=useState(()=>initialDestination(model));
  const [query,setQuery]=useState("");
  const [status,setStatus]=useState<"all"|"configured"|"unresolved"|"off">("all");
  const [pathIndex,setPathIndex]=useState(0);
  const choices=direction==="to"?[...model.destinations,...model.origins.filter(n=>n.stage==="mix"||n.stage==="matrix")].sort((a,b)=>Number(!a.id.startsWith("port:OUT:"))-Number(!b.id.startsWith("port:OUT:")) || Number(a.stage!=="port")-Number(b.stage!=="port")):model.origins;
  const filtered=choices.filter(n=>(status==="all"||n.state===status)&&[n.title,n.detail,n.id].join(" ").toLowerCase().includes(query.toLowerCase().trim()));
  const effective=model.nodes.has(selected)?selected:choices[0]?.id??"";
  const target=model.nodes.get(effective);
  const trace=useMemo(()=>traceRoutes(model,effective,direction==="to"),[model,effective,direction]);
  const path=trace.paths[Math.min(pathIndex,Math.max(0,trace.paths.length-1))];
  const select=(id:string,dir:"to"|"from"=direction)=>{setSelected(id);setDirection(dir);setPathIndex(0);setMode("trace");setQuery("");setStatus("all");};
  const ports=model.destinations.filter(n=>n.stage==="port");
  const configuredPorts=ports.filter(n=>n.state==="configured");
  const stats=[{label:"Channels",value:[...model.nodes.values()].filter(n=>n.id.startsWith("ch:")).length},{label:"Saved connections",value:model.edges.filter(e=>e.enabled).length},{label:"Output assignments",value:configuredPorts.length},{label:"Needs review",value:model.unresolved.length}];
  return <section className="rv-studio no-print" aria-labelledby="rv-studio-title" id="routing-studio">
    <div className="rv-head">
      <div><div className="rv-eyebrow"><AudioLines size={17} aria-hidden="true"/> ROUTEVIEW <span> / SIGNAL STUDIO</span></div><h2 id="rv-studio-title">Follow the signal.</h2><p>From source through the console to the output bank. Inspect saved routing, identify missing links, and prepare a handoff.</p></div>
      <span className="rv-private"><ShieldCheck size={16} aria-hidden="true"/> Local scene analysis · read-only</span>
    </div>
    <div className="rv-stats">{stats.map(s=><div key={s.label}><span>{s.label}</span><strong>{s.value}</strong></div>)}</div>
    <div className="rv-mode" aria-label="Routing workspace views">
      {([{id:"trace",label:"Trace explorer",icon:Route},{id:"patch",label:"I/O patch",icon:GitBranch},{id:"matrix",label:"Send matrix",icon:SlidersHorizontal},{id:"diagnostics",label:"Troubleshoot",icon:CircleAlert}] as const).map(t=><button key={t.id} type="button" aria-pressed={mode===t.id} onClick={()=>setMode(t.id)}><t.icon size={16} aria-hidden="true"/>{t.label}</button>)}
    </div>
    {mode==="trace"?<div className="rv-workspace">
      <aside className="rv-browser">
        <div className="rv-sidehead"><h3>Trace selector</h3><ListFilter size={16} aria-hidden="true"/></div>
        <div className="rv-segment" aria-label="Trace direction"><button type="button" aria-pressed={direction==="to"} onClick={()=>{setDirection("to");setSelected(initialDestination(model));setQuery("");setStatus("all");setPathIndex(0);}}>To output</button><button type="button" aria-pressed={direction==="from"} onClick={()=>{setDirection("from");setSelected(model.origins[0]?.id??"");setQuery("");setStatus("all");setPathIndex(0);}}>From channel / mix</button></div>
        <label className="rv-search"><Search size={15} aria-hidden="true"/><input aria-label="Search routes" placeholder="Find channel, bus, output…" value={query} onChange={e=>setQuery(e.target.value)}/></label>
        <label className="rv-filter">Status <select aria-label="Filter route status" value={status} onChange={e=>setStatus(e.target.value as typeof status)}><option value="all">All assignments</option><option value="configured">Configured</option><option value="unresolved">Needs review</option><option value="off">Off</option></select></label>
        <div className="rv-list" role="group" aria-label="Available route targets">{filtered.map(n=><button key={n.id} type="button" className={"rv-list-item "+(effective===n.id?"is-selected":"")} aria-pressed={effective===n.id} onClick={()=>{setSelected(n.id);setPathIndex(0);}}><div><strong>{n.title}</strong><small>{n.detail||formatStage(n.stage)}</small></div><Status state={n.state}/></button>)}{!filtered.length?<p className="rv-empty">No matching routes.</p>:null}</div>
      </aside>
      <div className="rv-canvas">
        <div className="rv-canvasbar"><div><p className="rv-label">{direction==="to"?"Destination":"Origin"}</p><h3>{target?.title??"No route selected"}</h3><p>{target?.detail}</p></div>{target?<Status state={target.state}/>:null}</div>
        <div className="rv-trace-summary"><span><strong>{trace.paths.filter(p=>!p.partial).length}</strong> traced paths</span><span><strong>{trace.paths.filter(p=>p.partial).length}</strong> partial paths</span>{trace.truncated?<span>Limited trace · narrow selection</span>:null}</div>
        {path?<><div className="rv-diagram"><div className="rv-diagram-heading"><span>SELECTED SIGNAL PATH</span><span>{path.partial?"PARTIAL · CHECK":"CONFIGURED · SAVED SCENE"}</span></div><PathDiagram path={path}/>{path.partial?<p className="rv-alert"><CircleAlert size={15} aria-hidden="true"/>{path.reason}</p>:null}</div>
        <div className="rv-path-list"><h4>Available paths</h4><div className="rv-path-scroll">{trace.paths.map((p,i)=><button type="button" key={i} aria-pressed={pathIndex===i} onClick={()=>setPathIndex(i)}><span className="rv-path-index">{String(i+1).padStart(2,"0")}</span><span><strong>{p.nodes[0].title}</strong><small>{p.nodes.slice(1).map(n=>n.title).join(" → ")||p.reason}</small></span><span className={p.partial?"rv-mark-review":"rv-mark-ok"}>{p.partial?"Review":"Route"}</span></button>)}</div></div></>:<p className="rv-empty">Upload a scene with routing entries or open the demo.</p>}
      </div>
      <aside className="rv-inspector"><h3>Scene evidence</h3><p>Only saved connections are shown. A configured path is not proof of live signal, correct gain, cabling or speaker assignment.</p>
        {path?<><div className="rv-evidence-info"><strong>{path.nodes.length} stages · {path.edges.length} connections</strong><span>{path.partial?"Incomplete trace":"Trace follows explicit saved assignments"}</span></div>
        <div className="rv-evidence">{pathEvidence(scene,path).map(e=><div key={e.line}><span>LINE {e.line}</span><code>{e.command}</code></div>)}{!pathEvidence(scene,path).length?<p>Raw command evidence unavailable for this demonstration or legacy model.</p>:null}</div></>:null}
        {path && onAddToReport && <button className="rv-report-add" type="button" onClick={()=>onAddToReport({id:effective,direction,pathIndex,caption:target?.title??"Selected trace"})}>Add selected path to PDF <ArrowRight size={14} aria-hidden="true"/></button>}
        <div className="rv-warning-note"><CircleAlert size={16} aria-hidden="true"/><p>Physical equipment at the far end of AES50, Card, and XLR bank assignments requires on-site verification.</p></div>
      </aside>
    </div>:mode==="patch"?<div className="rv-panel"><div className="rv-panel-title"><h3>Output patch inventory</h3><p>Internal Out slots are separate from connector or bank destinations. Select any assignment to trace upstream.</p></div><div className="rv-tablewrap"><table className="rv-table"><thead><tr><th>Output / slot</th><th>Configured source or slot</th><th>State</th><th>Trace</th></tr></thead><tbody>{model.destinations.map(n=><tr key={n.id}><th scope="row">{n.title}<small>{formatStage(n.stage)}</small></th><td>{n.detail??"Not resolved"}</td><td><Status state={n.state}/></td><td><button type="button" className="rv-link" onClick={()=>select(n.id,"to")} aria-label={"Trace "+n.title}>Trace <ArrowRight size={14} aria-hidden="true"/></button></td></tr>)}</tbody></table></div></div>:mode==="matrix"?<SendMatrix model={model} onTrace={(id)=>select(id,"from")}/>:<RouteDiagnostics scene={scene} model={model} onTrace={id=>select(id,"to")}/>}
    <p className="rv-foot">Scene format {scene.routing?.format??"not identified"} · Active bank {scene.routing?.mode??"not explicit"} · {model.disabled} saved disabled or −∞ connections excluded from traces. No automatic inference of audio flow through undocumented commands.</p>
  </section>;
}
function SendMatrix({model,onTrace}:{model:RouteModel;onTrace:(id:string)=>void}) {
  const ins=[...model.nodes.values()].filter(n=>n.id.startsWith("ch:"));
  const buses=[...model.nodes.values()].filter(n=>n.id.startsWith("bus:")).sort((a,b)=>Number(a.id.split(":")[1])-Number(b.id.split(":")[1]));
  const links=new Map(model.edges.map(e=>[e.from+"|"+e.to,e]));
  return <div className="rv-panel"><div className="rv-panel-title"><h3>Channel-to-bus send matrix</h3><p>Enabled, disabled and unreported sends stay distinct. A dash means no explicit saved send was parsed, not necessarily off.</p></div><div className="rv-tablewrap"><table className="rv-matrix"><thead><tr><th>Input</th>{buses.map(b=><th key={b.id}><button type="button" title={b.title} onClick={()=>onTrace(b.id)}>{b.title.split(" · ")[0]}</button><small>{b.title.split(" · ")[1]}</small></th>)}</tr></thead><tbody>{ins.map(c=><tr key={c.id}><th scope="row"><button type="button" onClick={()=>onTrace(c.id)}>{c.title}</button></th>{buses.map(b=>{const e=links.get(c.id+"|"+b.id);return <td key={b.id} className={e?.enabled?"rv-send-on":e?"rv-send-off":"rv-send-missing"}><span>{e?e.enabled?e.description.split(" · ")[0]:"OFF / −∞":"—"}</span>{e?.enabled?<small>{e.description.split(" · ")[1]}</small>:null}</td>})}</tr>)}</tbody></table>{!ins.length||!buses.length?<p>No explicit channel/bus entries parsed.</p>:null}</div></div>;
}
export function RoutingPrintReport({scene,technical=false,focus}:{scene:MixerScene;technical?:boolean;focus?:RoutePrintFocus}) {
  const model=useMemo(()=>buildRouteModel(scene),[scene]);
  const configured=model.destinations.filter(n=>n.state==="configured");
  const endpoints=[...configured].sort((a,b)=>Number(!a.id.startsWith("port:OUT:"))-Number(!b.id.startsWith("port:OUT:")) || Number(a.stage!=="port")-Number(b.stage!=="port"));
  const examplePaths:RoutePath[]=[];
  const focused=focus?traceRoutes(model,focus.id,focus.direction==="to"):undefined;
  const selected=focused?.paths[Math.min(focus?.pathIndex??0,Math.max(0,focused.paths.length-1))];
  const candidates=endpoints.map(e=>{const t=traceRoutes(model,e.id,true,32);return t.paths.find(x=>!x.partial)??t.paths[0];}).filter((p):p is RoutePath=>!!p && p.nodes.length>=2);
  const categories = [(p:RoutePath)=>p.nodes.some(n=>n.id==="lr"),(p:RoutePath)=>p.nodes.some(n=>n.stage==="mix" && n.id!=="lr")&&!p.nodes.some(n=>n.stage==="matrix"),(p:RoutePath)=>p.nodes.some(n=>n.stage==="matrix"),(p:RoutePath)=>p.nodes.length<=3];
  for(const f of categories){const candidate=candidates.find(p=>f(p)&&!examplePaths.includes(p));if(candidate)examplePaths.push(candidate);}
  if(technical) for(const candidate of candidates){if(examplePaths.length>=6)break;if(!examplePaths.includes(candidate)&&!examplePaths.some(p=>p.nodes.slice(0,-1).map(n=>n.id).join("|")===candidate.nodes.slice(0,-1).map(n=>n.id).join("|")))examplePaths.push(candidate);}
  const groups = new Map<string,RouteNode[]>();
  for(const n of model.destinations){
    const bank=n.id.split(":")[1];
    const key=n.id.startsWith("port:")?({OUT:"XLR bank",AES50A:"AES50-A bank",AES50B:"AES50-B bank",CARD:"Card bank"}[bank]??bank):bank==="Out"?"Internal Out slots":bank+" assignments";
    (groups.get(key) ?? (groups.set(key,[]),groups.get(key)!)).push(n);
  }
  const banks=[...groups].flatMap(([key,rows])=>Array.from({length:Math.ceil(rows.length/8)},(_,i)=>({key:key+(rows.length>8?" · group "+(i+1):""),rows:rows.slice(i*8,(i+1)*8)})));
  return <section className="rv-print-report" aria-label="Routing evidence report">
    <div className="rv-report-header"><div><p>ROUTEVIEW / SIGNAL HANDOFF</p><h2>Routing at a glance</h2></div><span>{scene.routing?.format?"Scene format "+scene.routing.format:"Format not declared"}</span></div>
    <div className="rv-report-metrics"><div><b>{model.edges.filter(e=>e.enabled).length}</b><span>Saved connections</span></div><div><b>{configured.filter(n=>n.stage==="port").length}</b><span>Output assignments</span></div><div><b>{model.unresolved.length}</b><span>Needs review</span></div></div>
    <p className="rv-report-note">Configuration evidence only, not live audio. Missing routes or patch definitions are shown as review items; verify cabling, tap, levels, mutes and destination equipment on the console.</p>
    {selected?<><h3>Selected trace · {focus?.caption}</h3><div className="rv-report-path"><div className="rv-report-path-head"><b>SELECTED / {selected.nodes[selected.nodes.length-1].title}</b><span>{selected.partial?"Review required":"Saved route"}</span></div><PathDiagram path={selected} compact/>{selected.partial?<p>{selected.reason}</p>:null}<small>{selected.edges.map(e=>e.description).join(" → ")} · Scene lines {selected.edges.map(e=>e.line??"?").join(", ")}</small></div></>:null}
    <h3>Signal path examples</h3>
    {examplePaths.length?examplePaths.map((path,i)=><div className="rv-report-path" key={i}><div className="rv-report-path-head"><b>{String(i+1).padStart(2,"0")} / {path.nodes[path.nodes.length-1].title}</b><span>{path.partial?"Review required":"Saved route"}</span></div><PathDiagram path={path} compact/>{path.partial?<p>{path.reason}</p>:null}<small>{path.edges.map(e=>e.description).join(" → ")}{technical?" · Scene lines "+path.edges.map(e=>e.line??"?").join(", "):""}</small></div>):<p>No full path examples were recognized. Inspect source and output routing in the original scene.</p>}
    {technical?<><h3 className="rv-bank-heading">Output patch inventory</h3><p className="rv-report-inventory-note">Every parsed output and internal slot is represented. Review means the patch could not be fully established.</p><div className="rv-print-banks">{banks.map(bank=><section key={bank.key} className="rv-print-bank"><h4>{bank.key}</h4><table><thead><tr><th>Port / slot</th><th>Assigned source</th><th>State / line</th></tr></thead><tbody>{bank.rows.map(n=><tr key={n.id}><th scope="row">{n.title}</th><td>{n.detail??"Not resolved"}</td><td>{n.state==="unresolved"?"Review":n.state}<br/><small>{n.line?"L"+n.line:"—"}</small></td></tr>)}</tbody></table></section>)}</div></>:null}
  </section>;
}
