import { strFromU8, unzipSync } from 'fflate';

const word = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const relationships = 'http://schemas.openxmlformats.org/package/2006/relationships';
const allowedField = /^(PAGE|NUMPAGES|SECTIONPAGES|HYPERLINK)(?:\s|$)/i;
const stories = /^word\/(?:document|header\d*|footer\d*|settings|footnotes|endnotes|comments\w*)\.xml$/;
const complexParts = /^word\/(?:charts\/|embeddings\/|activeX\/|vba|comments|footnotes\.xml|endnotes\.xml)/i;
const customPayload = /^customXml\/item\d+\.xml$/i;
const bibliography = 'http://schemas.openxmlformats.org/officeDocument/2006/bibliography';
const reviewMarkup = ['ins', 'del', 'moveFrom', 'moveTo', 'commentRangeStart', 'sectPrChange'];
const inputLimit = 25 * 1024 * 1024;
const expandedLimit = 100 * 1024 * 1024;
const xmlLimit = 15 * 1024 * 1024;

export function inspectDocx(bytes) {
  const view = new Uint8Array(bytes);
  if (!view.byteLength || view.byteLength > inputLimit) throw new Error('DOCX exceeds the lab size limit.');
  const reasons = new Set();
  const names = new Set();
  let total = 0;
  const xml = unzipSync(view, {
    filter(part) {
      if (names.has(part.name)) throw new Error('Duplicate DOCX package path.');
      names.add(part.name);
      total += part.originalSize;
      if (names.size > 2000 || total > expandedLimit) throw new Error('DOCX exceeds the expanded lab limit.');
      if (complexParts.test(part.name)) reasons.add('Includes review, custom, embedded, or advanced content.');
      const wanted = stories.test(part.name) || customPayload.test(part.name) ||
        part.name.endsWith('.rels') || part.name === '[Content_Types].xml';
      if (wanted && part.originalSize > xmlLimit) throw new Error('DOCX metadata exceeds the lab inspection limit.');
      return wanted;
    },
  });
  if (!xml['word/document.xml'] || !xml['[Content_Types].xml']) throw new Error('This package is not a supported DOCX document.');
  let allowPreview = true;
  for (const [path, content] of Object.entries(xml)) {
    const text = strFromU8(content);
    if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw new Error('Unsupported declaration in document metadata.');
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.querySelector('parsererror')) throw new Error('Invalid DOCX metadata.');
    if (customPayload.test(path)) {
      const element = doc.documentElement;
      // The untouched default Word bibliography shell carries no sources.
      if (element.namespaceURI !== bibliography || element.localName !== 'Sources' ||
          element.childElementCount > 0 || element.textContent.trim()) {
        reasons.add('Contains a bibliography or custom XML outside the candidate set.');
      }
    }
    const tags = (name) => [...doc.getElementsByTagNameNS(word, name)];
    if (path.endsWith('.rels')) {
      for (const relationship of doc.getElementsByTagNameNS(relationships, 'Relationship')) {
        const type = relationship.getAttribute('Type') ?? '';
        if (relationship.getAttribute('TargetMode') === 'External' && !type.endsWith('/hyperlink')) {
          reasons.add('Contains an externally linked resource.');
          allowPreview = false;
        }
      }
    }
    if (!stories.test(path)) continue;
    if (reviewMarkup.some(tag => tags(tag).length)) reasons.add('Contains existing tracked changes or comments.');
    if (tags('sdt').length || tags('documentProtection').some(node => !/^(?:0|false|off)$/i.test(node.getAttributeNS(word, 'enforcement') ?? '1'))) {
      reasons.add('Contains content controls or document protection.');
    }
    if (tags('sectPr').length > 1) reasons.add('Contains multiple document sections.');
    if (tags('fldSimple').some(node => !allowedField.test((node.getAttributeNS(word, 'instr') ?? '').trim())) ||
      tags('instrText').some(node => !allowedField.test(node.textContent.trim()))) reasons.add('Contains a field outside the MVP candidate set.');
  }
  return { editable: reasons.size === 0, allowPreview, reasons: [...reasons] };
}
