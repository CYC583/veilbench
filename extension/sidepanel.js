const DEFAULT_URL = 'https://veilbench-hybrid-ai.web.app/';
const PIN_KEY = 'veilbench-pinned-tab-doc';

const statusEl = document.getElementById('status');
const pinnedBox = document.getElementById('pinned-box');
const compareBtn = document.getElementById('compare-tabs');

function setStatus(msg) {
  statusEl.textContent = msg;
}

async function captureActiveTabText() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) throw new Error('No active tab found.');
  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => (document.body?.innerText || '').trim(),
  });
  const text = typeof result === 'string' ? result.trim() : '';
  if (!text) throw new Error('Active tab has no readable text.');
  return { title: (tab.title || 'Captured page').slice(0, 120), text };
}

async function refreshPinnedUI() {
  const stored = (await chrome.storage.session.get(PIN_KEY))[PIN_KEY];
  if (stored?.title) {
    pinnedBox.style.display = 'block';
    pinnedBox.textContent = `Pinned Doc 1: ${stored.title} (${stored.text.length.toLocaleString()} chars)`;
    compareBtn.disabled = false;
  } else {
    pinnedBox.style.display = 'none';
    compareBtn.disabled = true;
  }
}

document.getElementById('capture-page').addEventListener('click', async () => {
  try {
    setStatus('Capturing page locally...');
    const doc = await captureActiveTabText();
    await chrome.runtime.sendMessage({ type: 'veilbench.sidepanel-deliver.v1', docs: [doc] });
    setStatus(`Sent "${doc.title}" to VeilBench.`);
  } catch (err) {
    setStatus(err?.message || 'Cannot capture this page.');
  }
});

document.getElementById('pin-tab').addEventListener('click', async () => {
  try {
    const doc = await captureActiveTabText();
    await chrome.storage.session.set({ [PIN_KEY]: doc });
    await refreshPinnedUI();
    setStatus('Pinned Doc 1. Switch to Tab 2 and click Compare.');
  } catch (err) {
    setStatus(err?.message || 'Cannot pin this tab.');
  }
});

compareBtn.addEventListener('click', async () => {
  try {
    const doc1 = (await chrome.storage.session.get(PIN_KEY))[PIN_KEY];
    if (!doc1) return;
    setStatus('Capturing Tab 2 and opening cross-tab diff...');
    const doc2 = await captureActiveTabText();
    await chrome.runtime.sendMessage({ type: 'veilbench.sidepanel-deliver.v1', docs: [doc1, doc2] });
    await chrome.storage.session.remove(PIN_KEY);
    await refreshPinnedUI();
    setStatus('Sent both tabs to VeilBench for local diff + airlock.');
  } catch (err) {
    setStatus(err?.message || 'Cannot compare tabs.');
  }
});

document.getElementById('open-app').addEventListener('click', () => {
  chrome.storage.sync.get({ targetOrigin: DEFAULT_URL }, ({ targetOrigin }) => {
    chrome.tabs.create({ url: targetOrigin || DEFAULT_URL });
  });
});

void refreshPinnedUI();
