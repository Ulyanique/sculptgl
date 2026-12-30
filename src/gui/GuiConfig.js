import TR from 'gui/GuiTR';

class GuiConfig {

  constructor(guiParent, ctrlGui) {
    this._ctrlGui = ctrlGui;
    this._menu = null; // ui menu
    this.init(guiParent);
  }

  init(guiParent) {
    // config stuffs (names are static; locale dicts load lazily)
    this._langs = TR.names.slice();
    this._menu = guiParent.addMenu('Language');
    this._menu.addCombobox('', this._langs.indexOf(TR.select), this.onLangChange.bind(this), this._langs);
  }

  onLangChange(value) {
    var name = this._langs[parseInt(value, 10)];
    // Load first, then switch + rebuild; a newer choice
    // supersedes this one while its chunk is in flight.
    this._pendingLang = name;
    var self = this;
    TR.loadLanguage(name).then(function () {
      if (self._pendingLang !== name)
        return;
      TR.select = name;
      self._ctrlGui.initGui();
    }, function (err) {
      console.error(err);
    });
  }
}

export default GuiConfig;
