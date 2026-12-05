/*
 * Prints an HTML document (the leave form) through a hidden frame, ported from the GAS app's print.ts.
 * The browser's print dialog can also save it as a PDF.
 */
export function printHtml(html: string): void {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  if (!doc) {
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();
  const go = () => {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    setTimeout(() => frame.remove(), 60_000);
  };
  // Wait for images (e-signatures) to load before printing.
  if (doc.readyState === 'complete') {
    setTimeout(go, 150);
  } else {
    frame.onload = () => setTimeout(go, 150);
  }
}
