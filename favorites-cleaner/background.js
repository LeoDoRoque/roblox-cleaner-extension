// Clicking the icon toggles the panel. Outside Roblox, opens roblox.com with the panel open.
const KEY = "favoritos";

chrome.action.onClicked.addListener(async (tab) => {
  if (tab && tab.url && tab.url.startsWith("https://www.roblox.com/")) {
    try {
      await chrome.tabs.sendMessage(tab.id, { type: "RFC_TOGGLE_PANEL" });
    } catch (_) {
      chrome.tabs.reload(tab.id); // tab was opened before the extension was installed
    }
    return;
  }
  await chrome.tabs.create({ url: `https://www.roblox.com/home#rfc-open-${KEY}` });
});
