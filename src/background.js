chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.sync.get(["config"], (result) => {
    if (result.config) {
      return;
    }

    chrome.storage.sync.set({
      config: {
        expandBeforeExtract: true
      }
    });
  });
});
