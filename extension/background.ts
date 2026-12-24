// Opening from the toolbar button is what gives the extension access to this one tab, and only this tab.
chrome.action.onClicked.addListener((tab) => {
  if (tab.id === undefined) return;
  void chrome.sidePanel.open({ tabId: tab.id });
  // An already open panel needs telling that the button was pressed again on a new page.
  chrome.runtime.sendMessage({ recheck: tab.id }).catch(() => {});
});
