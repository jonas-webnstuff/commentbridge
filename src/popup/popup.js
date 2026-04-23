import { buildClipboardText, toPayload } from "../adapters/destinations.js";

const expandBeforeExtractEl = document.getElementById("expandBeforeExtract");
const extractBtn = document.getElementById("extractBtn");
const copyBtn = document.getElementById("copyBtn");
const jsonBtn = document.getElementById("jsonBtn");
const csvBtn = document.getElementById("csvBtn");
const helpBtn = document.getElementById("helpBtn");
const statusEl = document.getElementById("status");
const previewEl = document.getElementById("preview");
const versionTextEl = document.getElementById("versionText");

let currentPayload = null;
let config = { expandBeforeExtract: true };

function setStatus(text, isError = false) {
  statusEl.textContent = text;
  statusEl.style.color = isError ? "#b42318" : "#10283a";
}

function getActiveTab() {
  return chrome.tabs.query({ active: true, currentWindow: true }).then((tabs) => tabs[0]);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function storageGet(area, keys) {
  return new Promise((resolve) => {
    area.get(keys, (result) => resolve(result));
  });
}

async function requestExtraction(tabId, expandBeforeExtract) {
  const send = () =>
    chrome.tabs.sendMessage(tabId, {
      type: "COMMENTBRIDGE_EXTRACT",
      expandBeforeExtract
    });

  try {
    return await send();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error || "");
    const missingReceiver =
      message.includes("Receiving end does not exist") ||
      message.includes("Could not establish connection") ||
      message.includes("No tab with id");

    if (!missingReceiver) {
      throw error;
    }

    await chrome.scripting.executeScript({
      target: { tabId },
      files: ["src/content/extract-comments.js"]
    });

    await sleep(120);

    try {
      return await send();
    } catch {
      await sleep(200);
      return send();
    }
  }
}

function triggerJsonDownload(payload) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);

  chrome.downloads.download(
    {
      url,
      filename: `commentbridge-${Date.now()}.json`,
      saveAs: true
    },
    () => {
      URL.revokeObjectURL(url);
    }
  );
}

function triggerDownload(content, mimeType, extension) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);

  chrome.downloads.download(
    {
      url,
      filename: `commentbridge-${Date.now()}.${extension}`,
      saveAs: true
    },
    () => {
      URL.revokeObjectURL(url);
    }
  );
}

function escapeCsvValue(value) {
  const text = value == null ? "" : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

function buildCsvText(payload) {
  const headers = [
    "id",
    "authorName",
    "text",
    "publishedAt",
    "likeCount",
    "replyToCommentId",
    "permalink",
    "postUrl",
    "platform"
  ];

  const rows = payload.comments.map((comment) =>
    [
      comment.id,
      comment.authorName,
      comment.text,
      comment.publishedAt,
      comment.likeCount,
      comment.replyToCommentId,
      comment.permalink,
      payload.source?.postUrl,
      payload.source?.platform
    ]
      .map(escapeCsvValue)
      .join(",")
  );

  return [headers.join(","), ...rows].join("\n");
}

async function saveConfig() {
  config.expandBeforeExtract = Boolean(expandBeforeExtractEl.checked);
  await chrome.storage.sync.set({ config });
}

async function copyCurrentPayloadToClipboard() {
  if (!currentPayload) {
    setStatus("No extracted payload to copy.", true);
    return;
  }

  const clipboardText = buildClipboardText(currentPayload);
  if (!clipboardText) {
    setStatus("Nothing to copy.", true);
    return;
  }

  await navigator.clipboard.writeText(clipboardText);
  setStatus(`Copied ${clipboardText.length} characters to clipboard.`);
}

function exportCurrentPayloadAsJson() {
  if (!currentPayload) {
    setStatus("No extracted payload to export.", true);
    return;
  }

  triggerJsonDownload(currentPayload);
  setStatus("Downloaded JSON export.");
}

function exportCurrentPayloadAsCsv() {
  if (!currentPayload) {
    setStatus("No extracted payload to export.", true);
    return;
  }

  triggerDownload(buildCsvText(currentPayload), "text/csv;charset=utf-8", "csv");
  setStatus("Downloaded CSV export.");
}

async function extractFromTab() {
  setStatus("Extracting comments...");
  const tab = await getActiveTab();

  if (!tab || !tab.id) {
    setStatus("No active tab found.", true);
    return;
  }

  const response = await requestExtraction(tab.id, Boolean(expandBeforeExtractEl.checked));

  if (!response || !response.ok) {
    setStatus(response?.error || "Extraction failed.", true);
    return;
  }

  currentPayload = toPayload({
    sourceUrl: response.sourceUrl,
    comments: response.comments,
    platform: "facebook"
  });

  previewEl.textContent = JSON.stringify(currentPayload, null, 2);
  const hasComments = currentPayload.comments.length > 0;
  copyBtn.disabled = !hasComments;
  jsonBtn.disabled = !hasComments;
  csvBtn.disabled = !hasComments;

  const expandedText =
    typeof response.expandedCount === "number" ? ` Expanded ${response.expandedCount} item(s).` : "";
  setStatus(`Extracted ${currentPayload.comments.length} comment(s).${expandedText}`);
}

async function loadConfig() {
  const result = await storageGet(chrome.storage.sync, ["config"]);
  config = {
    expandBeforeExtract: result.config?.expandBeforeExtract !== false
  };
  expandBeforeExtractEl.checked = config.expandBeforeExtract;
  versionTextEl.textContent = `v${chrome.runtime.getManifest().version}`;
}

expandBeforeExtractEl.addEventListener("change", () => {
  saveConfig().catch((error) => {
    setStatus(error instanceof Error ? error.message : "Failed to save settings.", true);
  });
});

extractBtn.addEventListener("click", () => {
  extractFromTab().catch((error) => {
    setStatus(error instanceof Error ? error.message : "Extraction failed.", true);
  });
});

copyBtn.addEventListener("click", () => {
  copyCurrentPayloadToClipboard().catch((error) => {
    setStatus(error instanceof Error ? error.message : "Clipboard copy failed.", true);
  });
});

jsonBtn.addEventListener("click", () => {
  try {
    exportCurrentPayloadAsJson();
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "JSON export failed.", true);
  }
});

csvBtn.addEventListener("click", () => {
  try {
    exportCurrentPayloadAsCsv();
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "CSV export failed.", true);
  }
});

helpBtn.addEventListener("click", () => {
  chrome.tabs.create({ url: chrome.runtime.getURL("src/popup/help.html") });
});

loadConfig().catch((error) => {
  setStatus(error instanceof Error ? error.message : "Failed to load config.", true);
});
