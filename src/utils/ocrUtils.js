/**
 * ocrUtils.js
 *
 * Client-side OCR pipeline using Tesseract.js (WASM).
 * Provides a singleton worker pattern, word-level geometry extraction,
 * and progress reporting.
 *
 * SINGLETON — do not reinstantiate. The worker is created once and
 * reused across all OCR calls for the lifetime of the application.
 */

import Tesseract from 'tesseract.js';

/* ------------------------------------------------------------------ */
/*  Singleton Worker                                                   */
/* ------------------------------------------------------------------ */

/** @type {Tesseract.Worker | null} */
let workerInstance = null;

/** @type {boolean} */
let isInitializing = false;

/** @type {Promise<Tesseract.Worker> | null} */
let initPromise = null;

/**
 * Returns the singleton Tesseract worker, initializing it on first call.
 * Subsequent calls return the same cached worker.
 *
 * @param {(progress: { progress: number, status: string }) => void} [onProgress]
 * @returns {Promise<Tesseract.Worker>}
 */
async function getWorker(onProgress) {
    if (workerInstance) return workerInstance;

    // Prevent multiple simultaneous initializations
    if (isInitializing && initPromise) return initPromise;

    isInitializing = true;

    initPromise = (async () => {
        const worker = await Tesseract.createWorker('eng', Tesseract.OEM.DEFAULT, {
            logger: (m) => {
                if (!onProgress) return;

                // Map Tesseract logger messages to human-readable status
                let status = 'Initializing...';
                let progress = 0;

                if (m.status === 'loading tesseract core') {
                    status = 'Loading OCR engine...';
                    progress = m.progress * 10;
                } else if (m.status === 'initializing tesseract') {
                    status = 'Initializing OCR engine...';
                    progress = 10 + m.progress * 10;
                } else if (m.status === 'loading language traineddata') {
                    status = 'Loading language data...';
                    progress = 20 + m.progress * 20;
                } else if (m.status === 'initializing api') {
                    status = 'Preparing OCR...';
                    progress = 40 + m.progress * 5;
                } else if (m.status === 'recognizing text') {
                    const pct = Math.round(m.progress * 100);
                    status = `Recognizing text... (${pct}%)`;
                    progress = 45 + m.progress * 55;
                }

                onProgress({ progress: Math.min(100, Math.round(progress)), status });
            },
        });

        // Configure for best document OCR results
        await worker.setParameters({
            tessedit_pageseg_mode: Tesseract.PSM.AUTO,
            preserve_interword_spaces: '1',
        });

        workerInstance = worker;
        isInitializing = false;
        return worker;
    })();

    return initPromise;
}

/* ------------------------------------------------------------------ */
/*  OCR Execution                                                      */
/* ------------------------------------------------------------------ */

/**
 * @typedef {Object} OcrWord
 * @property {string} text
 * @property {number} confidence - 0–100
 * @property {{ x0: number, y0: number, x1: number, y1: number }} bbox
 */

/**
 * @typedef {Object} OcrResult
 * @property {OcrWord[]} words
 * @property {number} imageWidth
 * @property {number} imageHeight
 */

/**
 * Runs OCR on a binarized canvas and returns word-level geometry.
 *
 * @param {HTMLCanvasElement} canvas - binarized canvas to OCR
 * @param {(info: { progress: number, status: string }) => void} [onProgress]
 * @returns {Promise<OcrResult>}
 */
export async function runOCR(canvas, onProgress) {
    if (onProgress) onProgress({ progress: 0, status: 'Starting OCR...' });

    const worker = await getWorker(onProgress);

    // Run recognition
    const { data } = await worker.recognize(canvas);

    // Extract word-level geometry, filter low-confidence
    const MIN_CONFIDENCE = 30;
    const words = (data.words || [])
        .filter((w) => w.confidence >= MIN_CONFIDENCE && w.text.trim().length > 0)
        .map((w) => ({
            text: w.text,
            confidence: w.confidence,
            bbox: {
                x0: w.bbox.x0,
                y0: w.bbox.y0,
                x1: w.bbox.x1,
                y1: w.bbox.y1,
            },
        }));

    if (onProgress) onProgress({ progress: 100, status: 'OCR complete' });

    return {
        words,
        imageWidth: canvas.width,
        imageHeight: canvas.height,
    };
}

/* ------------------------------------------------------------------ */
/*  Cleanup                                                            */
/* ------------------------------------------------------------------ */

/**
 * Terminates the singleton Tesseract worker and releases WASM resources.
 * Safe to call multiple times — subsequent calls are no-ops.
 */
export async function terminateOCR() {
    if (workerInstance) {
        try {
            await workerInstance.terminate();
        } catch {
            // Worker may already be terminated
        }
        workerInstance = null;
        initPromise = null;
        isInitializing = false;
    }
}
