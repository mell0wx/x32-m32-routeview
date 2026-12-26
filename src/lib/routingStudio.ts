import type { MixerScene, OutputPatch } from "@/types/routing";
import { commands, nodeLabel, outputKey, portLabel, slotId, slotLabel } from "@/lib/routingEvidence";

export type Stage = "source" | "input" | "mix" | "matrix" | "slot" | "port";
export type State = "configured" | "unresolved" | "off";
export type RouteNode = { id: string; stage: Stage; title: string; detail?: string; state: State; line?: number };
export type RouteEdge = { from: string; to: string; description: string; line?: number; enabled: boolean };
export type RouteModel = { nodes: Map<string, RouteNode>; edges: RouteEdge[]; destinations: RouteNode[]; origins: RouteNode[]; unresolved: RouteNode[]; disabled: number; unresolvedLinks: number };
export type RoutePath = { nodes: RouteNode[]; edges: RouteEdge[]; partial: boolean; reason?: string };
export type TraceResult = { paths: RoutePath[]; truncated: boolean };

const num = (n: number | string) => String(n).padStart(2, "0");
const lineFor = (scene: MixerScene, addr: string) => {
  const history = commands(scene)?.get(addr);
  return history?.[history.length - 1]?.line;
};
const slot = (o: OutputPatch) => "slot:" + slotId(o);
const kindFor = (id: string): Stage => id.startsWith("ch:") || id.startsWith("auxin:") || id.startsWith("fxrtn:") ? "input" : id.startsWith("mtx:") ? "matrix" : "mix";
const normalizeSource = (source: string) => source.trim().replace(/\s+/g, " ");
const logicalSource = (s: string): string | undefined => {
  const bus = s.match(/^Bus\s+(\d+)$/i);
  if (bus && +bus[1] >= 1 && +bus[1] <= 16) return "bus:" + +bus[1];
  const fx = s.match(/^FX Return\s+(\d+)$/i);
  if (fx && +fx[1] >= 1 && +fx[1] <= 8) return "fxrtn:" + +fx[1];
};
function sourceIsUnresolved(s: string | undefined) {
  return !s || /unresolved|unknown|selector|^[-—]$|^source not/i.test(s);
}
export function buildRouteModel(scene: MixerScene): RouteModel {
  const nodes = new Map<string, RouteNode>(), edges = new Map<string, RouteEdge>();
  const node = (n: RouteNode) => { const old = nodes.get(n.id); if (!old || old.state === "unresolved") nodes.set(n.id, n); return n.id; };
  const edge = (e: RouteEdge) => edges.set(e.from + "\u0000" + e.to, e);
  function mixerNode(id: string, defined = false): string {
    if (!nodes.has(id)) node({ id, stage: kindFor(id), title: nodeLabel(scene, id) || id, detail: scene.routing?.masters[id] ? "Saved master " + scene.routing.masters[id] : undefined, state: defined ? "configured" : "unresolved" });
    return id;
  }
  function physicalSource(label: string, line?: number) {
    const key = normalizeSource(label);
    const id = "source:" + key;
    return node({ id, stage: "source", title: key, state: "configured", line });
  }
  for (const c of scene.inputs) {
    const id = "ch:" + c.number;
    const unknown = sourceIsUnresolved(c.source);
    const off = c.source?.toLowerCase() === "off";
    const inputLine = c.sourceLine ?? lineFor(scene, "/ch/" + num(c.number) + "/config");
    const master = scene.routing?.masters[id];
    node({ id, stage:"input", title:"CH " + num(c.number) + " · " + (c.name || "Unnamed"), detail:[unknown ? c.source || "Source not resolved" : c.source, master ? "Saved master " + master : "", c.dcaAssignments?.length ? "DCA " + c.dcaAssignments.join(", ") + " (control only)" : ""].filter(Boolean).join(" | "), state:off ? "off" : unknown ? "unresolved" : "configured", line:inputLine });
    if (!unknown && !off && c.source) {
      const internal = logicalSource(c.source);
      const from = internal ? mixerNode(internal, !!scene.routing?.labels[internal] || scene.buses.some(b => internal === "bus:" + b.number)) : physicalSource(c.source, inputLine);
      edge({from, to:id, description:c.bank ? "Input bank " + c.bank + " · selector " + (c.selector ?? "—") : "Configured source", line:c.bankLine ?? inputLine, enabled:true});
    }
  }
  for (const b of scene.buses) {
    const id = "bus:" + b.number, master = scene.routing?.masters[id];
    node({id, stage:"mix", title:"Bus " + num(b.number) + " · " + (b.name || "Unnamed"), detail:master ? "Saved master " + master : undefined, state:"configured", line:lineFor(scene,"/bus/" + num(b.number) + "/config")});
  }
  for (const [id] of Object.entries(scene.routing?.labels ?? {})) mixerNode(id,true);
  for (const id of Object.keys(scene.routing?.masters ?? {})) mixerNode(id,true);
  // Only explicit sends/assignments. A saved fader or DCA membership is never a signal edge.
  for (const c of scene.inputs) {
    for (const send of c.sends ?? []) {
      const from = "ch:" + c.number, to = mixerNode("bus:" + send.bus, scene.buses.some(b => b.number === send.bus));
      edge({from,to,description:[send.level === "-oo" ? "−∞ dB" : send.level + " dB",send.tap].filter(Boolean).join(" · "),line:lineFor(scene,"/ch/" + num(c.number) + "/mix/" + num(send.bus)), enabled:send.enabled && send.level !== "-oo"});
    }
  }
  for (const l of scene.routing?.links ?? []) {
    const from = mixerNode(l.from,!!scene.routing?.labels[l.from] || !!scene.routing?.masters[l.from]);
    const to = mixerNode(l.to,!!scene.routing?.labels[l.to] || !!scene.routing?.masters[l.to]);
    const old = edges.get(from + "\u0000" + to);
    edge({from,to,description:old?.description ?? (l.level ? l.level === "-oo" ? "−∞ dB" : l.level + " dB" : "Main assignment"),line:l.line,enabled:l.state === "ON" && l.level !== "-oo"});
  }
  for (const o of scene.outputs) {
    const isSlot = o.outputType === "Out";
    const id = slot(o), key = outputKey(o);
    const off = o.source.trim().toLowerCase() === "off";
    const namedSource = /^(Monitor [LR]|Talkback)$/i.test(o.source) && o.code !== undefined;
    const known = !!key || namedSource;
    node({id, stage:isSlot ? "slot" : "port", title:slotLabel(o), detail:[o.source,o.tap ? "Tap " + o.tap : ""].filter(Boolean).join(" · "), state:off ? "off" : known ? "configured" : "unresolved",line:o.line});
    if (key && !off) edge({from:mixerNode(key,!!scene.routing?.labels[key] || !!scene.routing?.masters[key] || scene.buses.some(b => key === "bus:" + b.number) || scene.inputs.some(c => key === "ch:" + c.number)),to:id,description:[o.source,o.tap ? "Tap " + o.tap : ""].filter(Boolean).join(" · "),line:o.line,enabled:true});
    if (namedSource && !off) edge({from:physicalSource(o.source,o.line),to:id,description:o.tap ? "Tap " + o.tap : "Configured output",line:o.line,enabled:true});
  }
  for (const p of scene.routing?.ports ?? []) {
    const id = "port:" + p.bank + ":" + p.position;
    const referencedSlot = p.slot ? "slot:" + p.slot : undefined;
    const hasSlot = !!referencedSlot && nodes.has(referencedSlot);
    const targetSlotState=referencedSlot ? nodes.get(referencedSlot)?.state : undefined;
    const off = p.from === "Off" || targetSlotState === "off";
    node({id,stage:"port",title:portLabel(p),detail:p.slot ? p.slot.replace(":", " ") : p.from || "Bank assignment not resolved",state:off ? "off" : (hasSlot && targetSlotState === "configured") || p.from ? "configured" : "unresolved",line:p.line});
    if (referencedSlot && hasSlot) edge({from:referencedSlot,to:id,description:"Output bank patch",line:p.line,enabled:nodes.get(referencedSlot)?.state !== "off"});
    else if (p.from && !off) edge({from:physicalSource(p.from,p.line),to:id,description:"Direct bank patch",line:p.line,enabled:true});
  }
  const all = [...nodes.values()];
  const es = [...edges.values()];
  return {nodes,edges:es,destinations:all.filter(n => n.stage === "port" || n.stage === "slot"),origins:all.filter(n=>n.stage === "input" || n.stage === "mix" || n.stage === "matrix"),unresolved:all.filter(n=>n.state==="unresolved"),disabled:es.filter(e=>!e.enabled).length,unresolvedLinks:es.filter(e=>e.enabled && (nodes.get(e.from)?.state==="unresolved" || nodes.get(e.to)?.state==="unresolved")).length};
}
export function traceRoutes(model: RouteModel, id: string, backwards = true, limit = 64): TraceResult {
  const start = model.nodes.get(id); if (!start) return {paths:[],truncated:false};
  const adjacent = new Map<string, RouteEdge[]>();
  for (const e of model.edges.filter(e=>e.enabled)) {
    const key=backwards?e.to:e.from;
    (adjacent.get(key) ?? (adjacent.set(key,[]),adjacent.get(key)!)).push(e);
  }
  const paths: RoutePath[]=[]; let truncated=false;
  function finish(chain:RouteNode[],links:RouteEdge[],reason?:string) {
    if(paths.length>=limit){truncated=true;return;}
    const ordered=backwards?[...chain].reverse():chain;
    const orderedLinks=backwards?[...links].reverse():links;
    paths.push({nodes:ordered,edges:orderedLinks,partial:!!reason || chain.some(n=>n.state!=="configured"),reason:reason || (chain.some(n=>n.state==="unresolved")?"A source, definition or patch is missing.":chain.some(n=>n.state==="off")?"The saved route is off.":undefined)});
  }
  function visit(chain:RouteNode[],links:RouteEdge[],seen:Set<string>) {
    if(paths.length>=limit){truncated=true;return;}
    const last=chain[chain.length-1];
    if(last.state==="off"){finish(chain,links,"Saved route is off.");return;}
    if(chain.length>=10){finish(chain,links,"Path stopped at trace depth limit.");truncated=true;return;}
    const next=(adjacent.get(last.id) ?? []).filter(e=>model.nodes.has(backwards?e.from:e.to));
    if(!next.length){
      const complete = backwards ? last.stage==="source" : last.stage==="port";
      finish(chain,links,complete?undefined:backwards?"No explicit upstream connection in this scene.":"No explicit downstream output patch in this scene.");
      return;
    }
    for(const e of next){
      const n=model.nodes.get(backwards?e.from:e.to)!;
      if(seen.has(n.id)){finish(chain,links,"Routing loop detected; trace stopped.");continue;}
      visit([...chain,n],[...links,e],new Set([...seen,n.id]));
      if(truncated && paths.length>=limit) break;
    }
  }
  visit([start],[],new Set([start.id]));
  return {paths,truncated};
}
export function sceneLineEvidence(scene:MixerScene, line:number|undefined) {
  if(!line) return undefined;
  // Evidence is selected locally, never sent anywhere. Raw commands stay in the WeakMap.
  for(const [address,items] of commands(scene) ?? []) for(const item of items) if(item.line===line) return address + " " + item.value;
}
export function formatStage(stage:Stage) {
  return ({source:"Source",input:"Channel",mix:"Mix bus / Main",matrix:"Matrix",slot:"Internal output slot",port:"Output connector / bank"})[stage];
}
