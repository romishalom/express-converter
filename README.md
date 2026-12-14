# Express Converter

A lightweight, privacy-first Chrome Extension (Manifest V3) that lives in Chrome's persistent **Side Panel**, allowing you to quickly convert downloaded or local files between popular formats directly in your browser—with zero external servers or cloud uploads.

## Features

* **Persistent Side Panel UI:** Stays open alongside your active tabs so you can drag, drop, or browse files without the UI closing when focus shifts.
* **100% Local Processing:** All conversions happen client-side using Web APIs and standard JavaScript libraries. Your files never leave your machine.
* **Auto-Open on Download:** Automatically opens the side panel when a new download starts (toggleable anytime in **Settings**).
* **Minimalist Design:** Built with a clean, low-chrome interface inspired by Apple's gallery-first design system (`#ffffff` / `#f5f5f7` surfaces, `#0066cc` Action Blue accents, and SF Pro typography).

## Installation

### Option 1: Install from GitHub Releases (Recommended)

You can install Express Converter directly using the pre-packaged `.crx` release file without building the project yourself:

1. Go to the [**Releases**](https://github.com/your-username/express-converter/releases) page and download the latest `express-converter.crx` file.
2. Open Chrome and navigate to `chrome://extensions`.
3. Enable **Developer mode** using the toggle in the top-right corner.
4. Drag and drop the downloaded `.crx` file directly onto the `chrome://extensions` page.
5. Click **Add extension** when prompted by Chrome.
6. Pin **Express Converter** to your Chrome toolbar and click its icon to open the side panel.

> **Note:** Because this `.crx` is distributed outside the Chrome Web Store, Chrome requires **Developer mode** to be enabled on `chrome://extensions` when dragging and dropping the package.

### Option 2: Build from Source

If you want to modify the extension or build it locally:

#### Prerequisites
* [Node.js](https://nodejs.org/) (v18+ recommended)
* Google Chrome (v114+ for Side Panel API support)

#### Build Steps
1. **Clone the repository:**
   ```bash
   git clone https://github.com/your-username/express-converter.git
   cd express-converter
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Build the extension:**
   ```bash
   npm run build
   ```
   This compiles the bundled extension into the `dist/` directory.

4. **Load into Chrome:**
   * Open `chrome://extensions` and enable **Developer mode**.
   * Click **Load unpacked** and select the generated `dist/` folder.

## Usage

1. Click the **Express Converter** icon in your toolbar (or start a download with **Auto-open on download** enabled).
2. Drag and drop a file onto the drop zone—or click **browse** to select a file from your computer.
3. Choose your desired output format from the **Convert to** dropdown.
4. Click **Convert Now**. The converted file will automatically save to your default Downloads folder.

## Supported Conversions

| Source Type | Input Formats | Output Formats |
| :--- | :--- | :--- |
| **Images** | `.png`, `.jpg`, `.jpeg`, `.webp`, `.bmp` | `PNG`, `JPG`, `WEBP`, `PDF` |
| **PDF Documents** | `.pdf` | `TXT`, `DOCX`, `PNG` (Page 1), `JPG` (Page 1) |
| **Word Documents** | `.docx` | `TXT`, `PDF` |
| **Text & Code** | `.txt`, `.md`, `.log`, `.xml`, `.html` | `PDF`, `DOCX`, `TXT` |
| **Structured Data** | `.csv`, `.json` | `JSON` (from CSV), `CSV` (from JSON), `PDF`, `DOCX`, `TXT` |

## Tech Stack

* **Chrome Extensions Manifest V3** (`sidePanel`, `downloads`, `storage`)
* **Vite** + `vite-plugin-static-copy` for bundling
* [**pdf-lib**](https://pdf-lib.js.org/) — PDF creation and image embedding
* [**PDF.js (`pdfjs-dist`)**](https://mozilla.github.io/pdf.js/) — PDF text extraction and page rendering
* [**docx**](https://docx.js.org/) — `.docx` document generation
* [**JSZip**](https://stuk.github.io/jszip/) — `.docx` archive and XML parsing

## Project Structure

```text
express-converter/
├── manifest.json        # Chrome Manifest V3 configuration
├── background.js        # Service worker handling side panel behavior & download triggers
├── sidepanel.html       # Side panel markup
├── style.css            # Design system tokens and component styles
├── package.json         # Dependencies and build scripts
├── vite.config.js       # Vite bundler & static asset copy config
└── src/
    ├── sidepanel.js     # UI state, drag-and-drop, settings, and download triggers
    └── converter.js     # Client-side file conversion engine
└── icons/...            # The extension's icons
    
```

## License

MIT