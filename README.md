# ScanForge — Document Scanner

**ScanForge** is a privacy-first, fully client-side document scanner web application. It transforms images into crisp, ISO-compliant searchable PDFs directly in your browser without uploading any data to a server.

![ScanForge Preview](https://github.com/Mohamed-Oday/ScanForge/assets/preview.png)

## Features

- **🛡️ 100% Privacy-First**: All processing happens locally in your browser. No files are ever uploaded or stored on a server.
- **🔍 Searchable PDFs**: Uses **Tesseract.js** (WASM) to generate an invisible text layer, making your PDFs searchable (Ctrl+F) and selectable.
- **✂️ Advanced Cropping**: precise cropping with drag-to-resize handles, auto-snap, and aspect ratio presets (A4, 4:3, 16:9, etc.).
- **✨ Sauvola Binarization**: Adaptive thresholding algorithm converts photos into clean, high-contrast black & white documents optimized for printing and OCR.
- **📱 Responsive Design**: Fully optimized for mobile, tablet, and desktop devices.
- **🎨 Modern UI**: Sleek dark mode interface with glassmorphism effects and smooth animations.

## Tech Stack

- **React 18**
- **Vite**
- **Tailwind CSS**
- **Tesseract.js** (Client-side OCR)
- **jsPDF** (PDF generation)
- **react-image-crop** (Cropping UI)

## Getting Started

### Prerequisites

- Node.js (v18 or higher)
- npm or yarn

### Installation

1. Clone the repository:
   ```bash
   git clone https://github.com/Mohamed-Oday/ScanForge.git
   cd ScanForge
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Start the development server:
   ```bash
   npm run dev
   ```

4. Build for production:
   ```bash
   npm run build
   ```

## Usage

1. **Upload**: Drag & drop an image or select from your device.
2. **Crop**: Adjust the crop area using the handles or presets. Rotate if necessary.
3. **Preview & Enhance**: 
   - Toggle **Enhance (Binarize)** for clean B/W output.
   - Toggle **Searchable PDF** to enable/disable OCR.
4. **Download**: Click "Download PDF" to generate and save your file.

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.
