import { convertFile, getExtension, getSupportedTargets } from "./converter.js";

const fileInput = document.getElementById("file-input");
const dropZone = document.getElementById("drop-zone");
const fileListEl = document.getElementById("file-list");
const refreshBtn = document.getElementById("refresh-btn");
const formatSelect = document.getElementById("format-select");
const convertBtn = document.getElementById("convert-btn");

const statusEl = document.createElement("p");
statusEl.className = "file-meta";
statusEl.style.marginTop = "4px";
statusEl.setAttribute("role", "status");
document.querySelector(".action-footer")?.insertAdjacentElement("beforebegin", statusEl);

let activeSelection = null;
let recentDownloads = [];

document.addEventListener("DOMContentLoaded", () => {
  bindEvents();
  loadRecentDownloads();
});

function setStatus(text, isError = false) {
  statusEl.textContent = text;
  statusEl.style.color = isError ? "#b91c1c" : "var(--color-ink-muted-48)";
}

function bindEvents() {
  refreshBtn?.addEventListener("click", () => {
    setStatus("Refreshing downloads…");
    loadRecentDownloads();
  });

  fileInput?.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (file) selectLocalFile(file);
  });

  dropZone?.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropZone.style.borderColor = "var(--color-primary)";
  });

  dropZone?.addEventListener("dragleave", () => {
    dropZone.style.borderColor = "";
  });

  dropZone?.addEventListener("drop", (e) => {
    e.preventDefault();
    dropZone.style.borderColor = "";
    const file = e.dataTransfer?.files?.[0];
    if (file) selectLocalFile(file);
  });

  convertBtn?.addEventListener("click", handleConvert);
}

async function loadRecentDownloads() {
  if (!chrome?.downloads?.search) {
    renderEmptyState("Downloads API unavailable. Drop or browse a file above.");
    setStatus("");
    return;
  }

  try {
    const items = await chrome.downloads.search({
      orderBy: ["-startTime"],
      limit: 10,
      state: "complete",
      exists: true
    });

    recentDownloads = items
      .filter((item) => item.filename)
      .map((item) => {
        const name = item.filename.split(/[/\\]/).pop() || "download";
        return {
          type: "download",
          id: item.id,
          name,
          fullPath: item.filename,
          url: item.finalUrl || item.url || "",
          fileSize: item.fileSize,
          startTime: item.startTime,
          ext: getExtension(name)
        };
      });

    renderDownloadList();

    if (recentDownloads.length > 0 && !activeSelection) {
      selectDownloadItem(recentDownloads[0]);
    } else if (recentDownloads.length === 0 && !activeSelection) {
      updateFormatDropdown("");
    }
    setStatus("");
  } catch (err) {
    console.error("Failed to query downloads:", err);
    renderEmptyState("Could not read downloads. Drop or browse a file above.");
    setStatus(err.message || "Failed to load downloads.", true);
  }
}

function renderDownloadList() {
  fileListEl.innerHTML = "";

  if (recentDownloads.length === 0) {
    renderEmptyState("No recent downloads found. Drop or browse a file above.");
    return;
  }

  recentDownloads.forEach((item) => {
    const isSelected =
      activeSelection?.type === "download" && activeSelection.id === item.id;

    const row = document.createElement("div");
    row.className = `file-item${isSelected ? " selected" : ""}`;
    row.setAttribute("role", "option");
    row.setAttribute("aria-selected", String(isSelected));
    row.tabIndex = 0;

    const extLabel = (item.ext || "FILE").toUpperCase().slice(0, 4);
    const metaText = `${formatBytes(item.fileSize)} · ${formatRelativeTime(item.startTime)}`;

    row.innerHTML = `
      <span class="file-ext">${escapeHtml(extLabel)}</span>
      <div class="file-details">
        <p class="file-name">${escapeHtml(item.name)}</p>
        <span class="file-meta">${escapeHtml(metaText)}</span>
      </div>
      <span class="selection-indicator" aria-hidden="true"></span>
    `;

    row.addEventListener("click", () => selectDownloadItem(item));
    row.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        selectDownloadItem(item);
      }
    });

    fileListEl.appendChild(row);
  });
}

function renderEmptyState(message) {
  fileListEl.innerHTML = `<p class="file-meta" style="padding: 12px 4px;">${escapeHtml(message)}</p>`;
}

function selectDownloadItem(item) {
  activeSelection = item;
  renderDownloadList();
  updateFormatDropdown(item.ext);
  updateDropZoneLabel(null);
  setStatus("");
}

function selectLocalFile(file) {
  activeSelection = {
    type: "local",
    file,
    name: file.name,
    ext: getExtension(file.name)
  };
  renderDownloadList();
  updateFormatDropdown(activeSelection.ext);
  updateDropZoneLabel(file.name);
  setStatus(`Ready: ${file.name}`);
}

function updateDropZoneLabel(filename) {
  const titleEl = dropZone?.querySelector(".drop-title");
  if (!titleEl) return;
  if (filename) {
    titleEl.innerHTML = `Selected: <span class="text-link">${escapeHtml(filename)}</span>`;
  } else {
    titleEl.innerHTML = `Drop a file or <span class="text-link">browse</span>`;
  }
}

function updateFormatDropdown(sourceExt) {
  const targets = getSupportedTargets(sourceExt);
  formatSelect.innerHTML = "";

  if (!targets.length) {
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = sourceExt ? `No targets for .${sourceExt}` : "Select a file";
    formatSelect.appendChild(opt);
    convertBtn.disabled = true;
    convertBtn.style.opacity = "0.5";
    return;
  }

  for (const t of targets) {
    const opt = document.createElement("option");
    opt.value = t.value;
    opt.textContent = t.label;
    formatSelect.appendChild(opt);
  }

  convertBtn.disabled = false;
  convertBtn.style.opacity = "1";
}

async function resolveFileForConversion(selection) {
  if (selection.type === "local") {
    return selection.file;
  }

  if (selection.url && /^https?:|^blob:|^data:/i.test(selection.url)) {
    const response = await fetch(selection.url);
    if (!response.ok) {
      throw new Error(`Could not fetch source file (HTTP ${response.status}). Drop or browse the file instead.`);
    }
    const blob = await response.blob();
    return new File([blob], selection.name, { type: blob.type || "application/octet-stream" });
  }

  throw new Error("Local download requires direct selection. Drop or browse the file above.");
}

async function handleConvert() {
  const targetFormat = formatSelect.value;
  if (!activeSelection || !targetFormat) {
    setStatus("Select a file and target format first.", true);
    return;
  }

  const originalLabel = convertBtn.textContent;
  convertBtn.disabled = true;
  convertBtn.textContent = "Converting…";
  setStatus("Converting file…");

  let objectUrl = "";
  try {
    const sourceFile = await resolveFileForConversion(activeSelection);
    const { blob, filename } = await convertFile(sourceFile, targetFormat);

    objectUrl = URL.createObjectURL(blob);

    if (chrome?.downloads?.download) {
      await chrome.downloads.download({
        url: objectUrl,
        filename,
        saveAs: false
      });
    } else {
      const a = document.createElement("a");
      a.href = objectUrl;
      a.download = filename;
      a.click();
    }

    setStatus(`Saved ${filename}`);
    convertBtn.textContent = "Done";
    setTimeout(() => {
      convertBtn.textContent = originalLabel;
      convertBtn.disabled = false;
      loadRecentDownloads();
    }, 1200);
  } catch (err) {
    console.error("Conversion error:", err);
    setStatus(err?.message || "Conversion failed.", true);
    convertBtn.textContent = originalLabel;
    convertBtn.disabled = false;
  } finally {
    if (objectUrl) {
      setTimeout(() => URL.revokeObjectURL(objectUrl), 15000);
    }
  }
}

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return "File";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / 1024 ** idx;
  return `${idx === 0 ? Math.round(val) : val.toFixed(1)} ${units[idx]}`;
}

function formatRelativeTime(isoString) {
  if (!isoString) return "Recently";
  const diffSec = Math.max(1, Math.floor((Date.now() - new Date(isoString).getTime()) / 1000));
  if (diffSec < 60) return "Just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function escapeHtml(str) {
  return String(str ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[ch]));
}