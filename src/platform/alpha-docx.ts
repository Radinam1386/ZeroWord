import { WorkspaceError } from '../storage/model';
import { parseXml, readDocx } from './files';

const word = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const bibliography = 'http://schemas.openxmlformats.org/officeDocument/2006/bibliography';
const knownPart = /^(?:\[Content_Types\]\.xml|_rels\/\.rels|docProps\/(?:app\.xml|core\.xml|thumbnail\.jpeg)|customXml\/(?:item1\.xml|itemProps1\.xml|_rels\/item1\.xml\.rels)|word\/(?:(?:document|settings|styles(?:WithEffects)?|fontTable|numbering|webSettings|header\d*|footer\d*)\.xml|_rels\/(?:document|header\d*|footer\d*)\.xml\.rels|theme\/theme1\.xml|media\/[^/]+\.(?:png|jpe?g|gif)))$/i;
const unsupportedMarkup = [
  'ins', 'del', 'moveFrom', 'moveTo', 'commentRangeStart', 'commentReference', 'sectPrChange',
  'rPrChange', 'pPrChange', 'tblPrChange', 'trPrChange', 'tcPrChange', 'trackRevisions',
  'sdt', 'altChunk', 'object', 'control', 'pict', 'txbxContent',
];
const allowedField = /^(PAGE|NUMPAGES|SECTIONPAGES|HYPERLINK)(?:\s|$)/i;
const internalImage = 'http://schemas.openxmlformats.org/drawingml/2006/picture';

export function inspectAlphaDocx(bytes: ArrayBuffer) {
  const { zip, document, target } = readDocx(bytes);
  if (target !== 'word/document.xml' || document.namespaceURI !== word) throw new WorkspaceError('unsupported-docx');

  let defaultPageRegions = true;
  for (const [path, entry] of Object.entries(zip)) {
    if (path.endsWith('/') && !entry.length) continue;
    if (!knownPart.test(path)) throw new WorkspaceError('unsupported-docx');
    if (path === 'customXml/item1.xml') {
      const root = parseXml(entry);
      if (root.namespaceURI !== bibliography || root.localName !== 'Sources' ||
          root.childElementCount || root.textContent?.trim()) throw new WorkspaceError('unsupported-docx');
    }
    if (path.endsWith('.rels')) {
      const root = parseXml(entry);
      for (const rel of root.children) {
        if (rel.getAttribute('TargetMode') === 'External') {
          const type = rel.getAttribute('Type') ?? '';
          const targetUrl = rel.getAttribute('Target') ?? '';
          if (!type.endsWith('/hyperlink') || !/^(?:https?:\/\/|mailto:)/i.test(targetUrl)) {
            throw new WorkspaceError('unsupported-docx');
          }
        }
      }
    }
    if (!/^word\/(?:document|header\d*|footer\d*|settings)\.xml$/.test(path)) continue;
    const root = path === target ? document : parseXml(entry);
    const tags = (name: string) => Array.from(root.getElementsByTagNameNS(word, name));
    if (['titlePg', 'evenAndOddHeaders'].some(name => tags(name).some(item =>
      !/^(?:0|false|off)$/i.test(item.getAttributeNS(word, 'val') ?? '1'))) ||
      [...tags('headerReference'), ...tags('footerReference')].some(item => item.getAttributeNS(word, 'type') !== 'default')) {
      defaultPageRegions = false;
    }
    if (unsupportedMarkup.some(name => tags(name).length) || tags('sectPr').length > 1 ||
        tags('documentProtection').some(item => !/^(?:0|false|off)$/i.test(item.getAttributeNS(word, 'enforcement') ?? '1')) ||
        tags('fldSimple').some(item => !allowedField.test((item.getAttributeNS(word, 'instr') ?? '').trim())) ||
        tags('instrText').some(item => !allowedField.test((item.textContent ?? '').trim())) ||
        root.getElementsByTagNameNS('*', 'AlternateContent').length ||
        root.getElementsByTagNameNS('*', 'oMath').length ||
        tags('drawing').some(item => !item.getElementsByTagNameNS(internalImage, 'pic').length)) {
      throw new WorkspaceError('unsupported-docx');
    }
  }
  return { defaultPageRegions };
}
