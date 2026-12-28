# Signal Studio — private product milestone

## Use
Open the local RouteView app, select **Preview with Demo** (fictional scene) or upload a locally owned .scn file. Signal Studio is above the original volunteer guide. Choose **To output** or **From channel / mix** and select a route. A path includes saved source, channel, mix, matrix, internal Out slot and connector/bank stages only where a scene explicitly supplies the route. Select any path to see exact source lines. **Add selected path to PDF** adds the reviewed route to the print report; choose a Volunteer or Technical profile. I/O patch inventory separates internal Out slots from physical/bank destinations. Send Matrix distinguishes enabled, off/-infinity, and missing rows.

## Parser and evidence
- Channel source numbers 1–32 select the active input patch, 33–38 auxiliary slots, 39–40 USB, 41–48 FX returns, 49–64 buses; unknown bank or ambiguous REC/PLAY remains unresolved.
- Internal Out slots are not XLR connectors. Known physical-bank fanouts are normalized separately. Named or raw unsupported source codes are "Review", not inferred. Explicit off propagates through a bank slot. Matrix block text does not fabricate an output.
- Main stereo/mono assignments, bus-to-matrix sends, and output codes are interpreted conservatively from supported saved rows. An output patch or master ON does not establish live audio; pre/post tap, mute, signal level, panning, DCA behavior, and downstream physical equipment need independent confirmation. DCA membership is control, not an audio wire. Channel trim is not actual headamp/phantom state.
- Source line evidence is held in a WeakMap for the current scene; no backend, live console connection, or scene upload. Existing JSON/HTML/Markdown exports are retained and raw-command history not added wholesale. Browser analytics disabled on non-production hostnames; localhost preview binds only to loopback.
- Reference for format semantics: [X32/M32 OSC protocol by Patrick-Gilles Maillot](https://sites.google.com/site/patrickmaillot/x32) (unofficial, firmware-specific). [Behringer X32 product documentation](https://behringer.com/en/products/0603-ACZ) confirms separation of XLR connectors and signal slots. These are parsing rules, not a certification for every firmware/model.

## Validation
- 94 tests pass (including 11 added route-model cases); typecheck, lint, production build. Prior synthetic tests expecting an incorrect source selector, physical XLR slot, or phantom-power interpretation were corrected.
- Actual Chromium local-only verification covers desktop 1440, phone 390, narrow 320, trace, search, I/O inventory, send matrix, selected trace inclusion, volunteer A4 and technical Letter PDF. No external requests permitted. PDF output reviewed page by page via Poppler. Sample images/PDFs use only the fictional demo.
- Existing source checkout preserved; this is a separate local branch. No push/deployment, no billing, no real venue scene loaded or live console accessed.
- Known gap: full firmware/device-specific patch enumeration, scene command variants (child commands vs packed rows), unmodeled internal DSP, physical stagebox ports and downstream cabling are not guaranteed. Next production gate: test sanitized real scenes against X32-Edit / M32-Edit or engineer-verified route inventory, especially main/monitor/stream and AES50/card; only then consider paid product features.

## Guided troubleshooting milestone - 2026-12-28

The Signal Studio now includes **Troubleshoot**. Choose a channel or mix and the expected bus, matrix, logical output slot or connector/bank. The pairwise graph search distinguishes an explicitly enabled path, a known disabled send/assignment, unresolved routing, and absence of parsed path. A complete enabled path takes precedence over a disabled alternative; cycles are bounded by visited nodes. No missing send is fabricated or assumed off. Each path exposes relevant saved line numbers and raw command evidence in the local interface.

The interactive checklist records operator-reported verification, resets when either selection changes, and produces a local Markdown handoff and on-screen text preview. It never measures or controls the mixer. The existing trace explorer, send matrix, I/O patch, comparison and PDF flows remain available.

Validation on fictional demo: vocal to Broadcast -> Matrix -> Out 5 -> XLR bank 5 is a configured chain; Pastor to IEM Vocal is explicitly disabled; Kick to IEM Vocal has no explicit saved send. Browser-visible controls, checklist progress/reset, text preview and cross-navigation verified. At 320 and 390 CSS-pixel widths no page overflow after correcting the existing volunteer-section heading layout. The browser's download event was not observable in the connected session; the download blob, filename and anchor invocation are regression-tested, and the full report is always available as selectable on-screen text. No new dependencies, no scene transfers or live console changes.

Production acceptance still requires the current exported scene plus an engineer's independent verification of actual output hardware, tap, physical patch and firmware behavior. This local milestone is not a claim of live-signal diagnosis or readiness to charge for the product. The existing public deployment stays unchanged.

To review on the desktop: run the existing Private RouteView Preview.cmd (loopback only), choose Preview With Demo, select Troubleshoot. Local source branch eon/visual-routing-studio.
