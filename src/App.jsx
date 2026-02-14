import { useState, useCallback, useRef, Component } from 'react';
import ImageCropper from './components/ImageCropper';
import ImagePreview from './components/ImagePreview';
import {
    Upload,
    ScanLine,
    FileImage,
    ArrowRight,
    Zap,
    Shield,
    Layers,
    AlertTriangle,
    RotateCw,
} from 'lucide-react';

/* ------------------------------------------------------------------ */
/*  Error Boundary                                                     */
/* ------------------------------------------------------------------ */

class ErrorBoundary extends Component {
    constructor(props) {
        super(props);
        this.state = { hasError: false, error: null };
    }

    static getDerivedStateFromError(error) {
        return { hasError: true, error };
    }

    componentDidCatch(error, errorInfo) {
        console.error('ErrorBoundary caught:', error, errorInfo);
    }

    handleRetry = () => {
        this.setState({ hasError: false, error: null });
    };

    render() {
        if (this.state.hasError) {
            return (
                <div className="min-h-screen flex items-center justify-center bg-scanner-bg">
                    <div className="glass-card p-8 max-w-md text-center">
                        <AlertTriangle size={40} className="text-scanner-danger mx-auto mb-4" />
                        <h2 className="font-display text-lg font-semibold text-scanner-text mb-2">
                            Something went wrong
                        </h2>
                        <p className="font-mono text-xs text-scanner-text-dim mb-4 break-words">
                            {this.state.error?.message || 'An unexpected error occurred'}
                        </p>
                        <button
                            onClick={this.handleRetry}
                            className="btn-glow flex items-center gap-2 mx-auto px-5 py-2 rounded-lg bg-scanner-accent text-scanner-bg font-display text-sm font-semibold"
                        >
                            <RotateCw size={14} />
                            Retry
                        </button>
                    </div>
                </div>
            );
        }
        return this.props.children;
    }
}
const STAGES = {
    UPLOAD: 'upload',
    CROP: 'crop',
    PREVIEW: 'preview',
};

const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/jpg'];

function AppInner() {
    const [stage, setStage] = useState(STAGES.UPLOAD);
    const [imageSrc, setImageSrc] = useState(null);
    const [croppedImage, setCroppedImage] = useState(null);
    const [isDragOver, setIsDragOver] = useState(false);
    const fileInputRef = useRef(null);

    const readFile = useCallback((file) => {
        if (!file) return;
        if (!ACCEPTED_TYPES.includes(file.type)) {
            alert('Please upload a JPG or PNG image.');
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            setImageSrc(reader.result);
            setStage(STAGES.CROP);
        };
        reader.readAsDataURL(file);
    }, []);

    const handleDrop = useCallback(
        (e) => {
            e.preventDefault();
            setIsDragOver(false);
            const file = e.dataTransfer.files?.[0];
            readFile(file);
        },
        [readFile]
    );

    const handleDragOver = useCallback((e) => {
        e.preventDefault();
        setIsDragOver(true);
    }, []);

    const handleDragLeave = useCallback((e) => {
        e.preventDefault();
        setIsDragOver(false);
    }, []);

    const handleFileChange = useCallback(
        (e) => {
            const file = e.target.files?.[0];
            readFile(file);
        },
        [readFile]
    );

    const handleCropComplete = useCallback((dataUrl) => {
        setCroppedImage(dataUrl);
        setStage(STAGES.PREVIEW);
    }, []);

    const handleCropCancel = useCallback(() => {
        setImageSrc(null);
        setStage(STAGES.UPLOAD);
    }, []);

    const handleBackToTop = useCallback(() => {
        setStage(STAGES.CROP);
    }, []);

    // --- CROP Stage ---
    if (stage === STAGES.CROP) {
        return (
            <ImageCropper
                imageSrc={imageSrc}
                onCropComplete={handleCropComplete}
                onCancel={handleCropCancel}
            />
        );
    }

    // --- PREVIEW Stage ---
    if (stage === STAGES.PREVIEW) {
        return <ImagePreview croppedImage={croppedImage} onBack={handleBackToTop} />;
    }

    // --- UPLOAD Stage ---
    return (
        <div className="min-h-screen flex flex-col">
            {/* Navigation bar */}
            <nav className="flex items-center justify-between px-3 sm:px-6 py-3 sm:py-4 border-b border-scanner-border bg-scanner-surface/60 backdrop-blur-md">
                <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-scanner-accent to-scanner-accent-dim flex items-center justify-center">
                        <ScanLine size={20} className="text-scanner-bg" />
                    </div>
                    <div>
                        <h1 className="font-display text-lg font-bold tracking-tight text-scanner-text leading-none">
                            ScanForge
                        </h1>
                        <p className="font-mono text-[10px] text-scanner-text-dim uppercase tracking-[0.2em]">
                            Document Scanner
                        </p>
                    </div>
                </div>
                <div className="hidden sm:flex items-center gap-1 text-xs font-mono text-scanner-text-dim">
                    <span className="px-2 py-1 rounded bg-scanner-accent/10 text-scanner-accent border border-scanner-accent/20">
                        Upload
                    </span>
                    <ArrowRight size={12} className="mx-1" />
                    <span className="px-2 py-1 rounded bg-scanner-card">Crop</span>
                    <ArrowRight size={12} className="mx-1" />
                    <span className="px-2 py-1 rounded bg-scanner-card">Export</span>
                </div>
            </nav>

            {/* Hero section */}
            <main className="flex-1 flex flex-col items-center justify-center px-3 sm:px-6 py-8 sm:py-12">
                <div className="max-w-2xl w-full text-center mb-6 sm:mb-10 animate-fade-in">
                    <h2 className="font-display text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight text-scanner-text mb-3 sm:mb-4 leading-[1.1]">
                        Scan documents
                        <br />
                        <span className="text-scanner-accent">like a pro</span>
                    </h2>
                    <p className="font-display text-scanner-text-dim text-base sm:text-lg max-w-md mx-auto leading-relaxed">
                        Upload an image, crop the document area, enhance readability, and
                        download as a crisp PDF.
                    </p>
                </div>

                {/* Drop zone */}
                <div
                    onDrop={handleDrop}
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onClick={() => fileInputRef.current?.click()}
                    className={`
            relative w-full max-w-xl cursor-pointer group
            border-2 border-dashed rounded-2xl
            transition-all duration-300 ease-out
            ${isDragOver
                            ? 'drop-zone-active border-scanner-accent bg-scanner-accent/5 scale-[1.02]'
                            : 'border-scanner-border hover:border-scanner-accent/50 hover:bg-scanner-card/30'
                        }
            animate-slide-up stagger-2
          `}
                >
                    <div className="flex flex-col items-center py-10 sm:py-16 px-4 sm:px-8">
                        <div
                            className={`
                w-14 h-14 sm:w-20 sm:h-20 rounded-2xl mb-4 sm:mb-6 flex items-center justify-center
                transition-all duration-300
                ${isDragOver
                                    ? 'bg-scanner-accent/20 rotate-6 scale-110'
                                    : 'bg-scanner-card group-hover:bg-scanner-accent/10 group-hover:rotate-3'
                                }
              `}
                        >
                            {isDragOver ? (
                                <Upload size={28} className="text-scanner-accent animate-bounce sm:w-9 sm:h-9" />
                            ) : (
                                <FileImage size={28} className="text-scanner-accent sm:w-9 sm:h-9" />
                            )}
                        </div>

                        <h3 className="font-display text-base sm:text-lg font-semibold text-scanner-text mb-1.5 sm:mb-2">
                            {isDragOver ? 'Drop it here!' : 'Drop your image here'}
                        </h3>
                        <p className="font-mono text-xs text-scanner-text-dim mb-6">
                            or click to browse • JPG, PNG supported
                        </p>

                        <div className="btn-glow px-6 py-2.5 rounded-lg bg-scanner-accent text-scanner-bg font-display text-sm font-semibold">
                            Choose File
                        </div>
                    </div>

                    {/* Decorative corner accents */}
                    <div className="absolute top-3 left-3 w-4 h-4 border-t-2 border-l-2 border-scanner-accent/30 rounded-tl-md" />
                    <div className="absolute top-3 right-3 w-4 h-4 border-t-2 border-r-2 border-scanner-accent/30 rounded-tr-md" />
                    <div className="absolute bottom-3 left-3 w-4 h-4 border-b-2 border-l-2 border-scanner-accent/30 rounded-bl-md" />
                    <div className="absolute bottom-3 right-3 w-4 h-4 border-b-2 border-r-2 border-scanner-accent/30 rounded-br-md" />

                    <input
                        ref={fileInputRef}
                        type="file"
                        accept=".jpg,.jpeg,.png"
                        onChange={handleFileChange}
                        className="hidden"
                    />
                </div>

                {/* Feature cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-2xl w-full mt-12 animate-slide-up stagger-4">
                    <div className="glass-card p-5 text-center">
                        <div className="w-10 h-10 rounded-xl bg-scanner-accent/10 flex items-center justify-center mx-auto mb-3">
                            <Zap size={20} className="text-scanner-accent" />
                        </div>
                        <h4 className="font-display text-sm font-semibold text-scanner-text mb-1">
                            Instant Scan
                        </h4>
                        <p className="font-mono text-[11px] text-scanner-text-dim leading-relaxed">
                            Auto-enhance with grayscale + contrast boost
                        </p>
                    </div>

                    <div className="glass-card p-5 text-center">
                        <div className="w-10 h-10 rounded-xl bg-scanner-accent/10 flex items-center justify-center mx-auto mb-3">
                            <Layers size={20} className="text-scanner-accent" />
                        </div>
                        <h4 className="font-display text-sm font-semibold text-scanner-text mb-1">
                            Precise Crop
                        </h4>
                        <p className="font-mono text-[11px] text-scanner-text-dim leading-relaxed">
                            Zoom, rotate & select exactly what you need
                        </p>
                    </div>

                    <div className="glass-card p-5 text-center">
                        <div className="w-10 h-10 rounded-xl bg-scanner-accent/10 flex items-center justify-center mx-auto mb-3">
                            <Shield size={20} className="text-scanner-accent" />
                        </div>
                        <h4 className="font-display text-sm font-semibold text-scanner-text mb-1">
                            100% Private
                        </h4>
                        <p className="font-mono text-[11px] text-scanner-text-dim leading-relaxed">
                            Everything runs in your browser — no uploads
                        </p>
                    </div>
                </div>
            </main>

            {/* Footer */}
            <footer className="px-6 py-4 border-t border-scanner-border text-center">
                <p className="font-mono text-[10px] text-scanner-text-dim uppercase tracking-widest">
                    ScanForge • Built with precision
                </p>
            </footer>
        </div>
    );
}

export default function App() {
    return (
        <ErrorBoundary>
            <AppInner />
        </ErrorBoundary>
    );
}
