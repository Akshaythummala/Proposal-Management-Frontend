# Frontend Logo Setup Instructions

This document explains how to add your company logos to the frontend application.

## Logo File Locations

Place your logo files in the following directory:
```
proposalapp_UAT_frontend/src/assets/
```

## Required Logo Files

### 1. Main Logo (Sidebar & Header)
**File name:** `new_top_logo1.png` (or `.jpg`)
**Usage:** 
- Appears in the sidebar navigation
- Appears in the ProspectViewer sidebar
- Appears in the SignComplete page header

**Recommended specifications:**
- Format: JPG or PNG
- Aspect ratio: Flexible (will be scaled to fit)
- Size: Optimized for web (under 200KB recommended)

### 2. Watermark Logo (Auth Pages & Header)
**File name:** `new_watermark.png` (or `.jpg`)
**Usage:**
- Appears on Sign In, Sign Up, and Reset Password pages
- Appears in the ProspectViewer header
- Used as the browser favicon

**Recommended specifications:**
- Format: PNG (with transparency preferred)
- Aspect ratio: Square or near-square works best
- Size: Optimized for web (under 100KB recommended)

## Where Logos Appear

### 1. **Layout Component** (`src/layout/Layout.jsx`)
- **Location:** Sidebar navigation
- **Logo:** `new_top_logo1.png`
- **Size:** Height 80px, width auto

### 2. **Sign In Page** (`src/pages/SignIn.jsx`)
- **Location:** Top of auth card
- **Logo:** `new_watermark.png`
- **Size:** Responsive, contained within logo icon area

### 3. **Sign Up Page** (`src/pages/SignUp.jsx`)
- **Location:** Top of auth card
- **Logo:** `new_watermark.png`
- **Size:** Responsive, contained within logo icon area

### 4. **Reset Password Page** (`src/pages/ResetPassword.jsx`)
- **Location:** Top of auth card
- **Logo:** `new_watermark.png`
- **Size:** Responsive, contained within logo icon area

### 5. **Sign Complete Page** (`src/pages/SignComplete.jsx`)
- **Location:** Header bar
- **Logo:** `new_top_logo1.png`
- **Size:** Height 50px, max width 200px

### 6. **Prospect Viewer** (`src/pages/ProspectViewer.jsx`)
- **Location:** 
  - Sidebar header (main logo)
  - Top header bar (watermark logo)
- **Logos:** 
  - `new_top_logo1.png` (sidebar)
  - `new_watermark.png` (header)
- **Size:** 
  - Sidebar: Height 60px
  - Header: Height 32px, max width 120px

### 7. **Browser Favicon**
- **Location:** Browser tab icon
- **Logo:** `new_watermark.png`
- **Generated:** Automatically from watermark logo via `main.jsx`
- **Sizes:** 16x16 and 32x32 pixels

## How to Replace Logos

1. **Replace the files:**
   - Replace `new_top_logo1.png` with your main logo
   - Replace `new_watermark.png` with your watermark/icon logo

2. **Keep the same file names:**
   - The code references these specific file names
   - If you use different names, update the imports in the component files

3. **Optimize your images:**
   - Use image optimization tools to reduce file size
   - Ensure images load quickly for better user experience

4. **Test the application:**
   - Check all pages where logos appear
   - Verify logos display correctly on different screen sizes
   - Ensure favicon appears in browser tab

## File Format Recommendations

- **Main Logo:** JPG for photos, PNG for graphics with transparency
- **Watermark/Icon:** PNG with transparency for best results
- **File Size:** Keep under 200KB for main logo, under 100KB for watermark

## Notes

- Logos are imported as static assets in React
- The favicon is automatically generated from the watermark logo
- All logos use `objectFit: 'contain'` to maintain aspect ratio
- Logos will scale responsively based on container size

