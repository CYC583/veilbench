const DEFAULT_URL = 'https://veilbench-hybrid-ai.web.app/';
document.getElementById('open-app').addEventListener('click', () => {
  chrome.storage.sync.get({ targetOrigin: DEFAULT_URL }, ({ targetOrigin }) => {
    chrome.tabs.create({ url: targetOrigin || DEFAULT_URL });
  });
});
