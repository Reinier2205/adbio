import { hasShareSheet } from './device.js';

// Saves a file. On a phone the share sheet opens, because an app on the iPhone's Home Screen cannot download.
// Call it straight from a tap, or the phone refuses. Returns true when the file is on its way.
export async function saveFile(name, blob) {
  const file = new File([blob], name, { type: blob.type });
  if (hasShareSheet && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (error) {
      if (error.name === 'AbortError') return false; // They closed the sheet.
    }
  }
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  return true;
}
