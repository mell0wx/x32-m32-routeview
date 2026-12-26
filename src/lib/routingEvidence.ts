import type { MixerScene, OutputPatch, RoutingPort } from "@/types/routing";

// Keep command history available to local trace and comparison only. Do not expand JSON
// exports or the capped unsupported-command samples with the original file.
interface Command { line: number; value: string }
const history = new WeakMap<MixerScene, Map<string, Command[]>>();
export function commands(scene: MixerScene) { return history.get(scene); }

export function slotId(o: OutputPatch) { return `${o.outputType}:${o.number}`; }
export function slotLabel(o: OutputPatch) { return `${o.outputType === "Ultranet" ? "P16" : o.outputType} ${o.number}`; }
export function outputKey(o: OutputPatch): string | undefined {
  if (o.code !== undefined) {
    if (!/^\d+$/.test(o.code)) return;
    const c = +o.code;
    if (c === 1 || c === 2) return "lr";
    if (c === 3) return "mono";
    if (c >= 4 && c <= 19) return "bus:" + (c - 3);
    if (c >= 20 && c <= 25) return "mtx:" + (c - 19);
    if (c >= 26 && c <= 57) return "ch:" + (c - 25);
    if (c >= 58 && c <= 65) return "auxin:" + (c - 57);
    if (c >= 66 && c <= 73) return "fxrtn:" + (c - 65);
    return;
  }
  // Only hand-authored models such as the built-in demo omit source codes.
  const label = o.source.trim();
  const m = label.match(/^(?:(?:mix )?bus|matrix|(?:direct )?ch(?:annel)?)\s+(\d+)(?:\s+\([^)]*\))?$/i);
  if (m) return (/bus/i.test(label.split("(")[0]) ? "bus:" : /^matrix/i.test(label) ? "mtx:" : "ch:") + Number(m[1]);
  if (/^Main [LR]$/i.test(label)) return "lr";
}

function userSource(code: number, output: boolean): string | undefined {
  if (code === 0) return "Off";
  if (code < 1 || !Number.isInteger(code)) return;
  if (code <= 32) return "Local In " + code;
  if (code <= 80) return "AES50-A " + (code - 32);
  if (code <= 128) return "AES50-B " + (code - 80);
  if (code <= 160) return "Card " + (code - 128);
  if (code <= 166) return "Aux In " + (code - 160);
  if (code <= 168) return code === 167 ? "Talkback internal" : "Talkback external";
  if (!output) return;
  if (code <= 184) return "Out:" + (code - 168);
  if (code <= 200) return "Ultranet:" + (code - 184);
  if (code <= 206) return "Aux:" + (code - 200);
  return ["Monitor L", "Monitor R"][code - 207];
}

// Resolve only documented numeric addresses and complete, aligned bank tokens.
export function resolveRouting(scene: MixerScene, lines: string[]) {
  const rows = new Map<string, Command[]>();
  history.set(scene, rows);
  const routing: NonNullable<MixerScene["routing"]> = {
    format: lines[0]?.match(/^#\s*(\d+\.\d+)/)?.[1], labels: {}, ports: [], links: [], masters: {},
    pairs: [], duplicateCount: 0, commandCount: 0,
  };
  scene.routing = routing;
  lines.forEach((text, i) => {
    const match = text.trim().match(/^(\/\S+)(?:\s+(.*))?$/);
    if (!match) return;
    const list = rows.get(match[1]) ?? [];
    if (list.length) routing.duplicateCount++;
    list.push({ line: i + 1, value: match[2] ?? "" });
    rows.set(match[1], list);
    routing.commandCount++;
  });
  const last = (address: string) => { const entries = rows.get(address); return entries?.[entries.length - 1]; };
  const tokens = (address: string) => last(address)?.value.split(/\s+/) ?? [];
  const mode = last("/config/routing/routswitch")?.value ?? last("/config/routing")?.value;
  if (mode === "REC" || mode === "PLAY") routing.mode = mode;
  const active = routing.mode === "PLAY" ? "PLAY" : "IN";
  const bank = tokens("/config/routing/" + active);
  function decode(token: string | undefined, offset: number, size: number, aux = false, position = 0) {
    const m = token?.toUpperCase().match(/^(AES50A|AES50B|AN|A|B|AUX|CARD|UIN|UOUT|OUT|P16)-?(\d+)-(\d+)$/);
    if (!m) return;
    const family = m[1], start = +m[2], end = +m[3], n = start + offset;
    if (aux) {
      if (start !== 1 || ![2,4,6].includes(end)) return;
      if (family === "AUX" && (end === 4 || end === 6)) return "Aux In " + n;
      if (n > end && ["AN","A","B","CARD","UIN"].includes(family)) return "Aux In " + n;
    } else if (!start || end - start + 1 !== size || (start - 1) % 8 !== position % 8) return;
    if (family === "UIN" || family === "UOUT") {
      if (end > (family === "UIN" ? 32 : 48)) return;
      const base = "/config/userrout/" + family.slice(1).toLowerCase();
      const code = last(base + "/" + String(n).padStart(2, "0"))?.value ?? tokens(base)[n - 1];
      return code && /^\d+$/.test(code) ? userSource(+code, family === "UOUT") : undefined;
    }
    if (family === "OUT" || family === "P16") return end <= 16 ? (family === "OUT" ? "Out:" : "Ultranet:") + n : undefined;
    if (family === "AN" && end <= 32) return "Local In " + n;
    if (family === "CARD" && end <= 32) return "Card " + n;
    if (/^(AES50)?[AB]$/.test(family) && end <= 48) return "AES50-" + family.slice(-1) + " " + n;
  }
  for (const channel of scene.inputs) {
    const raw = channel.selector;
    const n = raw && /^\d+$/.test(raw) ? +raw : -1;
    let source: string | undefined;
    if (n === 0) source = "Off";
    if (n >= 1 && n <= 38 && (routing.mode || (!mode && !last("/config/routing/PLAY")))) {
      const block = bank[Math.floor((n - 1) / 8)];
      if (block && !/^(OUT|P16|UOUT)/i.test(block)) {
        source = decode(block, (n - 1) % 8, 8, n > 32);
        if (source) { channel.bank = active; channel.bankLine = last("/config/routing/" + active)?.line; }
      }
    }
    if (n === 39 || n === 40) source = n === 39 ? "USB L" : "USB R";
    if (n >= 41 && n <= 48) source = "FX Return " + (n - 40);
    if (n >= 49 && n <= 64) source = "Bus " + (n - 48);
    channel.source = source ?? (raw ? `Selector ${raw} · unresolved` : "Source unresolved");
  }
  for (const key of ["OUT","AES50A","AES50B","CARD"] as const) {
    const address = "/config/routing/" + key, row = last(address);
    if (!row) continue;
    const size = key === "OUT" ? 4 : 8;
    tokens(address).slice(0, key.startsWith("AES") ? 6 : 4).forEach((block, i) => {
      for (let j = 0; j < size; j++) {
        const source = decode(block, j, size, false, i * size);
        const port: RoutingPort = { bank: key, position: i * size + j + 1, line: row.line };
        if (source?.includes(":")) port.slot = source;
        else port.from = source;
        routing.ports.push(port);
      }
    });
  }
  for (const [address, versions] of rows) {
    const { value, line } = versions[versions.length - 1];
    const pair = address.match(/^\/config\/(ch|bus|mtx)link$/);
    if (pair) value.split(/\s+/).slice(0, pair[1] === "ch" ? 16 : pair[1] === "bus" ? 8 : 3)
      .forEach((v,i) => { if (v === "ON") routing.pairs.push(`${pair[1]} ${2*i+1} + ${2*i+2}`); });
    const m = address.match(/^\/(ch|bus|mtx|fxrtn|auxin|main)\/(\d{1,2}|st|m)\/(config|mix)(?:\/(\d{1,2}))?$/);
    if (!m) continue;
    const [, family, index, op, sub] = m;
    const main = family === "main";
    if (main ? !["m","st"].includes(index) : !(+index > 0 && +index <= (family === "ch" ? 32 : family === "mtx" ? 6 : family === "bus" ? 16 : 8))) continue;
    const id = main ? (index === "st" ? "lr" : "mono") : family + ":" + Number(index);
    if (op === "config") {
      const label = value.match(/^"([^"]+)"/)?.[1];
      if (label) routing.labels[id] = label;
      continue;
    }
    const [state,level,st,,mono] = value.split(/\s+/);
    if (state !== "ON" && state !== "OFF") continue;
    if (level !== "-oo" && (!/^[+-]?\d+(\.\d+)?$/.test(level) || +level < -90 || +level > 10)) continue;
    if (!sub) {
      routing.masters[id] = state + " " + level;
      if (main || family === "mtx") continue;
      if (st === "ON" || st === "OFF") routing.links.push({from:id, to:"lr", state:st, line});
      if (mono === "ON" || mono === "OFF") routing.links.push({from:id, to:"mono", state:mono, line});
    } else {
      const matrix = main || family === "bus";
      if (family === "mtx" || +sub < 1 || +sub > (matrix ? 6 : 16)) continue;
      routing.links.push({from:id, to:(matrix ? "mtx:" : "bus:") + Number(sub), state, level, line});
    }
  }
}

export function portLabel(p: RoutingPort) {
  return (p.bank === "OUT" ? "XLR bank" : p.bank === "CARD" ? "Card" : p.bank) + " " + p.position;
}
export function outputPorts(scene: MixerScene, o: OutputPatch) {
  return (scene.routing?.ports ?? []).filter(p => p.slot === slotId(o)).map(portLabel);
}
export function nodeLabel(scene: MixerScene, id: string) {
  const [kind, number] = id.split(":");
  const names: Record<string,string> = { lr:"Main LR", mono:"Main M/C", bus:"Bus", mtx:"Matrix", fxrtn:"FX return", auxin:"Aux in", ch:"CH" };
  const name = scene.routing?.labels[id] ?? (kind === "bus" && scene.buses.find(b => b.number === +number)?.name);
  return [names[kind], number?.padStart(2, "0"), name].filter(Boolean).join(" ");
}
