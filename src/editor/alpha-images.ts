import type { Editor, SelectedImageState, SupportedImageMime } from '@docx-editor.dev/core';

export const imageAccept = 'image/png,image/jpeg,image/gif';
const emuPerPoint = 12700;
export const pointsToEmu = (value: number) => Math.round(value * emuPerPoint);
export const emuToPoints = (value: number) => Number((value / emuPerPoint).toFixed(2));

export async function readAlphaImage(file: File) {
  if (!file.size || file.size > 10 * 1024 * 1024) return null;
  const data = new Uint8Array(await file.arrayBuffer());
  const mime: SupportedImageMime | null = data[0] === 137 && data[1] === 80 && data[2] === 78 && data[3] === 71 ? 'image/png'
    : data[0] === 255 && data[1] === 216 && data[2] === 255 ? 'image/jpeg'
      : data[0] === 71 && data[1] === 73 && data[2] === 70 ? 'image/gif' : null;
  if (!mime) return null;
  const bitmap = await createImageBitmap(new Blob([data], { type: mime }));
  try { return { data, mime, widthPoints: bitmap.width * .75, heightPoints: bitmap.height * .75 }; }
  finally { bitmap.close(); }
}

export function selectedPictureAnchor(engine: Editor) {
  // The pinned Alpha engine publishes the model position for object selections.
  const picture = engine.getSelectedImage() as (SelectedImageState & { anchorParagraphId?: string; anchorOffset?: number }) | null;
  if (!picture?.anchorParagraphId || picture.anchorOffset === undefined) return null;
  return { blockId: picture.anchorParagraphId, offset: picture.anchorOffset };
}

export function maximumPictureExtent(engine: Editor) {
  const setup = engine.getPageSetup();
  if (!setup) return { width: 0, height: 0 };
  const width = (setup.pageWidthTwips - setup.marginsTwips.left - setup.marginsTwips.right - (setup.gutterTwips ?? 0)) / 20;
  const paragraph = selectedPictureAnchor(engine)?.blockId;
  const position = paragraph && engine.getSelectedTable() ? document.querySelector(
    '.alpha-engine [data-drawing-paragraph-id="' + CSS.escape(paragraph) + '"]') : null;
  const block = position?.closest('.docx-paragraph-fragment');
  const cellWidth = block ? block.getBoundingClientRect().width / (engine.getZoom() * 4 / 3) : width;
  return {
    width: Math.min(width, cellWidth),
    height: (setup.pageHeightTwips - setup.marginsTwips.top - setup.marginsTwips.bottom) / 20,
  };
}
