import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { RouteDiagnostics } from "@/components/RouteDiagnostics";
import { routingStudioDemo } from "@/lib/routingStudioDemo";
import { parseSceneText } from "@/parsers/x32M32Parser";
import { buildRouteModel } from "@/lib/routingStudio";

describe("troubleshooting interface", () => {
  it("renders accessible fields, confirms checklist progress, exports and resets on route change", async () => {
    const scene = parseSceneText(routingStudioDemo);
    const onTrace = vi.fn();
    const {container} = render(<RouteDiagnostics scene={scene} model={buildRouteModel(scene)} onTrace={onTrace}/>);
    expect(screen.getByRole("status")).toHaveTextContent("Saved path found");
    expect((await axe(container)).violations).toEqual([]);
    fireEvent.click(screen.getAllByRole("checkbox")[0]);
    expect(screen.getByText("1/4")).toBeInTheDocument();
    expect((screen.getByRole("textbox",{name:"Troubleshooting handoff text",hidden:true}) as HTMLTextAreaElement).value).toContain("- [x] Confirm");
    vi.useFakeTimers();
    const create = vi.fn((_blob: Blob)=>"blob:test");
    vi.stubGlobal("URL", class extends URL { static createObjectURL=create; static revokeObjectURL=vi.fn(); });
    const click = vi.spyOn(HTMLAnchorElement.prototype,"click").mockImplementation(function(this: HTMLAnchorElement){expect(this.download).toBe("routeview-troubleshooting-handoff.md");});
    try {
      fireEvent.click(screen.getByRole("button",{name:"Download troubleshooting handoff"}));
      expect(create).toHaveBeenCalledWith(expect.any(Blob));expect(click).toHaveBeenCalledOnce();
    } finally {vi.runOnlyPendingTimers();vi.useRealTimers();click.mockRestore();vi.unstubAllGlobals();}
    fireEvent.change(screen.getByLabelText("Expected source"),{target:{value:"ch:19"}});
    fireEvent.change(screen.getByLabelText("Expected destination"),{target:{value:"bus:5"}});
    expect(screen.getByRole("status")).toHaveTextContent("Saved connection is disabled");
    expect(screen.getByText("0/4")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button",{name:/Explore all routes/}));
    expect(onTrace).toHaveBeenCalledWith("bus:5");
  });
});
