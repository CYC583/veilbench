# VeilBench Selection — Chrome Extension (MV3)

Right-click any selected contract or quote text on the web and choose **Check with VeilBench**. The extension hands the selection to VeilBench's local privacy airlock with a one-time SHA-256 delivery receipt; nothing is sent to the cloud until you approve.

## Install (Load Unpacked — 30 seconds)
1. Download and unzip `veilbench-extension.zip` from the GitHub Release (or use the `extension/` folder in this repo).
2. Open `chrome://extensions` in Chrome.
3. Enable **Developer mode** (top right) → click **Load unpacked** → select the unzipped folder.
4. Optional: open **Extension options** to point to a local dev server (`http://localhost:5173/`) instead of the live site (`https://veilbench-hybrid-ai.web.app/`).

## Minimal Permissions (VB-198)
This extension does **not** request `<all_urls>`, `tabs`, or broad web history access:

| Permission | Why it is needed |
| :--- | :--- |
| `activeTab` | Reads the user's explicit text selection only when the context menu is clicked. |
| `contextMenus` | Registers the **Check with VeilBench** right-click item for text selections. |
| `storage` | Temporarily holds the selected text in `chrome.storage.session` (2-minute TTL) for the one-time handoff and stores the optional custom target URL in `chrome.storage.sync`. |
| `host_permissions` (`https://veilbench-hybrid-ai.web.app/*`) | Injects `bridge.js` exclusively on the VeilBench workbench origin. |

## Prompt API Note: Extension vs Web (VB-199)
This extension delegates all AI inference to the VeilBench web app (which uses Firebase AI Logic exclusively). For reference, Chrome's built-in Prompt API became available in extensions earlier (Chrome 138+, still exposing `params()` / `temperature` / `topK`) than on general web origins (Chrome 148+).
