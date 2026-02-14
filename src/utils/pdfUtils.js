/**
 * pdfUtils.js
 *
 * PDF generation utilities for the document scanner.
 * Implements the "sandwich PDF" architecture:
 *   Layer 1 (bottom): binarized document image
 *   Layer 2 (top):    invisible Unicode text for search/copy/accessibility
 *
 * Produces ISO 32000-compliant PDFs with proper coordinate mapping.
 *
 * PDF coordinate system: origin = bottom-left, Y increases upward
 * Canvas coordinate system: origin = top-left, Y increases downward
 * jsPDF unit: 'pt' (1 pt = 1/72 inch)
 */

import { jsPDF } from 'jspdf';

/* ------------------------------------------------------------------ */
/*  Coordinate helpers                                                 */
/* ------------------------------------------------------------------ */

/**
 * Computes PDF page dimensions (in points) that fit the image
 * within A4 bounds with margins, maintaining aspect ratio.
 *
 * @param {number} imgWidth - image pixel width
 * @param {number} imgHeight - image pixel height
 * @returns {{ pageW: number, pageH: number, imgW: number, imgH: number, x: number, y: number, orientation: string }}
 */
function computeLayout(imgWidth, imgHeight) {
    const A4_W = 595.28;
    const A4_H = 841.89;
    const MARGIN = 40;
    const ratio = imgWidth / imgHeight;
    const orientation = ratio > 1 ? 'landscape' : 'portrait';

    const pageW = orientation === 'landscape' ? A4_H : A4_W;
    const pageH = orientation === 'landscape' ? A4_W : A4_H;

    const maxW = pageW - MARGIN * 2;
    const maxH = pageH - MARGIN * 2;

    let imgW, imgH;
    if (ratio > maxW / maxH) {
        imgW = maxW;
        imgH = maxW / ratio;
    } else {
        imgH = maxH;
        imgW = maxH * ratio;
    }

    const x = (pageW - imgW) / 2;
    const y = (pageH - imgH) / 2;

    return { pageW, pageH, imgW, imgH, x, y, orientation };
}

/* ------------------------------------------------------------------ */
/*  Sandwich PDF Builder                                               */
/* ------------------------------------------------------------------ */

/**
 * Builds a "sandwich PDF" with an image layer and invisible text overlay.
 *
 * The text is rendered in mode 3 (invisible) and positioned to align
 * with the word bounding boxes from OCR, enabling Ctrl+F search,
 * copy-paste, and screen-reader accessibility.
 *
 * @param {HTMLCanvasElement} binarizedCanvas - source binarized image
 * @param {import('./ocrUtils').OcrResult} ocrResult - word-level OCR data
 * @returns {Blob} PDF as a Blob
 */
export function buildSandwichPDF(binarizedCanvas, ocrResult) {
    const imgWidth = binarizedCanvas.width;
    const imgHeight = binarizedCanvas.height;
    const layout = computeLayout(imgWidth, imgHeight);

    const doc = new jsPDF({
        orientation: layout.orientation,
        unit: 'pt',
        format: [layout.pageW, layout.pageH],
    });

    // --- Layer 1: Visual image (bottom) ---
    const jpegDataUrl = binarizedCanvas.toDataURL('image/jpeg', 0.92);
    doc.addImage(jpegDataUrl, 'JPEG', layout.x, layout.y, layout.imgW, layout.imgH);

    // --- Layer 2: Invisible text (top) ---
    if (ocrResult && ocrResult.words && ocrResult.words.length > 0) {
        const scaleX = layout.imgW / ocrResult.imageWidth;
        const scaleY = layout.imgH / ocrResult.imageHeight;

        // Set text rendering mode to invisible (mode 3 in PDF spec)
        // jsPDF doesn't expose setTextRenderingMode directly,
        // so we write raw PDF operators via the internal API.
        doc.internal.write('3 Tr'); // invisible text rendering

        for (const word of ocrResult.words) {
            // Compute position in PDF coordinates
            // PDF X maps directly (left-to-right)
            const pdfX = layout.x + word.bbox.x0 * scaleX;

            // PDF Y: image y=0 is at layout.y in PDF space (top of image)
            // In jsPDF with 'pt' unit, y=0 is top of page, y increases downward
            // (jsPDF handles the coordinate flip internally)
            const pdfY = layout.y + word.bbox.y0 * scaleY;

            // Estimate font size from bbox height (slightly smaller to avoid overflow)
            const bboxHeight = (word.bbox.y1 - word.bbox.y0) * scaleY;
            const fontSize = Math.max(4, bboxHeight * 0.85);

            doc.setFontSize(fontSize);
            doc.text(word.text, pdfX, pdfY + bboxHeight * 0.75); // baseline offset
        }

        // Reset rendering mode to normal (fill)
        doc.internal.write('0 Tr');
    }

    return doc.output('blob');
}

/* ------------------------------------------------------------------ */
/*  Simple PDF (no OCR, fast path)                                     */
/* ------------------------------------------------------------------ */

/**
 * Builds a simple PDF with just the image — no text layer.
 * Used when "Searchable PDF" toggle is off.
 *
 * @param {HTMLCanvasElement} canvas - image canvas
 * @returns {Blob} PDF as a Blob
 */
export function buildSimplePDF(canvas) {
    const layout = computeLayout(canvas.width, canvas.height);

    const doc = new jsPDF({
        orientation: layout.orientation,
        unit: 'pt',
        format: [layout.pageW, layout.pageH],
    });

    const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.92);
    doc.addImage(jpegDataUrl, 'JPEG', layout.x, layout.y, layout.imgW, layout.imgH);

    return doc.output('blob');
}

/* ------------------------------------------------------------------ */
/*  Download helper                                                    */
/* ------------------------------------------------------------------ */

/**
 * Triggers a browser download from a Blob with a specified filename.
 *
 * @param {Blob} blob - file content
 * @param {string} filename - download filename
 */
export function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();

    // Cleanup after a short delay
    setTimeout(() => {
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    }, 150);
}
