const DEFAULT_SETTINGS = {
  autoOpenOnDownload: true
};

chrome.runtime.onInstalled.addListener(async () => {
  const current = await chrome.storage.local.get(DEFAULT_SETTINGS);
  await chrome.storage.local.set({ ...DEFAULT_SETTINGS, ...current });

  if (chrome.sidePanel?.setPanelBehavior) {
    await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  }
});

chrome.downloads.onCreated.addListener(async () => {
  const { autoOpenOnDownload } = await chrome.storage.local.get(DEFAULT_SETTINGS);
  if (!autoOpenOnDownload || !chrome.sidePanel?.open) return;

  try {
    const [activeTab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (activeTab?.windowId !== undefined) {
      await chrome.sidePanel.open({ windowId: activeTab.windowId });
    }
  } catch {
    // Ignore if no active window is available
  }
});