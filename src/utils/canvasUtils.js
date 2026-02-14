/**
 * canvasUtils.js
 *
 * Advanced image processing utilities for document scanning.
 * Implements Sauvola adaptive thresholding with integral image
 * (summed-area table) optimization for O(1) per-pixel computation.
 *
 * No React dependencies — works entirely with Canvas API.
 */

/* ------------------------------------------------------------------ */
/*  Shared helpers                                                     */
/* ------------------------------------------------------------------ */

/**
 * Creates an HTMLImageElement from a URL (data URL or remote).
 * @param {string} url
 * @returns {Promise<HTMLImageElement>}
 */
export function createImage(url) {
    return new Promise((resolve, reject) => {
        const image = new Image();
        image.addEventListener('load', () => resolve(image));
        image.addEventListener('error', (error) => reject(error));
        image.setAttribute('crossOrigin', 'anonymous');
        image.src = url;
    });
}

/**
 * Converts degrees to radians.
 * @param {number} degrees
 * @returns {number}
 */
function degToRad(degrees) {
    return (degrees * Math.PI) / 180;
}

/**
 * Returns the bounding-box size of a rotated rectangle.
 * @param {number} width
 * @param {number} height
 * @param {number} rotation - degrees
 * @returns {{ width: number, height: number }}
 */
function getRotatedSize(width, height, rotation) {
    const rad = degToRad(rotation);
    return {
        width: Math.abs(Math.cos(rad) * width) + Math.abs(Math.sin(rad) * height),
        height: Math.abs(Math.sin(rad) * width) + Math.abs(Math.cos(rad) * height),
    };
}

/**
 * Crops (and optionally rotates) an image, returning a data URL.
 *
 * @param {string} imageSrc - source image data URL
 * @param {{ x: number, y: number, width: number, height: number }} cropPixels
 * @param {number} [rotation=0] - degrees
 * @returns {Promise<string>} cropped image as a data URL
 */
export async function getCroppedImg(imageSrc, cropPixels, rotation = 0) {
    const image = await createImage(imageSrc);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Failed to get 2D context for cropping');

    const rotatedSize = getRotatedSize(image.width, image.height, rotation);

    canvas.width = rotatedSize.width;
    canvas.height = rotatedSize.height;

    ctx.translate(rotatedSize.width / 2, rotatedSize.height / 2);
    ctx.rotate(degToRad(rotation));
    ctx.translate(-image.width / 2, -image.height / 2);
    ctx.drawImage(image, 0, 0);

    const croppedData = ctx.getImageData(
        cropPixels.x,
        cropPixels.y,
        cropPixels.width,
        cropPixels.height
    );

    canvas.width = cropPixels.width;
    canvas.height = cropPixels.height;
    ctx.putImageData(croppedData, 0, 0);

    return canvas.toDataURL('image/png');
}

/* ------------------------------------------------------------------ */
/*  Sauvola Adaptive Thresholding                                      */
/* ------------------------------------------------------------------ */

/**
 * Converts an RGBA canvas to a Float64Array of grayscale values
 * using the ITU-R BT.709 perceptual luminance formula.
 *
 * gray = 0.2126*R + 0.7152*G + 0.0722*B
 *
 * @param {ImageData} imageData
 * @returns {Float64Array} grayscale values (0–255), one per pixel
 */
function toGrayscale(imageData) {
    const { data, width, height } = imageData;
    const gray = new Float64Array(width * height);

    for (let i = 0; i < gray.length; i++) {
        const base = i * 4;
        gray[i] = 0.2126 * data[base] + 0.7152 * data[base + 1] + 0.0722 * data[base + 2];
    }

    return gray;
}

/**
 * Builds a summed-area table (integral image) from a 1D array of values.
 * Used for O(1) computation of any rectangular region's sum.
 *
 * Layout: (width+1) × (height+1), with a leading row and column of zeros.
 *
 * @param {Float64Array} values - 1D array of pixel values, row-major
 * @param {number} width
 * @param {number} height
 * @returns {Float64Array} integral image, size (width+1)*(height+1)
 */
function buildIntegralImage(values, width, height) {
    const w1 = width + 1;
    const h1 = height + 1;
    const sat = new Float64Array(w1 * h1); // zero-initialized

    for (let y = 1; y < h1; y++) {
        let rowSum = 0;
        for (let x = 1; x < w1; x++) {
            rowSum += values[(y - 1) * width + (x - 1)];
            sat[y * w1 + x] = rowSum + sat[(y - 1) * w1 + x];
        }
    }

    return sat;
}

/**
 * Queries the sum of a rectangular region from a summed-area table.
 *
 * @param {Float64Array} sat - summed-area table
 * @param {number} stride - width of the SAT (original width + 1)
 * @param {number} x0 - left (inclusive, 0-based in original image)
 * @param {number} y0 - top (inclusive)
 * @param {number} x1 - right (inclusive)
 * @param {number} y1 - bottom (inclusive)
 * @returns {number} sum of values in the region
 */
function satRegionSum(sat, stride, x0, y0, x1, y1) {
    // SAT uses 1-based coords shifted by +1
    const a = (y0) * stride + (x0);       // top-left
    const b = (y0) * stride + (x1 + 1);   // top-right
    const c = (y1 + 1) * stride + (x0);   // bottom-left
    const d = (y1 + 1) * stride + (x1 + 1); // bottom-right
    return sat[d] - sat[b] - sat[c] + sat[a];
}

/**
 * Binarizes a canvas using Sauvola adaptive thresholding.
 *
 * For each pixel:
 *   threshold(x,y) = mean(x,y) * [1 + k * (stdDev(x,y) / R - 1)]
 *
 * Where:
 *   k = 0.5 (sensitivity to local variance)
 *   R = 128 (dynamic range of standard deviation)
 *   windowSize = 51px (local neighborhood)
 *
 * Uses integral images (summed-area tables) for both the value sum
 * and the squared-value sum to compute mean and variance in O(1).
 *
 * @param {HTMLCanvasElement} sourceCanvas
 * @returns {HTMLCanvasElement} new canvas with pure B/W pixels
 */
export function binarizeCanvas(sourceCanvas) {
    const width = sourceCanvas.width;
    const height = sourceCanvas.height;

    const srcCtx = sourceCanvas.getContext('2d');
    if (!srcCtx) throw new Error('Failed to get 2D context for binarization');

    const imageData = srcCtx.getImageData(0, 0, width, height);

    // Step 1: Convert to grayscale (ITU-R BT.709)
    const gray = toGrayscale(imageData);

    // Step 2: Build squared values for variance computation
    const graySq = new Float64Array(gray.length);
    for (let i = 0; i < gray.length; i++) {
        graySq[i] = gray[i] * gray[i];
    }

    // Step 3: Build integral images (summed-area tables)
    const satGray = buildIntegralImage(gray, width, height);
    const satGraySq = buildIntegralImage(graySq, width, height);

    // Step 4: Sauvola thresholding
    const WINDOW = 51;
    const HALF_W = (WINDOW - 1) >> 1; // 25
    const K = 0.5;
    const R = 128;
    const stride = width + 1;

    // Output canvas
    const outCanvas = document.createElement('canvas');
    outCanvas.width = width;
    outCanvas.height = height;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) throw new Error('Failed to get 2D context for output');

    const outData = outCtx.createImageData(width, height);
    const out = outData.data;

    for (let y = 0; y < height; y++) {
        // Clamp window to image bounds
        const y0 = Math.max(0, y - HALF_W);
        const y1 = Math.min(height - 1, y + HALF_W);

        for (let x = 0; x < width; x++) {
            const x0 = Math.max(0, x - HALF_W);
            const x1 = Math.min(width - 1, x + HALF_W);

            const count = (x1 - x0 + 1) * (y1 - y0 + 1);
            const sum = satRegionSum(satGray, stride, x0, y0, x1, y1);
            const sumSq = satRegionSum(satGraySq, stride, x0, y0, x1, y1);

            const mean = sum / count;
            const variance = (sumSq / count) - (mean * mean);
            const stdDev = Math.sqrt(Math.max(0, variance));

            // Sauvola formula
            const threshold = mean * (1 + K * (stdDev / R - 1));

            const pixel = gray[y * width + x];
            const val = pixel > threshold ? 255 : 0;

            const idx = (y * width + x) * 4;
            out[idx] = val;       // R
            out[idx + 1] = val;   // G
            out[idx + 2] = val;   // B
            out[idx + 3] = 255;   // A (fully opaque)
        }
    }

    outCtx.putImageData(outData, 0, 0);
    return outCanvas;
}

/**
 * Estimates DPI from canvas pixel width and known physical width.
 *
 * @param {HTMLCanvasElement} canvas
 * @param {number} physicalWidthCm - known physical width in centimeters
 * @returns {number} estimated DPI
 */
export function getDPI(canvas, physicalWidthCm) {
    const physicalWidthInches = physicalWidthCm / 2.54;
    return Math.round(canvas.width / physicalWidthInches);
}

/* ------------------------------------------------------------------ */
/*  Legacy scanner effect (kept for backward compatibility)            */
/* ------------------------------------------------------------------ */

/**
 * Quick scanner-effect pipeline: grayscale → binarize.
 * Takes a data URL, returns a new data URL.
 *
 * @param {string} dataUrl - source image data URL
 * @returns {Promise<string>} binarized image as data URL
 */
export async function applyScannerEffect(dataUrl) {
    const image = await createImage(dataUrl);

    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;

    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Failed to get 2D context for scanner effect');
    ctx.drawImage(image, 0, 0);

    const binarized = binarizeCanvas(canvas);
    return binarized.toDataURL('image/png');
}
