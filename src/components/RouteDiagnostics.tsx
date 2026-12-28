import { useMemo, useState } from "react";
import { ArrowRight, Download, CircleAlert, CheckCircle2, ClipboardCheck } from "lucide-react";
import { diagnoseRoute, diagnosticReport } from "@/lib/routeDiagnostics";
import { formatStage, sceneLineEvidence, type RouteModel, type RouteNode } from "@/lib/routingStudio";
import type { MixerScene } from "@/types/routing";

export function RouteDiagnostics({ scene, model, onTrace }: { scene: MixerScene; model: RouteModel; onTrace: (id: string) => void }) {
  const origins = model.origins;
  const destinations = [...model.destinations, ...model.origins.filter(n => n.stage === "mix" || n.stage === "matrix")];
  const [source, setSource] = useState(origins.find(n => n.id === "ch:17")?.id ?? origins[0]?.id ?? "");
  const [destination, setDestination] = useState(destinations.find(n => n.id === "port:OUT:5")?.id ?? destinations.find(n => n.stage === "port")?.id ?? destinations[0]?.id ?? "");
  const [done, setDone] = useState<number[]>([]);
  const result = useMemo(() => diagnoseRoute(model, source, destination), [model, source, destination]);
  const from = model.nodes.get(source), to = model.nodes.get(destination);
  const choose = (value: string, setter: (value: string) => void) => { setter(value); setDone([]); };
  const label = (node: RouteNode) => node.title + (node.state === "configured" ? "" : " [" + node.state + "]");
  const report = from && to ? diagnosticReport(from, to, result, done) : "";
  const save = () => {
    if (!from || !to) return;
    const blob = new Blob([report], { type: "text/markdown;charset=utf-8" });
    const href = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = href; link.download = "routeview-troubleshooting-handoff.md"; link.click();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  };
  return <div className="rv-panel rv-diagnostics" aria-labelledby="rv-diagnostic-title">
    <div className="rv-panel-title"><h3 id="rv-diagnostic-title">Troubleshoot a signal</h3><p>Choose the channel or mix you expect to hear and its destination. RouteView checks the saved configuration, then guides your on-site verification.</p></div>
    <div className="rv-diagnostic-select">
      <label>Expected source<select aria-label="Expected source" value={source} onChange={e => choose(e.target.value, setSource)}>{origins.map(n => <option key={n.id} value={n.id}>{label(n)}</option>)}</select></label>
      <ArrowRight aria-hidden="true" size={20}/>
      <label>Expected destination<select aria-label="Expected destination" value={destination} onChange={e => choose(e.target.value, setDestination)}>{destinations.map(n => <option key={n.id} value={n.id}>{label(n)}</option>)}</select></label>
    </div>
    <div className={"rv-diagnostic-result rv-diagnostic-"+result.state} role="status">
      {result.state==="connected"?<CheckCircle2 aria-hidden="true" size={24}/>:<CircleAlert aria-hidden="true" size={24}/>}
      <div><strong>{result.title}</strong><p>{result.explanation}</p></div>
    </div>
    <div className="rv-diagnostic-grid">
      <div className="rv-diagnostic-card">
        <h4>Saved route evidence</h4>
        {result.edges.length ? <ol className="rv-diagnostic-chain">{result.nodes.map((node,i) => {
          const edge=result.edges[i-1], evidence=sceneLineEvidence(scene,edge?.line);
          return <li key={node.id}>
            {edge?<div className={"rv-diagnostic-edge "+(!edge.enabled?"is-disabled":"")}><span>{edge.enabled?edge.description:"Disabled: "+edge.description}</span>{edge.line?<small>Line {edge.line}</small>:null}{evidence?<code>{evidence}</code>:null}</div>:null}
            <div className="rv-diagnostic-node"><small>{formatStage(node.stage)} · {node.state}</small><strong>{node.title}</strong></div>
          </li>;
        })}</ol>:<p className="rv-empty">No chain can be displayed from the supported saved commands.</p>}
        {to?<button type="button" className="rv-link" onClick={()=>onTrace(to.id)}>Explore all routes to this destination <ArrowRight size={15} aria-hidden="true"/></button>:null}
      </div>
      <div className="rv-diagnostic-card">
        <div className="rv-diagnostic-checkhead"><ClipboardCheck aria-hidden="true" size={20}/><h4>On-site checklist</h4><span>{done.length}/{result.checks.length}</span></div>
        <p>Mark only what you verified in person. The saved file cannot verify live audio.</p>
        <div className="rv-check-progress" aria-hidden="true"><span style={{width:(100*done.length/result.checks.length)+"%"}}/></div>
        {result.checks.map((check,i)=><label className="rv-diagnostic-check" key={check}><input type="checkbox" checked={done.includes(i)} onChange={e=>setDone(old=>e.target.checked?[...old,i]:old.filter(n=>n!==i))}/><span>{check}</span></label>)}
        <button type="button" className="rv-report-add" onClick={save} disabled={!from||!to}><Download size={16} aria-hidden="true"/> Download troubleshooting handoff</button>
        <small>Download includes saved evidence and your operator-reported checklist; no scene is uploaded.</small>
        {report && <details className="rv-diagnostic-preview"><summary>View handoff text</summary><textarea aria-label="Troubleshooting handoff text" readOnly value={report} rows={8}/></details>}
      </div>
    </div>
  </div>;
}
