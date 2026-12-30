# yagui (vendored)

Upstream sources (`src/`) of the `yagui` npm package v2.0.2
(github.com/stephomi/yagui, MIT — see LICENSE), vendored into the repo
because:

1. The published prebuild (`build/yagui.js`) wraps its modules in
   `eval()`, which the app pages' Content-Security-Policy
   (`script-src 'self'` without `'unsafe-eval'`) blocks at runtime.
2. One upstream line set an inline event-handler attribute
   (`li.setAttribute('onclick', 'void(0)')` in `containers/Topbar.js`,
   an iOS hover trick), which CSP also blocks. It is patched here to a
   property assignment (`li.onclick = function () {}`) with an identical
   effect. Search for "iOS trick" to find the patch.

Everything else is verbatim upstream. webpack resolves `yagui` imports
to `lib/yagui/yagui.js` (see `resolve.alias` in webpack.config.js); the
bare specifiers inside (`containers/...`, `widgets/...`, `GuiMain`)
resolve against this directory via `resolve.modules`.
