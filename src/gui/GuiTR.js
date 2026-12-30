import getOptionsURL from 'misc/getOptionsURL';
import english from 'gui/tr/english';

// Locales load lazily: english is bundled as the always-available
// fallback, every other locale is a separate webpack chunk fetched
// on demand via loadLanguage(). Keys missing from the selected
// locale (or locales not loaded yet) fall back to english strings,
// so TR() works synchronously at any moment; callers that render
// UI (Scene.start, GuiConfig switching) await the locale first so
// first paint already uses the right language.

var loaders = {
  '日本語': () => import(/* webpackChunkName: 'locale-japanese' */ 'gui/tr/japanese'),
  '中文': () => import(/* webpackChunkName: 'locale-chinese' */ 'gui/tr/chinese'),
  '한국어': () => import(/* webpackChunkName: 'locale-korean' */ 'gui/tr/korean'),
  'русский': () => import(/* webpackChunkName: 'locale-russian' */ 'gui/tr/russian'),
  'turkish': () => import(/* webpackChunkName: 'locale-turkish' */ 'gui/tr/turkish'),
  'svenska': () => import(/* webpackChunkName: 'locale-swedish' */ 'gui/tr/swedish'),
  'français': () => import(/* webpackChunkName: 'locale-french' */ 'gui/tr/french'),
  'deutsch': () => import(/* webpackChunkName: 'locale-german' */ 'gui/tr/german'),
  'italiano': () => import(/* webpackChunkName: 'locale-italian' */ 'gui/tr/italian')
};

var loading = {}; // name -> Promise<dict>; entry dropped on failure so a retry can re-fetch

var GuiTR = function (key) {
  var dict = GuiTR.languages[GuiTR.select];
  var str = (dict && dict[key]) || GuiTR.languages.english[key];
  if (typeof str === 'string')
    return str;
  if (typeof str === 'function')
    return str.apply(this, Array.prototype.slice.call(arguments, 1));
  console.error('No TR found for : ' + key);
  return key;
};

// Display names in combobox order (english first). Static so the
// language menu can be built before any locale has loaded.
GuiTR.names = ['english', '日本語', '中文', '한국어', 'русский', 'turkish', 'svenska', 'français', 'deutsch', 'italiano'];

// Loaded dictionaries by display name; english is bundled, the
// rest are registered by loadLanguage() as they arrive.
GuiTR.languages = {
  'english': english
};

GuiTR.isLoaded = function (name) {
  return !!GuiTR.languages[name];
};

// Loads (once) and registers a locale; resolves to its dictionary.
// Concurrent/repeat calls share the same fetch. Rejects for
// unknown names and on chunk load failure (retryable).
GuiTR.loadLanguage = function (name) {
  if (GuiTR.languages[name])
    return Promise.resolve(GuiTR.languages[name]);
  if (!loaders[name])
    return Promise.reject(new Error('Unknown language: ' + name));
  if (!loading[name]) {
    loading[name] = loaders[name]().then(
      (m) => m.default,
      (err) => { delete loading[name]; throw err; });
  }
  return loading[name].then((dict) => {
    GuiTR.languages[name] = dict;
    return dict;
  });
};

// Ensures the currently selected locale is loaded; never rejects
// (on failure TR() simply keeps falling back to english).
GuiTR.ensureSelected = function () {
  return GuiTR.loadLanguage(GuiTR.select).then(() => {}, () => {});
};

GuiTR.select = 'english';
var language = window.navigator.language || window.navigator.userLanguage;
if (language) language = language.substr(0, 2);
if (language === 'ja') GuiTR.select = '日本語';
else if (language === 'zh') GuiTR.select = '中文';
else if (language === 'ko') GuiTR.select = '한국어';
else if (language === 'tr') GuiTR.select = 'turkish';
else if (language === 'sv') GuiTR.select = 'svenska';
else if (language === 'fr') GuiTR.select = 'français';
else if (language === 'de') GuiTR.select = 'deutsch';

switch (getOptionsURL().language) {
case 'english':
  GuiTR.select = 'english';
  break;
case 'chinese':
  GuiTR.select = '中文';
  break;
case 'korean':
  GuiTR.select = '한국어';
  break;
case 'japanese':
  GuiTR.select = '日本語';
  break;
case 'russian':
  GuiTR.select = 'русский';
  break;
case 'turkish':
  GuiTR.select = 'turkish';
  break;
case 'swedish':
  GuiTR.select = 'svenska';
  break;
case 'french':
  GuiTR.select = 'français';
  break;
case 'german':
  GuiTR.select = 'deutsch';
  break;
case 'italian':
  GuiTR.select = 'italiano';
  break;
}

export default GuiTR;
