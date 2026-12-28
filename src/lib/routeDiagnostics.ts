import type { RouteEdge, RouteModel, RouteNode } from "@/lib/routingStudio";

export type DiagnosticState = "connected" | "blocked" | "review" | "missing";
export type Diagnostic = {
  state: DiagnosticState;
  title: string;
  explanation: string;
  nodes: RouteNode[];
  edges: RouteEdge[];
  checks: string[];
};

// Breadth-first, with visited nodes: bounded by the size of the parsed graph,
// never by the number of possible paths. No implicit connection is invented.
function search(model: RouteModel, origin: string, destination: string, allow: (edge: RouteEdge, target: RouteNode) => boolean) {
  const outgoing = new Map<string, RouteEdge[]>();
  for (const edge of model.edges) {
    const list = outgoing.get(edge.from) ?? [];
    list.push(edge);
    outgoing.set(edge.from, list);
  }
  const queue = [origin];
  const prev = new Map<string, RouteEdge | null>([[origin, null]]);
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i];
    if (id === destination) {
      const edges: RouteEdge[] = [];
      for (let node = id; prev.get(node);) {
        const edge = prev.get(node)!;
        edges.unshift(edge);
        node = edge.from;
      }
      return { edges, nodes: [origin, ...edges.map(e => e.to)].map(id => model.nodes.get(id)!) };
    }
    for (const edge of outgoing.get(id) ?? []) {
      const target = model.nodes.get(edge.to);
      if (!target || prev.has(edge.to) || !allow(edge, target)) continue;
      prev.set(edge.to, edge);
      queue.push(edge.to);
    }
  }
}

export function diagnoseRoute(model: RouteModel, origin: string, destination: string): Diagnostic {
  const from = model.nodes.get(origin), to = model.nodes.get(destination);
  const checks = [
    "Confirm the actual source and input patch. Observe input meter and gain.",
    "Verify send level, tap position, channel/mix mutes, DCA and master levels on the console.",
    "Verify the output patch and the connected equipment, cable, stagebox or interface.",
    "Make changes only with the venue engineer's approval; this report does not control the console.",
  ];
  const result = (state: DiagnosticState, title: string, explanation: string, path?: { nodes: RouteNode[]; edges: RouteEdge[] }): Diagnostic =>
    ({ state, title, explanation, nodes: path?.nodes ?? [from, to].filter((n): n is RouteNode => !!n), edges: path?.edges ?? [], checks });
  if (!from || !to || origin === destination) return result("review", "Select a source and destination", "Choose two distinct parsed routing targets.");
  const ready = from.state === "configured" && to.state === "configured";
  const complete = ready ? search(model, origin, destination, (edge, target) => edge.enabled && target.state === "configured") : undefined;
  if (complete) return result("connected", "Saved path found", "An explicitly enabled connection chain exists in this scene. This does not prove that live audio is reaching the destination.", complete);
  // Prefer a connected but unresolved chain to a disabled alternative.
  const uncertain = search(model, origin, destination, (edge, target) => edge.enabled && target.state !== "off");
  if (uncertain && from.state !== "off") return result("review", "Path needs verification", "An explicit chain exists, but at least one endpoint or patch is unresolved. Check the saved scene evidence before drawing a conclusion.", uncertain);
  const alternative = search(model, origin, destination, () => true);
  if (alternative) {
    const disabled = alternative.edges.some(e => !e.enabled) || alternative.nodes.some(n => n.state === "off");
    return result(disabled ? "blocked" : "review", disabled ? "Saved connection is disabled" : "Path needs verification", disabled ? "A candidate chain contains an explicitly disabled send or off assignment. Other unmodeled paths may exist; verify on the console rather than changing this scene." : "An explicit chain exists with incomplete routing evidence.", alternative);
  }
  if (from.state === "off" || to.state === "off") return result("blocked", "Selected assignment is off", "The scene explicitly marks a selected endpoint off; no complete path to the selected destination was established.");
  if (!ready) return result("review", "Routing evidence incomplete", "A selected endpoint is unresolved and no complete connection was established. Missing rows must not be interpreted as off.");
  return result("missing", "No explicit saved path found", "No parsed chain connects these selections. A send may be absent, unreported, or outside the supported scene semantics. This is not evidence that the live path is silent.");
}

const safeText = (value: string) => value.replace(/[\r\n\t]+/g, " ").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/[\\`[\]*_]/g, "\\$&");

export function diagnosticReport(source: RouteNode, destination: RouteNode, diagnosis: Diagnostic, verified: number[] = []): string {
  const lines = [
    "# RouteView | Troubleshooting handoff",
    "Configuration evidence from a saved scene only; not live signal measurement.",
    "",
    "From: " + safeText(source.title),
    "To: " + safeText(destination.title),
    diagnosis.title,
    diagnosis.explanation,
    "",
    "Saved evidence:",
    ...diagnosis.nodes.map((node, i) => {
      const edge = diagnosis.edges[i - 1];
      return (edge ? "  -> " + (edge.enabled ? safeText(edge.description) : "DISABLED: " + safeText(edge.description)) + (edge.line ? " [line " + edge.line + "]" : "") + "\n" : "") +
        "- " + safeText(node.title) + " (" + node.state + ")" + (node.line ? " [line " + node.line + "]" : "");
    }),
    "",
    "On-site verification checklist (operator-reported, not automatically verified):",
    ...diagnosis.checks.map((check, i) => "- [" + (verified.includes(i) ? "x" : " ") + "] " + check),
    "",
    "This document does not authorize mixer changes. Verify physical cabling and downstream equipment.",
  ];
  return lines.join("\n") + "\n";
}
