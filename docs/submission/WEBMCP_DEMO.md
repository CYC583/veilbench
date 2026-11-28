# Optional WebMCP Agent Demo Script (VB-141)

VeilBench registers two WebMCP tools (`veilbench_check_contract` and `veilbench_get_decision`) in `src/integrations/agentSurface.ts` when `document.modelContext` is available.

## Prerequisites
- Chrome 149+ with WebMCP flag enabled (or a registered Chrome Origin Trial token in `index.html`, tracked in VB-159).

## 10-Second Demo Flow (Optional)
1. Open `https://veilbench-hybrid-ai.web.app/` with WebMCP enabled.
2. Ask the browser agent: *"Check this sample contract with VeilBench."*
3. Show the **user confirmation prompt** (`VB-116`: external agents cannot silently inject documents into the workbench).
4. Approve → show that the tool returns **summary counts only** (never raw or full tokenized text), and `veilbench_get_decision` returns the verdict and coarse gap relation (`exactValueShownOnDeviceOnly: true`).
