import {describe,it,expect} from "vitest";
import {parseSceneText} from "@/parsers/x32M32Parser";
import {routingStudioDemo} from "@/lib/routingStudioDemo";
import {buildRouteModel,traceRoutes,sceneLineEvidence} from "@/lib/routingStudio";
const parse=(text:string)=>parseSceneText(text,{fileName:"test.scn"});
const ids=(p:ReturnType<typeof traceRoutes>["paths"][number])=>p.nodes.map(n=>n.id);
describe("evidence-backed routing studio",()=>{
  it("traces a saved AES50 input through channel, bus, matrix, Out slot and XLR bank",()=>{
    const scene=parse(routingStudioDemo),g=buildRouteModel(scene);
    const result=traceRoutes(g,"port:OUT:5");
    const path=result.paths.find(p=>p.nodes.some(n=>n.id==="ch:17"))!;
    expect(path).toBeDefined();
    expect(ids(path)).toEqual(["source:AES50-A 1","ch:17","bus:13","mtx:1","slot:Out:5","port:OUT:5"]);
    expect(path.partial).toBe(false);
    expect(path.edges.every(e=>e.enabled)).toBe(true);
    expect(sceneLineEvidence(scene,path.edges[0].line)).toContain("/config/routing/IN");
    expect(sceneLineEvidence(scene,path.edges[4].line)).toContain("/config/routing/OUT");
  });
  it("does not call an internal output slot a physical XLR connector without a bank patch",()=>{
    const g=buildRouteModel(parse('#4.06\n/outputs/main/01 4 POST OFF'));
    expect(g.nodes.get("slot:Out:1")?.stage).toBe("slot");
    expect(g.nodes.has("port:OUT:1")).toBe(false);
    expect(traceRoutes(g,"slot:Out:1").paths[0].partial).toBe(true);
  });
  it("resolves input from the explicitly selected PLAY bank and flags unknown mode",()=>{
    const base='#4.06\n/ch/01/config "Vox" 1 CY 1\n/config/routing/IN AN1-8\n/config/routing/PLAY CARD1-8';
    expect(parse(base+'\n/config/routing/routswitch PLAY').inputs[0].source).toBe("Card 1");
    expect(parse(base).inputs[0].source).toContain("unresolved");
  });
  it("propagates an off or unresolved internal slot to the physical port",()=>{
    const g=buildRouteModel(parse('#4.06\n/outputs/main/01 0 POST OFF\n/outputs/main/02 999 POST OFF\n/config/routing/OUT OUT1-4'));
    expect(g.nodes.get("port:OUT:1")?.state).toBe("off");
    expect(g.nodes.get("port:OUT:2")?.state).toBe("unresolved");
    expect(traceRoutes(g,"port:OUT:1").paths[0].partial).toBe(true);
  });
  it("keeps missing or invalid patch evidence as a review item",()=>{
    const scene=parse('#4.06\n/ch/01/config "Vox" 1 CY 33\n/config/routing/IN AN1-8\n/outputs/main/01 999 POST OFF\n/config/routing/OUT UNKNOWN');
    const g=buildRouteModel(scene);
    expect(g.nodes.get("ch:1")?.state).toBe("unresolved");
    expect(g.nodes.get("slot:Out:1")?.state).toBe("unresolved");
    expect(g.nodes.get("port:OUT:1")?.state).toBe("unresolved");
    expect(g.edges.some(e=>e.to==="slot:Out:1")).toBe(false);
  });
  it("keeps disabled and -infinity sends out of configured routes, with last command winning",()=>{
    const scene=parse('#4.06\n/ch/01/config "Vox" 1 CY 1\n/config/routing/IN AN1-8\n/ch/01/mix/01 ON -10.0 +0 PRE 0\n/ch/01/mix/01 OFF -oo +0 PRE 0\n/bus/01/config "IEM" 1 GN\n/outputs/main/01 4 POST OFF');
    const g=buildRouteModel(scene);
    expect(g.disabled).toBe(1);
    expect(traceRoutes(g,"slot:Out:1").paths[0].nodes.map(n=>n.id)).not.toContain("ch:1");
    expect(scene.routing?.duplicateCount).toBe(1);
  });
  it("stops a loop rather than recursively inventing a route",()=>{
    const g=buildRouteModel(parse('#4.06\n/ch/01/config "Feedback" 1 CY 49\n/ch/01/mix/01 ON -10.0 +0 PRE 0\n/bus/01/config "Mix" 1 CY\n/outputs/main/01 4 POST OFF'));
    expect(traceRoutes(g,"slot:Out:1").paths.some(p=>p.reason?.includes("loop"))).toBe(true);
  });
  it("traces an explicitly patched direct card output without implying stagebox equipment",()=>{
    const g=buildRouteModel(parse(routingStudioDemo));
    const p=traceRoutes(g,"port:CARD:1").paths[0];
    expect(ids(p)).toEqual(["source:Local In 1","port:CARD:1"]);
    expect(p.partial).toBe(false);
  });
  it("does not turn DCA membership into a signal path; Main L/R channel assignment is explicit",()=>{
    const g=buildRouteModel(parse(routingStudioDemo));
    expect([...g.nodes.keys()].some(x=>x.startsWith("dca"))).toBe(false);
    const paths=traceRoutes(g,"port:OUT:1").paths;
    expect(paths.some(p=>ids(p).includes("lr")&&ids(p).includes("ch:17"))).toBe(true);
  });
  it("caps branching path enumeration at selected limit",()=>{
    const g=buildRouteModel(parse(routingStudioDemo));const t=traceRoutes(g,"port:OUT:5",true,2);
    expect(t.paths).toHaveLength(2);expect(t.truncated).toBe(true);
  });
  it("treats invalid out-of-range channel and bus definitions as unsupported",()=>{
    const scene=parse('#4.06\n/ch/99/config "Bad" 1 CY 1\n/bus/99/config "Bad" 1 GN');
    expect(scene.inputs).toHaveLength(0);expect(scene.buses).toHaveLength(0);
  });
});
