const DEFAULT_DESTINATION = 'https://veilbench-hybrid-ai.web.app/';
const input = document.getElementById('origin');
const statusEl = document.getElementById('status');

function normalizeOrigin(raw) {
  try {
    const u = new URL(raw.trim() || DEFAULT_DESTINATION);
    const allowed = u.protocol === 'https:' || (u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1'));
    return allowed ? `${u.origin}/` : null;
  } catch {
    return null;
  }
}

chrome.storage.sync.get({ targetOrigin: DEFAULT_DESTINATION }, ({ targetOrigin }) => {
  input.value = targetOrigin || DEFAULT_DESTINATION;
});

document.getElementById('save').addEventListener('click', () => {
  const normalized = normalizeOrigin(input.value);
  if (!normalized) {
    statusEl.textContent = 'Enter a valid https:// or http://localhost URL.';
    return;
  }
  chrome.storage.sync.set({ targetOrigin: normalized }, () => {
    input.value = normalized;
    statusEl.textContent = `Saved: ${normalized}`;
  });
});
