import React, { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { DocxEditor, useOpenFailure } from '@docx-editor.dev/react';
import { createFontSource } from '@docx-editor.dev/core/editor';
import { inspectDocx } from './docx-preflight.mjs';
import { prepareFixedSheets } from './print-sheets.mjs';
import { connectPreviewControls } from './preview-controls.mjs';
import '@docx-editor.dev/core/styles/editor.css';

const fileInput = document.querySelector('#file');
const sampleButton = document.querySelector('#sample');
const exportButton = document.querySelector('#export');
const printButton = document.querySelector('#print');
const originalButton = document.querySelector('#original');
const status = document.querySelector('#status');
const root = createRoot(document.querySelector('#editor'));
const printPages = document.querySelector('#print-pages');
const pageRules = document.createElement('style');
document.head.append(pageRules);
const mime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

let handle;
let editor;
let name;
let generation = 0;
let changeCount = 0;
let loadingFonts;
let originalBytes;
let compatibility;
let disconnectControls = () => {};
const fontErrors = [];

function showStatus(state, message) {
  status.dataset.state = state;
  status.value = message;
}

function OpenFailureStatus({ id }) {
  const { failure, message } = useOpenFailure();
  useEffect(() => {
    if (failure && id === generation) {
      showStatus('error', message ?? 'Could not open this DOCX.');
    }
  }, [failure, id, message]);
  return null;
}

async function sampleBytes() {
  const response = await fetch('/fixtures/handover-fa-en.docx');
  if (!response.ok) throw new Error('Sample could not be loaded.');
  return response.arrayBuffer();
}

async function localFonts() {
  const response = await fetch('/fonts/Vazirmatn-Regular.ttf');
  if (!response.ok) throw new Error('Local font could not be loaded.');
  const bytes = new Uint8Array(await response.arrayBuffer());
  const font = createFontSource(bytes, { family: 'Vazirmatn', weight: 400, style: 'normal' });
  if ('failure' in font) throw new Error('Local font was rejected: ' + font.failure.reason);
  return { sources: [font.source] };
}

async function openDocument(readBytes, fileName) {
  const id = ++generation;
  const started = performance.now();
  disconnectControls();
  disconnectControls = () => {};
  name = fileName.replace(/\.docx$/i, '');
  editor = null;
  handle = null;
  changeCount = 0;
  originalBytes = undefined;
  compatibility = undefined;
  root.render(null);
  fontErrors.length = 0;
  exportButton.disabled = true;
  printButton.disabled = true;
  originalButton.disabled = true;
  showStatus('loading', 'Opening DOCX…');
  try {
    loadingFonts ??= localFonts().catch((error) => {
      loadingFonts = undefined;
      throw error;
    });
    const [bytes, fonts] = await Promise.all([readBytes(), loadingFonts]);
    if (id !== generation) return;
    originalBytes = bytes;
    originalButton.disabled = false;
    compatibility = inspectDocx(bytes);
    if (!compatibility.allowPreview) {
      root.render(null);
      showStatus('blocked', compatibility.reasons.join(' ') + ' Use the original.');
      return;
    }
    root.render(
      <DocxEditor
        key={id}
        ref={(ref) => { if (id === generation) handle = ref; }}
        document={bytes}
        fonts={fonts}
        mode={compatibility.editable ? 'edit' : 'view'}
        chrome={false}
        onReady={(readyEditor) => {
          if (id !== generation) return;
          editor = readyEditor;
          status.dataset.readyMs = String(Math.round(performance.now() - started));
          if (compatibility.editable) {
            showStatus('ready', 'DOCX ready.');
            exportButton.disabled = false;
            printButton.disabled = false;
            disconnectControls = connectPreviewControls(readyEditor, () => handle?.focus(), showStatus);
          } else {
            showStatus('readonly', 'Read-only. ' + compatibility.reasons.join(' '));
          }
        }}
        openFailure={false}
        onFontError={(error) => {
          if (id === generation) fontErrors.push(error.reason ?? String(error));
        }}
        onChange={() => { if (id === generation) changeCount++; }}
      >
        <OpenFailureStatus id={id} />
      </DocxEditor>,
    );
  } catch (error) {
    if (id !== generation) return;
    console.error(error);
    showStatus('error', error.message);
  }
}

fileInput.addEventListener('change', () => {
  const file = fileInput.files[0];
  if (file) void openDocument(() => file.arrayBuffer(), file.name);
  fileInput.value = '';
});
sampleButton.addEventListener('click', () => {
  void openDocument(sampleBytes, 'handover-fa-en.docx');
});

function download(bytes, fileName) {
  const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

originalButton.addEventListener('click', () => {
  if (originalBytes) download(originalBytes, name + '-original.docx');
});

exportButton.addEventListener('click', async () => {
  exportButton.disabled = true;
  fileInput.disabled = true;
  sampleButton.disabled = true;
  try {
    const bytes = await handle.save();
    if (!bytes?.byteLength) throw new Error('Empty DOCX export.');
    if (!inspectDocx(bytes).editable) throw new Error('Export failed compatibility checks.');
    download(bytes, name + '-edited.docx');
    showStatus('ready', 'DOCX download requested.');
  } catch (error) {
    console.error(error);
    showStatus('ready', 'Export failed. You can try again.');
  } finally {
    exportButton.disabled = false;
    fileInput.disabled = false;
    sampleButton.disabled = false;
  }
});

async function preparePrint() {
  await document.fonts.ready;
  const pages = Array.from(document.querySelectorAll('#editor .docx-page[data-page-index]'));
  const pageSetup = editor?.getPageSetup();
  if (!compatibility?.editable || !pageSetup || pages.length !== editor.getTotalPages() ||
      pages.some(page => !page.querySelector('[data-paragraph-id], img'))) {
    throw new Error('All pages must be rendered before this browser print can be tested.');
  }
  const width = pageSetup.pageWidthTwips / 20;
  const height = pageSetup.pageHeightTwips / 20;
  if (new URLSearchParams(location.search).get('print') !== 'baseline') {
    for (const image of pages.flatMap(page => Array.from(page.querySelectorAll('img')))) {
      await image.decode();
    }
    return prepareFixedSheets(printPages, pageRules, pages, { width, height });
  }
  pageRules.textContent = `@page { size: ${width}pt ${height}pt; margin: 0; }
    @media print { #print-pages > .docx-page { width: ${width}pt !important; height: ${height}pt !important; } }`;
  printPages.replaceChildren(...pages.map(page => page.cloneNode(true)));
  return { pages: pages.length, width, height };
}

printButton.addEventListener('click', async () => {
  try {
    await preparePrint();
    window.print();
  } catch (error) {
    showStatus('ready', error.message);
  }
});

// Lab-only hooks for locating a text range and recording real editor changes.
window.phaseZero = {
  get editor() { return editor; },
  get changeCount() { return changeCount; },
  get fontErrors() { return [...fontErrors]; },
  focus() { handle.focus(); },
  save() { return handle.save(); },
  getOriginal() { return originalBytes.slice(); },
  preparePrint,
  storageModule() { return import('./storage-lab.mjs'); },
};

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch((error) => console.error(error));
}
