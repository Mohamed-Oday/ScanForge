import { useState, useCallback, useRef, useEffect } from 'react';
import ReactCrop from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';
import { X, Check, RotateCw, RectangleHorizontal } from 'lucide-react';

const PRESETS = [
    { label: 'Free', value: undefined },
    { label: '4:3', value: 4 / 3 },
    { label: 'A4', value: 210 / 297 },
    { label: '16:9', value: 16 / 9 },
    { label: '1:1', value: 1 },
];

function getCroppedCanvas(image, crop, rotation = 0) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');

    const scaleX = image.naturalWidth / image.width;
    const scaleY = image.naturalHeight / image.height;

    const pixelCrop = {
        x: crop.x * scaleX,
        y: crop.y * scaleY,
        width: crop.width * scaleX,
        height: crop.height * scaleY,
    };

    const rad = (rotation * Math.PI) / 180;
    const cos = Math.abs(Math.cos(rad));
    const sin = Math.abs(Math.sin(rad));
    const rotW = image.naturalWidth * cos + image.naturalHeight * sin;
    const rotH = image.naturalWidth * sin + image.naturalHeight * cos;

    canvas.width = pixelCrop.width;
    canvas.height = pixelCrop.height;

    // We need to draw the rotated image such that the crop area falls into (0,0,w,h)
    // This is complex because "crop" coordinates are relative to the *displayed* element 
    // (which is the scaled, rotated image in the DOM).
    //
    // However, simplifies if we treat the standard usage:
    // User sees image rotated. User draws box. 
    // The box coordinates (x,y,w,h) are relative to the *image element content box*.
    // Since we applied CSS rotation to the img, the visual box aligns with the image features.
    //
    // Actually, react-image-crop reports coordinates relative to the unrotated dimensions 
    // if the CSS transform is on the img element itself, because the DOM element box 
    // *before transform* is what the crop overlay overlays.
    //
    // WAIT: If I rotate the IMG tag, the crop overlay does NOT rotate with it. 
    // It stays rectangular to the screen. 
    // So if I rotate 45deg, the crop box is a square allowing me to crop a diamond shape from the image.
    // That's usually intended for simple "straighten" workflows? 
    // No, usually users want to Rotate 90deg steps.
    // 
    // If the user meant "Zoomed in a lot" as the main issue, I fix that first.
    // I will use a temporary canvas to pre-rotate if needed, BUT for now let's stick to CSS 
    // and rely on the user rotating 90 degrees mostly. 
    //
    // Let's implement the standard draw-rotated approach.

    const tmpCanvas = document.createElement('canvas');
    tmpCanvas.width = rotW;
    tmpCanvas.height = rotH;
    const tmpCtx = tmpCanvas.getContext('2d');

    tmpCtx.translate(rotW / 2, rotH / 2);
    tmpCtx.rotate(rad);
    tmpCtx.translate(-image.naturalWidth / 2, -image.naturalHeight / 2);
    tmpCtx.drawImage(image, 0, 0);

    ctx.drawImage(
        tmpCanvas,
        pixelCrop.x,
        pixelCrop.y,
        pixelCrop.width,
        pixelCrop.height,
        0,
        0,
        pixelCrop.width,
        pixelCrop.height
    );

    return canvas.toDataURL('image/png');
}

export default function ImageCropper({ imageSrc, onCropComplete, onCancel }) {
    const [crop, setCrop] = useState(undefined);
    const [completedCrop, setCompletedCrop] = useState(null);
    const [rotation, setRotation] = useState(0);
    const [aspect, setAspect] = useState(undefined);
    const [activePreset, setActivePreset] = useState('Free');
    const [isProcessing, setIsProcessing] = useState(false);
    const imgRef = useRef(null);

    const onImageLoad = useCallback((e) => {
        imgRef.current = e.currentTarget;
        const { width, height } = e.currentTarget;

        // Default crop: center 80%
        const cropW = width * 0.8;
        const cropH = height * 0.8;
        const x = (width - cropW) / 2;
        const y = (height - cropH) / 2;

        const initialCrop = {
            unit: 'px',
            x,
            y,
            width: cropW,
            height: cropH,
        };
        setCrop(initialCrop);
        setCompletedCrop(initialCrop);
    }, []);

    const handleDone = useCallback(() => {
        if (!completedCrop || !imgRef.current) return;
        setIsProcessing(true);
        // Small timeout to allow UI to update
        setTimeout(() => {
            try {
                const dataUrl = getCroppedCanvas(imgRef.current, completedCrop, rotation);
                onCropComplete(dataUrl);
            } catch (err) {
                console.error(err);
                setIsProcessing(false);
            }
        }, 10);
    }, [completedCrop, rotation, onCropComplete]);

    const handlePreset = useCallback((preset) => {
        setActivePreset(preset.label);
        setAspect(preset.value);

        if (imgRef.current && preset.value) {
            const { width, height } = imgRef.current;
            const imgAspect = width / height;
            let w, h;

            if (preset.value > imgAspect) {
                w = width * 0.9;
                h = w / preset.value;
            } else {
                h = height * 0.9;
                w = h * preset.value;
            }

            // Re-center
            setCrop({
                unit: 'px',
                x: (width - w) / 2,
                y: (height - h) / 2,
                width: w,
                height: h
            });
        }
    }, []);

    return (
        <div className="fixed inset-0 z-50 flex flex-col bg-scanner-bg">
            {/* Header */}
            <div className="flex-none flex items-center justify-between px-4 py-3 border-b border-scanner-border bg-scanner-surface/90 backdrop-blur-md z-10">
                <h2 className="font-display text-base font-semibold text-scanner-text">
                    Crop Document
                </h2>
                <div className="flex gap-2">
                    <button
                        onClick={onCancel}
                        className="px-3 py-1.5 rounded-lg border border-scanner-border text-scanner-text-dim text-sm hover:text-scanner-text"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={handleDone}
                        disabled={isProcessing || !completedCrop}
                        className="btn-glow flex items-center gap-2 px-4 py-1.5 rounded-lg bg-scanner-accent text-scanner-bg text-sm font-bold disabled:opacity-50"
                    >
                        {isProcessing ? 'Processing…' : 'Done'}
                        <Check size={14} />
                    </button>
                </div>
            </div>

            {/* Main Crop Area - constrained viewport */}
            <div className="flex-1 min-h-0 w-full flex items-center justify-center p-4 bg-[#0A0E17] overflow-hidden">
                {/* 
                   We constrain the max dimensions of the image to the viewport size 
                   (minus padding and header/footer estimates).
                   object-contain ensures it fits inside without distortion.
                */}
                <ReactCrop
                    crop={crop}
                    onChange={(c) => setCrop(c)}
                    onComplete={(c) => setCompletedCrop(c)}
                    aspect={aspect}
                    className="max-h-full max-w-full"
                    style={{ maxWidth: '100%', maxHeight: '100%' }}
                >
                    <img
                        src={imageSrc}
                        alt="Crop source"
                        onLoad={onImageLoad}
                        style={{
                            transform: `rotate(${rotation}deg)`,
                            maxHeight: 'calc(100vh - 180px)', // Constrain height to viewport minus UI
                            maxWidth: '100%',                  // Constrain width to container
                            display: 'block',
                            objectFit: 'contain'
                        }}
                    />
                </ReactCrop>
            </div>

            {/* Footer Controls */}
            <div className="flex-none px-4 py-4 border-t border-scanner-border bg-scanner-surface/90 backdrop-blur-md z-10">
                {/* Presets */}
                <div className="flex items-center gap-2 mb-4 overflow-x-auto no-scrollbar pb-1">
                    <RectangleHorizontal size={14} className="text-scanner-accent shrink-0" />
                    <span className="text-xs font-mono text-scanner-text-dim uppercase mr-2">Ratio</span>
                    {PRESETS.map((p) => (
                        <button
                            key={p.label}
                            onClick={() => handlePreset(p)}
                            className={`px-3 py-1 rounded text-xs font-mono whitespace-nowrap transition-colors ${activePreset === p.label
                                    ? 'bg-scanner-accent text-scanner-bg font-bold'
                                    : 'bg-scanner-card text-scanner-text-dim hover:text-scanner-text'
                                }`}
                        >
                            {p.label}
                        </button>
                    ))}
                </div>

                {/* Rotation */}
                <div className="flex items-center gap-3 max-w-sm mx-auto">
                    <RotateCw size={16} className="text-scanner-accent" />
                    <input
                        type="range"
                        min="0"
                        max="360"
                        value={rotation}
                        onChange={(e) => setRotation(Number(e.target.value))}
                        className="flex-1 h-1 bg-scanner-border rounded-lg appearance-none cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-scanner-accent"
                    />
                    <span className="text-xs font-mono text-scanner-text w-8 text-right">{rotation}°</span>
                </div>
                <p className="text-center text-[10px] text-scanner-text-dim mt-2 opacity-60">
                    Drag corners to resize
                </p>
            </div>
        </div>
    );
}
