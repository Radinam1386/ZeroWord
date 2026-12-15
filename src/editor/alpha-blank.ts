import { blankDocumentBytes } from '@docx-editor.dev/core/editor';
import { strToU8, zipSync } from 'fflate';
import { inspectAlphaDocx } from '../platform/alpha-docx';
import { readDocx } from '../platform/files';
import type { Preferences } from '../storage/model';

export const paperSizes = { A3: [16838, 23811], A4: [11906, 16838], A5: [8391, 11906], Letter: [12240, 15840], Legal: [12240, 20160] } as const;

export function newAlphaDocument(preferences: Preferences) {
  const { documentLanguage, documentDirection, pageSize } = preferences;
  const direction = documentDirection === 'auto' ? documentLanguage === 'fa' ? 'rtl' : 'ltr' : documentDirection;
  const blank = blankDocumentBytes({ direction, bidiLanguage: documentLanguage === 'fa' ? 'fa-IR' : undefined });
  const { zip, document, target } = readDocx(blank.slice().buffer);
  const ns = document.namespaceURI;
  const paper = document.getElementsByTagNameNS(ns, 'pgSz')[0];
  if (!paper) throw new Error('Missing blank document page size.');
  const [width, height] = paperSizes[pageSize];
  paper.setAttributeNS(ns, 'w:w', String(width));
  paper.setAttributeNS(ns, 'w:h', String(height));
  zip[target] = strToU8(new XMLSerializer().serializeToString(document));
  const bytes = zipSync(zip).slice().buffer;
  inspectAlphaDocx(bytes);
  return bytes;
}
