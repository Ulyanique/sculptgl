// Page boot script shared by all index templates (dev / release / website).
// Kept as an external file instead of an inline <script> so the pages can
// run under a strict Content-Security-Policy (script-src 'self').
// Copied next to index.html by webpack (CopyWebpackPlugin).

window.sketchfabOAuth2Config = {
  hostname: 'sketchfab.com',
  client_id: 'OWoAmrd1QCS9wB54Ly17rMl2i5AHGvDNfmN4pEUH',
  // The website build is served from a fixed production path; everywhere
  // else resolve authSuccess.html next to this page. (Resolving against
  // location.href also copes with query strings / hashes in the URL.)
  redirect_uri: window.location.hostname === 'stephaneginier.com'
    ? 'https://stephaneginier.com/sculptgl/authSuccess.html'
    : new URL('authSuccess.html', window.location.href).href
};

// The editor is a fullscreen canvas app: suppress the browser context menu
// (previously an inline `oncontextmenu` attribute, which CSP forbids).
window.addEventListener('contextmenu', (event) => {
  event.preventDefault();
});

// Google Analytics bootstrap, only on pages that load gtag.js (the website
// build). Defines the usual queueing stub when the async loader has not
// executed yet; a no-op everywhere else.
if (document.querySelector('script[src*="googletagmanager.com/gtag"]')) {
  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function gtag() { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('config', 'G-FPR5XYHC13');
}

window.addEventListener('load', () => {
  const app = new window.SculptGL();
  app.start();
});
