import { describe, expect, it } from "vitest";
import { parseSceneText } from "@/parsers/x32M32Parser";
import { routingStudioDemo } from "@/lib/routingStudioDemo";
import { buildRouteModel } from "@/lib/routingStudio";
import { diagnoseRoute, diagnosticReport } from "@/lib/routeDiagnostics";

const make = (text: string) => buildRouteModel(parseSceneText(text));
const demo = make(routingStudioDemo);
describe("guided route troubleshooting", () => {
  it("traces an explicit vocal broadcast chain to physical connector", () => {
    const r = diagnoseRoute(demo, "ch:17", "port:OUT:5");
    expect(r.state).toBe("connected");
    expect(r.nodes.map(n=>n.id)).toEqual(["ch:17","bus:13","mtx:1","slot:Out:5","port:OUT:5"]);
    expect(r.edges.every(e=>e.enabled)).toBe(true);
    expect(r.explanation).toContain("does not prove");
  });
  it("identifies the disabled pastor-to-monitor send without claiming live audio", () => {
    const r = diagnoseRoute(demo, "ch:19", "bus:5");
    expect(r.state).toBe("blocked");
    expect(r.edges.some(e=>!e.enabled)).toBe(true);
  });
  it("distinguishes an unreported send from an explicit disabled send", () => {
    const r = diagnoseRoute(demo, "ch:1", "bus:5");
    expect(r.state).toBe("missing");
    expect(r.explanation).toContain("not evidence");
  });
  it("recognizes off output even where it cannot establish a full chain", () => {
    expect(diagnoseRoute(demo, "ch:17", "port:OUT:6").state).toBe("blocked");
  });
  it("does not interpret incomplete input patch evidence as off", () => {
    const m = make('#4.06\n/ch/01/config "Vox" 1 CY 1\n/bus/01/config "IEM" 1 GN\n/ch/01/mix/01 ON -10.0 +0 PRE 0\n/outputs/main/01 4 POST OFF\n/config/routing/OUT OUT1-4');
    expect(diagnoseRoute(m,"ch:1","port:OUT:1").state).toBe("review");
  });
  it("prefers a complete enabled alternative over disabled candidate and terminates cycles", () => {
    const nodes = new Map(demo.nodes);
    const edges = [...demo.edges, {from:"bus:13",to:"ch:17",description:"loop",enabled:true}, {from:"ch:17",to:"port:OUT:5",description:"disabled shortcut",enabled:false}];
    const r = diagnoseRoute({...demo,nodes,edges},"ch:17","port:OUT:5");
    expect(r.state).toBe("connected");
    expect(r.edges).toHaveLength(4);
  });
  it("exports read-only evidence and an unmarked on-site checklist", () => {
    const r = diagnoseRoute(demo,"ch:17","port:OUT:5");
    const output=diagnosticReport(demo.nodes.get("ch:17")!,demo.nodes.get("port:OUT:5")!,r);
    expect(output).toContain("Lead Vocal");
    expect(output).toContain("Stream Feed");
    expect(output).toMatch(/line \d+/);
    expect(output).toContain("- [ ] Confirm");
    expect(output).toContain("does not authorize mixer changes");
    const hostile = diagnosticReport({...demo.nodes.get("ch:17")!,title:"<script>alert(1)</script>\n- [x] forged"},demo.nodes.get("port:OUT:5")!,r);
    expect(hostile).not.toContain("<script>");
    expect(hostile).not.toContain("\n- [x] forged");
    const verified=diagnosticReport(demo.nodes.get("ch:17")!,demo.nodes.get("port:OUT:5")!,r,[0]);
    expect(verified).toContain("- [x] Confirm");
    expect(verified).toContain("- [ ] Verify");
  });
});
