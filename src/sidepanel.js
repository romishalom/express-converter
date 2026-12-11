import { convertFile, getExtension, getSupportedTargets } from "./converter.js";

const fileInput = document.getElementById("file-input");
const dropZone = document.getElementById("drop-zone");
const fileCard = document.getElementById("file-card");
const fileExtTag = document.getElementById("file-ext-tag");
const fileNameEl = document.getElementById("file-name");
const fileSizeEl = document.getElementById("file-size");
const clearFileBtn = document.getElementById("clear-file-btn");
const formatSelect = document.getElementById("format-select");
const convertBtn = document.getElementById("convert-btn");
const statusText = document.getElementById("status-text");
const settingsToggle = document.getElementById("settings-toggle");
const settingsPanel = document.getElementById("settings-panel");
const autoOpenToggle = document.getElementById("auto-open-toggle");

const DEFAULT_SETTINGS = {
  autoOpenOnDownload: true
};

let currentFile = null;

document.addEventListener("DOMContentLoaded", async () => {
  await loadSettings();
  bindEvents();
  updateConvertState();
});

async function loadSettings() {
  if (!chrome?.storage?.local || !autoOpenToggle) return;
  const saved = await chrome.storage.local.get(DEFAULT_SETTINGS);
  autoOpenToggle.checked = Boolean(saved.autoOpenOnDownload);
}

function bindEvents() {
  settingsToggle?.addEventListener("click", () => {
    if (!settingsPanel || !settingsToggle) return;
    const willOpen = settingsPanel.hidden;
    settingsPanel.hidden = !willOpen;
    settingsToggle.setAttribute("aria-expanded", String(willOpen));
  });

  autoOpenToggle?.addEventListener("change", async () => {
    if (!chrome?.storage?.local) return;
    await chrome.storage.local.set({
      autoOpenOnDownload: Boolean(autoOpenToggle.checked)
    });
    setStatus(
      autoOpenToggle.checked
        ? "Auto-open on download enabled."
        : "Auto-open on download disabled."
    );
  });

  fileInput?.addEventListener("change", (event) => {
    const file = event.target.files?.[0];
    if (file) {
      selectFile(file);
    }
    event.target.value = "";
  });

  dropZone?.addEventListener("dragover", (event) => {
    event.preventDefault();
    dropZone.classList.add("drag-over");
  });

  dropZone?.addEventListener("dragleave", (event) => {
    if (!dropZone.contains(event.relatedTarget)) {
      dropZone.classList.remove("drag-over");
    }
  });

  dropZone?.addEventListener("drop", (event) => {
    event.preventDefault();
    dropZone.classList.remove("drag-over");
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      selectFile(file);
    }
  });

  clearFileBtn?.addEventListener("click", () => {
    clearSelectedFile();
  });

  formatSelect?.addEventListener("change", updateConvertState);
  convertBtn?.addEventListener("click", handleConvert);
}

function setStatus(message, isError = false) {
  if (!statusText) return;
  statusText.textContent = message;
  statusText.style.color = isError ? "#b91c1c" : "var(--color-ink-muted-48)";
}

function selectFile(file) {
  currentFile = file;
  const ext = getExtension(file.name);

  if (fileCard && fileExtTag && fileNameEl && fileSizeEl) {
    fileExtTag.textContent = (ext || "FILE").toUpperCase().slice(0, 4);
    fileNameEl.textContent = file.name;
    fileSizeEl.textContent = formatBytes(file.size);
    fileCard.hidden = false;
  }

  populateFormats(ext);
  updateConvertState();
  setStatus(`Ready to convert ${file.name}.`);
}

function clearSelectedFile() {
  currentFile = null;
  if (fileCard) {
    fileCard.hidden = true;
  }
  if (formatSelect) {
    formatSelect.innerHTML = `<option value="">Select a file</option>`;
  }
  updateConvertState();
  setStatus("");
}

function populateFormats(sourceExt) {
  if (!formatSelect) return;
  const targets = getSupportedTargets(sourceExt);
  formatSelect.innerHTML = "";

  if (!targets.length) {
    const option = document.createElement("option");
    option.value = "";
    option.textContent = sourceExt ? `No targets for .${sourceExt}` : "Unsupported file";
    formatSelect.appendChild(option);
    return;
  }

  for (const target of targets) {
    const option = document.createElement("option");
    option.value = target.value;
    option.textContent = target.label;
    formatSelect.appendChild(option);
  }
}

function updateConvertState() {
  if (!convertBtn) return;
  convertBtn.disabled = !(currentFile && formatSelect?.value);
}

async function handleConvert() {
  const targetFormat = formatSelect?.value || "";
  if (!currentFile || !targetFormat) return;

  const originalLabel = convertBtn.textContent;
  convertBtn.disabled = true;
  convertBtn.textContent = "Converting…";
  setStatus("Converting file…");

  let objectUrl = "";
  try {
    const { blob, filename } = await convertFile(currentFile, targetFormat);
    objectUrl = URL.createObjectURL(blob);

    if (chrome?.downloads?.download) {
      await chrome.downloads.download({
        url: objectUrl,
        filename,
        saveAs: false
      });
    } else {
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = filename;
      link.click();
    }

    setStatus(`Saved ${filename}.`);
    convertBtn.textContent = "Done";
    setTimeout(() => {
      convertBtn.textContent = originalLabel;
      updateConvertState();
    }, 1200);
  } catch (err) {
    console.error("Conversion error:", err);
    setStatus(err?.message || "Conversion failed.", true);
    convertBtn.textContent = originalLabel;
    updateConvertState();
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
  const value = bytes / 1024 ** idx;
  return `${idx === 0 ? Math.round(value) : value.toFixed(1)} ${units[idx]}`;
}