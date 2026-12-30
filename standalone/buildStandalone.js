const { packager } = require('@electron/packager');

// https://www.electronjs.org/docs/latest/api/packager
// NOTE: Electron >= 44 no longer publishes ia32 builds, so x64 only
// (the previous ia32+ x64 config would fail to download an ia32 dist).
packager({
  dir: '.',
  out: '.',
  name: 'SculptGL',
  prune: true, // ignore devDependencies
  all: false, // not all platform
  arch: ['x64'],
  platform: 'win32',
  asar: false, // no electron archive
  overwrite: true, // overwrite output
  ignore: [/\\b(buildStandalone)/]
}).then(function (appPaths) {
  console.log('Packaged:', appPaths.join(', '));
}).catch(function (err) {
  console.error(err);
  process.exit(1);
});
