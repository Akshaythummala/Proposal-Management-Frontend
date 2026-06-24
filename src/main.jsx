// Note: StrictMode can double-invoke effects causing duplicate API calls in dev
// import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App.jsx'
import './index.css'
import newWatermark from './assets/new_watermark.png'

// Suppress findDOMNode warnings from react-quill library (before React loads)
const originalError = console.error;
const originalWarn = console.warn;
const originalInfo = console.info;
const originalLog = console.log;

const suppressWarnings = (args) => {
  const message = args[0];
  if (typeof message === 'string' && message.includes('findDOMNode')) {
    return true; // Suppress
  }
  return false;
};

console.error = (...args) => {
  if (!suppressWarnings(args)) {
    originalError.apply(console, args);
  }
};

console.warn = (...args) => {
  if (!suppressWarnings(args)) {
    originalWarn.apply(console, args);
  }
};

console.info = (...args) => {
  if (!suppressWarnings(args)) {
    originalInfo.apply(console, args);
  }
};

console.log = (...args) => {
  if (!suppressWarnings(args)) {
    originalLog.apply(console, args);
  }
};

// Ensure favicon uses watermark logo
// Create a properly sized square favicon canvas to prevent distortion
(() => {
  try {
    // Remove existing favicon links
    const existingIcons = document.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]');
    existingIcons.forEach(icon => icon.remove());
    
    // Create a canvas to ensure square aspect ratio
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = function() {
      try {
        const canvas = document.createElement('canvas');
        const size = 32; // Use 32x32 for favicon
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        
        // Calculate dimensions to maintain aspect ratio and center the image
        const imgAspect = img.width / img.height;
        let drawWidth = size;
        let drawHeight = size;
        let offsetX = 0;
        let offsetY = 0;
        
        if (imgAspect > 1) {
          // Image is wider than tall
          drawHeight = size / imgAspect;
          offsetY = (size - drawHeight) / 2;
        } else {
          // Image is taller than wide
          drawWidth = size * imgAspect;
          offsetX = (size - drawWidth) / 2;
        }
        
        // Fill with transparent background
        ctx.clearRect(0, 0, size, size);
        
        // Draw image centered, maintaining aspect ratio
        ctx.drawImage(img, offsetX, offsetY, drawWidth, drawHeight);
        
        // Convert to data URL and set as favicon
        const dataUrl = canvas.toDataURL('image/png');
        
        // Create 32x32 favicon
        const link32 = document.createElement('link');
        link32.setAttribute('rel', 'icon');
        link32.setAttribute('type', 'image/png');
        link32.setAttribute('sizes', '32x32');
        link32.setAttribute('href', dataUrl);
        document.head.appendChild(link32);
        
        // Create 16x16 favicon (scale down the canvas)
        const canvas16 = document.createElement('canvas');
        canvas16.width = 16;
        canvas16.height = 16;
        const ctx16 = canvas16.getContext('2d');
        ctx16.drawImage(canvas, 0, 0, 16, 16);
        const dataUrl16 = canvas16.toDataURL('image/png');
        
        const link16 = document.createElement('link');
        link16.setAttribute('rel', 'icon');
        link16.setAttribute('type', 'image/png');
        link16.setAttribute('sizes', '16x16');
        link16.setAttribute('href', dataUrl16);
        document.head.appendChild(link16);
        
        // Create apple-touch-icon
        const appleIcon = document.createElement('link');
        appleIcon.setAttribute('rel', 'apple-touch-icon');
        appleIcon.setAttribute('href', dataUrl);
        document.head.appendChild(appleIcon);
      } catch (e) {
        console.warn('Failed to create canvas favicon, using original:', e);
        // Fallback to original image
        const link = document.createElement('link');
        link.setAttribute('rel', 'icon');
        link.setAttribute('type', 'image/png');
        link.setAttribute('href', newWatermark);
        document.head.appendChild(link);
      }
    };
    img.onerror = function() {
      // Fallback to original image if loading fails
      const link = document.createElement('link');
      link.setAttribute('rel', 'icon');
      link.setAttribute('type', 'image/png');
      link.setAttribute('href', newWatermark);
      document.head.appendChild(link);
    };
    img.src = newWatermark;
  } catch (e) {
    console.warn('Failed to setup favicon:', e);
  }
})();

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
)