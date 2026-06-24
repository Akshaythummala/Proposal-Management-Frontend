export const openPdfSmart = async (maybeUrlOrData) => {
  try {
    if (!maybeUrlOrData) return;
    const value = String(maybeUrlOrData || '');
    // If already a data URL (base64), convert to Blob URL then open
    if (value.startsWith('data:application/pdf;base64,')) {
      const b64 = value.split(',')[1] || '';
      const binary = atob(b64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const w = window.open(url, '_blank', 'noopener,noreferrer');
      if (w) w.opener = null;
      setTimeout(() => URL.revokeObjectURL(url), 15000);
      return;
    }
    // Try to fetch and convert to blob -> object URL
    const res = await fetch(value, { mode: 'cors' });
    const blob = await res.blob();
    if (blob && blob.type === 'application/pdf') {
      const url = URL.createObjectURL(blob);
      const w = window.open(url, '_blank', 'noopener,noreferrer');
      if (w) w.opener = null;
      setTimeout(() => URL.revokeObjectURL(url), 15000);
      return;
    }
    // Fallback: try opening the original URL directly
    window.open(value, '_blank', 'noopener,noreferrer');
  } catch (_) {
    try { window.open(String(maybeUrlOrData || ''), '_blank', 'noopener,noreferrer'); } catch {}
  }
};


