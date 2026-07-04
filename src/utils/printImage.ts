/**
 * printImage – prints a single image (data URL or normal URL) directly.
 *
 * Uses a hidden iframe so the browser's native print dialog opens without
 * being blocked by popup blockers. The iframe is removed once printing
 * finishes (or after a safety timeout).
 */
export function printImage(src: string | null) {
  if (!src) return;

  const iframe = document.createElement('iframe');
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  document.body.appendChild(iframe);

  const win = iframe.contentWindow;
  const doc = win?.document;
  if (!win || !doc) {
    iframe.remove();
    return;
  }

  const removeIframe = () => {
    if (iframe.parentNode) iframe.remove();
  };

  doc.open();
  doc.write(
    '<html><head><title>네컷 사진 프린트</title>' +
      '<style>@page{margin:0}html,body{margin:0;padding:0}' +
      'img{width:100%;height:auto;display:block}</style></head>' +
      `<body><img src="${src}" /></body></html>`
  );
  doc.close();

  const run = () => {
    win.focus();
    win.print();
  };

  // Clean up after the print dialog closes, with a safety fallback.
  const fallback = window.setTimeout(removeIframe, 60000);
  win.onafterprint = () => {
    window.clearTimeout(fallback);
    removeIframe();
  };

  const img = doc.querySelector('img');
  if (img && !img.complete) {
    img.onload = run;
    img.onerror = removeIframe;
  } else {
    run();
  }
}
