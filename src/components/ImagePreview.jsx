import { useState, useEffect, useCallback, useRef } from 'react';
import { createImage, binarizeCanvas, applyScannerEffect } from '../utils/canvasUtils';
import { runOCR, terminateOCR } from '../utils/ocrUtils';
import { buildSandwichPDF, buildSimplePDF, downloadBlob } from '../utils/pdfUtils';
import {
    Download,
    ArrowLeft,
    ScanLine,
    FileText,
    Sparkles,
    Search,
    AlertTriangle,
    RotateCw,
    CheckCircle,
    Loader,
} from 'lucide-react';

/* ------------------------------------------------------------------ */
/*  Processing State Machine                                           */
/* ------------------------------------------------------------------ */

const STATES = {
    IDLE: 'idle',
    BINARIZING: 'binarizing',
    OCR_RUNNING: 'ocr_running',
    GENERATING: 'generating_pdf',
    DONE: 'done',
    ERROR: 'error',
};

/* ------------------------------------------------------------------ */
/*  Stage config for progress HUD                                      */
/* ------------------------------------------------------------------ */

const STAGE_CONFIG = [
    { key: STATES.BINARIZING, label: 'Binarize', icon: Sparkles },
    { key: STATES.OCR_RUNNING, label: 'OCR', icon: Search },
    { key: STATES.GENERATING, label: 'Build PDF', icon: FileText },
];

/**
 * ImagePreview
 *
 * Shows cropped image with Sauvola binarization preview.
 * "Searchable PDF" toggle enables OCR for invisible text layer.
 * State-machine-driven progress HUD during PDF generation.
 *
 * @param {{ croppedImage: string, onBack: () => void }} props
 */
export default function ImagePreview({ croppedImage, onBack }) {
    const [enhanced, setEnhanced] = useState(true);
    const [enhancedImage, setEnhancedImage] = useState(null);
    const [isEnhancing, setIsEnhancing] = useState(false);
    const [textMode, setTextMode] = useState(true);

    // Processing state machine
    const [procState, setProcState] = useState(STATES.IDLE);
    const [progress, setProgress] = useState(0);
    const [statusText, setStatusText] = useState('');
    const [errorMsg, setErrorMsg] = useState('');

    // Refs for cleanup
    const cancelledRef = useRef(false);
    const binarizedCanvasRef = useRef(null);

    // Cleanup OCR worker on unmount
    useEffect(() => {
        return () => {
            cancelledRef.current = true;
            terminateOCR();
        };
    }, []);

    // Apply binarization effect whenever toggle changes
    useEffect(() => {
        if (!enhanced) {
            setEnhancedImage(null);
            return;
        }

        let cancelled = false;
        setIsEnhancing(true);

        applyScannerEffect(croppedImage)
            .then((result) => {
                if (!cancelled) {
                    setEnhancedImage(result);
                    setIsEnhancing(false);
                }
            })
            .catch((err) => {
                console.error('Enhancement failed:', err);
                if (!cancelled) setIsEnhancing(false);
            });

        return () => { cancelled = true; };
    }, [croppedImage, enhanced]);

    const displayImage = enhanced && enhancedImage ? enhancedImage : croppedImage;
    const isProcessing = procState !== STATES.IDLE && procState !== STATES.DONE && procState !== STATES.ERROR;

    /* ---------------------------------------------------------------- */
    /*  PDF Generation Pipeline                                         */
    /* ---------------------------------------------------------------- */

    const handleDownloadPDF = useCallback(async () => {
        cancelledRef.current = false;
        setProcState(STATES.BINARIZING);
        setProgress(0);
        setStatusText('Preparing image...');
        setErrorMsg('');

        try {
            // --- Stage 1: Binarize ---
            setStatusText('Binarizing document...');
            const img = await createImage(displayImage);

            const srcCanvas = document.createElement('canvas');
            srcCanvas.width = img.width;
            srcCanvas.height = img.height;
            const ctx = srcCanvas.getContext('2d');
            if (!ctx) throw new Error('Canvas 2D context unavailable');
            ctx.drawImage(img, 0, 0);

            const binarized = binarizeCanvas(srcCanvas);
            binarizedCanvasRef.current = binarized;
            setProgress(30);

            if (cancelledRef.current) return;

            let pdfBlob;

            if (textMode) {
                // --- Stage 2: OCR ---
                setProcState(STATES.OCR_RUNNING);
                setStatusText('Starting OCR...');

                const ocrResult = await runOCR(binarized, ({ progress: ocrProg, status }) => {
                    if (cancelledRef.current) return;
                    // Map OCR progress (0–100) into overall 30–80 range
                    setProgress(30 + Math.round(ocrProg * 0.5));
                    setStatusText(status);
                });

                if (cancelledRef.current) return;

                // --- Stage 3: Build sandwich PDF ---
                setProcState(STATES.GENERATING);
                setProgress(85);
                setStatusText('Building searchable PDF...');

                pdfBlob = buildSandwichPDF(binarized, ocrResult);
            } else {
                // Fast path: no OCR
                setProcState(STATES.GENERATING);
                setProgress(70);
                setStatusText('Building PDF...');

                pdfBlob = buildSimplePDF(binarized);
            }

            if (cancelledRef.current) return;

            // --- Download ---
            setProgress(95);
            setStatusText('Downloading...');

            const timestamp = new Date().toISOString().replace(/[-:.T]/g, '').slice(0, 14);
            const filename = `ScanForge_${timestamp}.pdf`;
            downloadBlob(pdfBlob, filename);

            setProgress(100);
            setStatusText('Done!');
            setProcState(STATES.DONE);

            // Auto-dismiss after 2s
            setTimeout(() => {
                setProcState(STATES.IDLE);
                setProgress(0);
            }, 2000);

        } catch (err) {
            console.error('PDF pipeline failed:', err);
            setErrorMsg(err.message || 'An unknown error occurred');
            setProcState(STATES.ERROR);
        }
    }, [displayImage, textMode]);

    const handleRetry = useCallback(() => {
        terminateOCR().then(() => {
            setProcState(STATES.IDLE);
            setProgress(0);
            setErrorMsg('');
        });
    }, []);

    /* ---------------------------------------------------------------- */
    /*  Current stage index for indicators                              */
    /* ---------------------------------------------------------------- */

    const currentStageIdx = STAGE_CONFIG.findIndex((s) => s.key === procState);

    /* ---------------------------------------------------------------- */
    /*  Render                                                          */
    /* ---------------------------------------------------------------- */

    return (
        <div className="min-h-screen flex flex-col animate-fade-in">
            {/* Header */}
            <div className="flex items-center justify-between px-3 sm:px-6 py-3 sm:py-4 border-b border-scanner-border bg-scanner-surface/80 backdrop-blur-md sticky top-0 z-10">
                <button
                    onClick={onBack}
                    disabled={isProcessing}
                    className="flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg border border-scanner-border text-scanner-text-dim hover:text-scanner-text hover:border-scanner-text-dim transition-all duration-200 font-display text-xs sm:text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    <ArrowLeft size={14} />
                    <span className="hidden sm:inline">Back</span>
                </button>

                <h2 className="font-display text-base sm:text-lg font-semibold tracking-tight text-scanner-text flex items-center gap-2">
                    <FileText size={18} className="text-scanner-accent" />
                    Preview
                </h2>

                <button
                    onClick={handleDownloadPDF}
                    disabled={isProcessing}
                    className="btn-glow flex items-center gap-1.5 sm:gap-2 px-3 sm:px-5 py-1.5 sm:py-2 rounded-lg bg-scanner-accent text-scanner-bg font-display text-xs sm:text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200"
                >
                    <Download size={14} />
                    <span className="hidden sm:inline">{isProcessing ? 'Processing…' : 'Download PDF'}</span>
                    <span className="sm:hidden">{isProcessing ? '…' : 'PDF'}</span>
                </button>
            </div>

            {/* Progress HUD Overlay */}
            {(isProcessing || procState === STATES.DONE || procState === STATES.ERROR) && (
                <div className="progress-hud">
                    <div className="progress-hud-panel glass-card p-4 sm:p-6">
                        {/* Stage indicators */}
                        <div className="flex items-center justify-center gap-2 sm:gap-3 mb-4 sm:mb-5 flex-wrap">
                            {STAGE_CONFIG.map((stage, idx) => {
                                const StageIcon = stage.icon;
                                const isActive = idx === currentStageIdx;
                                const isDone = idx < currentStageIdx || procState === STATES.DONE;
                                return (
                                    <div key={stage.key} className="flex items-center gap-2">
                                        {idx > 0 && (
                                            <div className={`w-8 h-px ${isDone ? 'bg-scanner-accent' : 'bg-scanner-border'} transition-colors duration-300`} />
                                        )}
                                        <div className={`stage-pill ${isActive ? 'stage-pill-active' : isDone ? 'stage-pill-done' : 'stage-pill-pending'}`}>
                                            <StageIcon size={14} />
                                            <span>{stage.label}</span>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        {/* Error state */}
                        {procState === STATES.ERROR ? (
                            <div className="text-center">
                                <AlertTriangle size={32} className="text-scanner-danger mx-auto mb-3" />
                                <p className="font-display text-sm text-scanner-text mb-1">Processing failed</p>
                                <p className="font-mono text-xs text-scanner-text-dim mb-4 max-w-sm mx-auto break-words">{errorMsg}</p>
                                <button
                                    onClick={handleRetry}
                                    className="flex items-center gap-2 mx-auto px-4 py-2 rounded-lg bg-scanner-card border border-scanner-border text-scanner-text font-display text-sm hover:border-scanner-accent transition-all duration-200"
                                >
                                    <RotateCw size={14} />
                                    Retry
                                </button>
                            </div>
                        ) : procState === STATES.DONE ? (
                            <div className="text-center">
                                <CheckCircle size={32} className="text-scanner-success mx-auto mb-3" />
                                <p className="font-display text-sm text-scanner-text">PDF saved successfully!</p>
                            </div>
                        ) : (
                            <>
                                {/* Progress bar */}
                                <div className="progress-bar-track mb-3">
                                    <div
                                        className="progress-bar-fill"
                                        style={{ width: `${progress}%` }}
                                    />
                                </div>

                                {/* Status */}
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <Loader size={14} className="text-scanner-accent animate-spin" />
                                        <span className="font-mono text-xs text-scanner-text-dim">{statusText}</span>
                                    </div>
                                    <span className="font-mono text-xs text-scanner-accent">{progress}%</span>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}

            {/* Content */}
            <div className="flex-1 flex flex-col lg:flex-row gap-4 sm:gap-6 p-3 sm:p-6 max-w-7xl mx-auto w-full">
                {/* Image display */}
                <div className="flex-1 flex items-center justify-center">
                    <div className="relative glass-card p-3 animate-slide-up max-w-full">
                        {isEnhancing && (
                            <div className="absolute inset-0 flex items-center justify-center bg-scanner-bg/60 backdrop-blur-sm rounded-2xl z-10">
                                <div className="flex items-center gap-3 text-scanner-accent">
                                    <ScanLine size={24} className="animate-pulse" />
                                    <span className="font-mono text-sm">Binarizing…</span>
                                </div>
                            </div>
                        )}
                        <img
                            src={displayImage}
                            alt="Document preview"
                            className="max-w-full max-h-[70vh] rounded-xl object-contain"
                        />

                        {/* Badge */}
                        <div className="absolute top-5 left-5 px-3 py-1 rounded-full bg-scanner-bg/80 backdrop-blur-sm border border-scanner-border">
                            <span className="font-mono text-xs text-scanner-text-dim uppercase tracking-widest">
                                {enhanced ? '✦ Binarized' : 'Original'}
                            </span>
                        </div>
                    </div>
                </div>

                {/* Controls panel */}
                <div className="lg:w-80 shrink-0 space-y-3 sm:space-y-5 animate-slide-up stagger-2">
                    {/* Enhance toggle */}
                    <div className="glass-card p-4 sm:p-5">
                        <div className="flex items-center justify-between mb-1">
                            <div className="flex items-center gap-2">
                                <Sparkles size={18} className="text-scanner-accent" />
                                <h3 className="font-display text-sm font-semibold text-scanner-text">
                                    Enhance (Binarize)
                                </h3>
                            </div>
                            <button
                                onClick={() => setEnhanced((prev) => !prev)}
                                className={`toggle-switch ${enhanced ? 'active' : ''}`}
                                aria-label="Toggle binarization"
                            />
                        </div>
                        <p className="text-xs font-mono text-scanner-text-dim mt-2">
                            Sauvola adaptive thresholding for clean B/W output.
                        </p>
                    </div>

                    {/* Searchable PDF toggle */}
                    <div className="glass-card p-4 sm:p-5">
                        <div className="flex items-center justify-between mb-1">
                            <div className="flex items-center gap-2">
                                <Search size={18} className="text-scanner-accent" />
                                <h3 className="font-display text-sm font-semibold text-scanner-text">
                                    Searchable PDF
                                </h3>
                            </div>
                            <button
                                onClick={() => setTextMode((prev) => !prev)}
                                className={`toggle-switch ${textMode ? 'active' : ''}`}
                                aria-label="Toggle searchable PDF"
                            />
                        </div>
                        <p className="text-xs font-mono text-scanner-text-dim mt-2">
                            {textMode
                                ? 'OCR enabled — text will be searchable (Ctrl+F) and selectable.'
                                : 'OCR disabled — faster export, image only.'}
                        </p>
                    </div>

                    {/* Info card */}
                    <div className="glass-card p-4 sm:p-5">
                        <h3 className="font-display text-sm font-semibold text-scanner-text mb-2 flex items-center gap-2">
                            <FileText size={16} className="text-scanner-accent" />
                            Output Info
                        </h3>
                        <ul className="space-y-2 text-xs font-mono text-scanner-text-dim">
                            <li className="flex justify-between">
                                <span>Format</span>
                                <span className="text-scanner-text">PDF (A4)</span>
                            </li>
                            <li className="flex justify-between">
                                <span>Enhancement</span>
                                <span className="text-scanner-text">{enhanced ? 'Sauvola B/W' : 'None'}</span>
                            </li>
                            <li className="flex justify-between">
                                <span>Text Layer</span>
                                <span className="text-scanner-text">{textMode ? 'Searchable (OCR)' : 'Image only'}</span>
                            </li>
                        </ul>
                    </div>
                </div>
            </div>
        </div>
    );
}
