import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import * as pdfjsLib from "pdfjs-dist";
import { Document, Packer, Paragraph, TextRun } from "docx";
import JSZip from "jszip";

if (typeof chrome !== "undefined" && chrome.runtime?.getURL) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL("pdf.worker.min.mjs");
}

const IMAGE_EXTS = new Set(["png", "jpg", "jpeg", "webp", "bmp"]);
const TEXT_EXTS = new Set(["txt", "md", "csv", "json", "log", "xml", "html"]);

export function getExtension(filename = "") {
  const clean = filename.split("?")[0].split("#")[0];
  const parts = clean.toLowerCase().split(".");
  return parts.length > 1 ? parts.pop() : "";
}

export function getSupportedTargets(sourceExt) {
  const ext = (sourceExt || "").toLowerCase();
  const normalized = ext === "jpeg" ? "jpg" : ext;

  if (IMAGE_EXTS.has(ext)) {
    return [
      { value: "png", label: "PNG (Image)" },
      { value: "jpg", label: "JPG (Image)" },
      { value: "webp", label: "WEBP (Image)" },
      { value: "pdf", label: "PDF (Document)" }
    ].filter((opt) => opt.value !== normalized);
  }

  if (ext === "pdf") {
    return [
      { value: "txt", label: "TXT (Plain Text)" },
      { value: "docx", label: "DOCX (Word)" },
      { value: "png", label: "PNG (Page 1)" },
      { value: "jpg", label: "JPG (Page 1)" }
    ];
  }

  if (ext === "docx") {
    return [
      { value: "txt", label: "TXT (Plain Text)" },
      { value: "pdf", label: "PDF (Document)" }
    ];
  }

  if (TEXT_EXTS.has(ext)) {
    const targets = [
      { value: "pdf", label: "PDF (Document)" },
      { value: "docx", label: "DOCX (Word)" }
    ];
    if (ext !== "txt") targets.push({ value: "txt", label: "TXT (Plain Text)" });
    if (ext === "csv") targets.push({ value: "json", label: "JSON (Data)" });
    if (ext === "json") targets.push({ value: "csv", label: "CSV (Spreadsheet)" });
    return targets;
  }

  return [];
}

export async function convertFile(file, targetFormat) {
  if (!file) throw new Error("No file provided.");
  const sourceExt = getExtension(file.name);
  const baseName = file.name.replace(/\.[^/.]+$/, "") || "converted";
  const outFilename = `${baseName}.${targetFormat}`;

  if (IMAGE_EXTS.has(sourceExt)) {
    if (targetFormat === "pdf") {
      const blob = await imageToPdf(file);
      return { blob, filename: outFilename };
    }
    const blob = await convertRasterImage(file, targetFormat);
    return { blob, filename: outFilename };
  }

  if (sourceExt === "pdf") {
    if (targetFormat === "png" || targetFormat === "jpg") {
      const blob = await pdfFirstPageToImage(file, targetFormat);
      return { blob, filename: outFilename };
    }
    const text = await extractTextFromPdf(file);
    if (targetFormat === "txt") {
      return {
        blob: new Blob([text], { type: "text/plain;charset=utf-8" }),
        filename: outFilename
      };
    }
    if (targetFormat === "docx") {
      const blob = await textToDocx(text);
      return { blob, filename: outFilename };
    }
  }

  if (sourceExt === "docx") {
    const text = await extractTextFromDocx(file);
    if (targetFormat === "txt") {
      return {
        blob: new Blob([text], { type: "text/plain;charset=utf-8" }),
        filename: outFilename
      };
    }
    if (targetFormat === "pdf") {
      const blob = await textToPdf(text);
      return { blob, filename: outFilename };
    }
  }

  if (TEXT_EXTS.has(sourceExt)) {
    const rawText = await file.text();

    if (sourceExt === "csv" && targetFormat === "json") {
      return {
        blob: new Blob([csvToJson(rawText)], { type: "application/json;charset=utf-8" }),
        filename: outFilename
      };
    }

    if (sourceExt === "json" && targetFormat === "csv") {
      return {
        blob: new Blob([jsonToCsv(rawText)], { type: "text/csv;charset=utf-8" }),
        filename: outFilename
      };
    }

    if (targetFormat === "txt") {
      return {
        blob: new Blob([rawText], { type: "text/plain;charset=utf-8" }),
        filename: outFilename
      };
    }

    if (targetFormat === "docx") {
      const blob = await textToDocx(rawText);
      return { blob, filename: outFilename };
    }

    if (targetFormat === "pdf") {
      const blob = await textToPdf(rawText);
      return { blob, filename: outFilename };
    }
  }

  throw new Error(`Unsupported conversion: ${sourceExt || "unknown"} → ${targetFormat}`);
}

async function convertRasterImage(file, targetFormat) {
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;

    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("2D canvas context unavailable.");

    if (targetFormat === "jpg") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(bitmap, 0, 0);

    const mimeMap = {
      png: "image/png",
      jpg: "image/jpeg",
      webp: "image/webp"
    };

    return await new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("Failed to encode image."))),
        mimeMap[targetFormat],
        0.92
      );
    });
  } finally {
    bitmap.close();
  }
}

async function imageToPdf(file) {
  const pngBlob = await convertRasterImage(file, "png");
  const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());

  const pdfDoc = await PDFDocument.create();
  const pngImage = await pdfDoc.embedPng(pngBytes);
  const page = pdfDoc.addPage([pngImage.width, pngImage.height]);
  page.drawImage(pngImage, {
    x: 0,
    y: 0,
    width: pngImage.width,
    height: pngImage.height
  });

  const pdfBytes = await pdfDoc.save();
  return new Blob([pdfBytes], { type: "application/pdf" });
}

async function extractTextFromPdf(file) {
  const data = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data });
  const pdf = await loadingTask.promise;
  const pages = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    const line = content.items
      .map((item) => ("str" in item ? item.str : ""))
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    if (line) pages.push(line);
  }

  return pages.join("\n\n") || "(No extractable text found in PDF)";
}

async function pdfFirstPageToImage(file, targetFormat) {
  const data = new Uint8Array(await file.arrayBuffer());
  const pdf = await pdfjsLib.getDocument({ data }).promise;
  const page = await pdf.getPage(1);
  const viewport = page.getViewport({ scale: 1.5 });

  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas context unavailable.");

  if (targetFormat === "jpg") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  await page.render({ canvasContext: ctx, viewport }).promise;

  const mime = targetFormat === "jpg" ? "image/jpeg" : "image/png";
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Failed to render PDF page."))),
      mime,
      0.92
    );
  });
}

async function extractTextFromDocx(file) {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const docXml = await zip.file("word/document.xml")?.async("text");
  if (!docXml) throw new Error("Missing word/document.xml in DOCX.");

  const xmlDoc = new DOMParser().parseFromString(docXml, "application/xml");
  const paragraphs = Array.from(xmlDoc.getElementsByTagNameNS("*", "p"));

  return paragraphs
    .map((p) =>
      Array.from(p.getElementsByTagNameNS("*", "t"))
        .map((t) => t.textContent || "")
        .join("")
    )
    .join("\n");
}

async function textToDocx(text) {
  const lines = String(text ?? "").split(/\r?\n/);
  const doc = new Document({
    sections: [
      {
        children: lines.map(
          (line) =>
            new Paragraph({
              children: [new TextRun(line)]
            })
        )
      }
    ]
  });
  return Packer.toBlob(doc);
}

// StandardFonts.Helvetica uses WinAnsi; replace out-of-range characters so drawText never throws
function toWinAnsiSafe(str) {
  return String(str ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");
}

async function textToPdf(text) {
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontSize = 11;
  const lineHeight = 16;
  const margin = 48;

  let page = pdfDoc.addPage();
  let { width, height } = page.getSize();
  const maxWidth = width - margin * 2;
  let y = height - margin;

  const paragraphs = String(text ?? "").split(/\r?\n/);

  for (const para of paragraphs) {
    const safePara = toWinAnsiSafe(para);
    const words = safePara ? safePara.split(" ") : [""];
    let line = "";

    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) > maxWidth && line) {
        if (y < margin + lineHeight) {
          page = pdfDoc.addPage();
          ({ width, height } = page.getSize());
          y = height - margin;
        }
        page.drawText(line, {
          x: margin,
          y,
          size: fontSize,
          font,
          color: rgb(0.114, 0.114, 0.122)
        });
        y -= lineHeight;
        line = word;
      } else {
        line = candidate;
      }
    }

    if (y < margin + lineHeight) {
      page = pdfDoc.addPage();
      ({ width, height } = page.getSize());
      y = height - margin;
    }
    page.drawText(line, {
      x: margin,
      y,
      size: fontSize,
      font,
      color: rgb(0.114, 0.114, 0.122)
    });
    y -= lineHeight;
  }

  const pdfBytes = await pdfDoc.save();
  return new Blob([pdfBytes], { type: "application/pdf" });
}

function csvToJson(csv) {
  const lines = csv.trim().split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return "[]";
  const headers = splitCsvLine(lines[0]);
  const rows = lines.slice(1).map((line) => {
    const cols = splitCsvLine(line);
    return headers.reduce((acc, key, idx) => {
      acc[key] = cols[idx] ?? "";
      return acc;
    }, {});
  });
  return JSON.stringify(rows, null, 2);
}

function splitCsvLine(line) {
  const result = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function jsonToCsv(jsonStr) {
  const parsed = JSON.parse(jsonStr);
  const rows = Array.isArray(parsed) ? parsed : [parsed];
  if (!rows.length || typeof rows[0] !== "object" || rows[0] === null) {
    throw new Error("JSON must be an object or array of objects to convert to CSV.");
  }
  const headers = Array.from(
    rows.reduce((set, row) => {
      Object.keys(row || {}).forEach((k) => set.add(k));
      return set;
    }, new Set())
  );
  const escapeCell = (val) => {
    const s = String(val ?? "");
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [
    headers.map(escapeCell).join(","),
    ...rows.map((row) => headers.map((h) => escapeCell(row?.[h])).join(","))
  ].join("\n");
}