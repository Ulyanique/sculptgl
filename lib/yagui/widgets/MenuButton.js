import BaseWidget from 'widgets/BaseWidget';

class MenuButton extends BaseWidget {

  constructor(callbackOrObject, shortcutOrKey, shortcut) {
    super();

    var callback = callbackOrObject;
    if (callback && typeof callback !== 'function') callback = callbackOrObject[shortcutOrKey].bind(callbackOrObject);
    else shortcut = shortcutOrKey;

    this.domSpan = document.createElement('span');
    this.domSpan.className = 'shortcut';
    this.domSpan.innerHTML = shortcut || '';

    this.setCallback(callback);
  }

  _setDomContainer(container) {
    this.domContainer = container;
    container.addEventListener('click', this._onClick.bind(this));
    // Vendored a11y patch: menu rows are click-only li elements;
    // make them focusable and activatable by Enter/Space.
    container.tabIndex = 0;
    container.setAttribute('role', 'menuitem');
    container.addEventListener('keydown', this._onKeyDown.bind(this));
  }

  _onKeyDown(ev) {
    var key = ev.key;
    if (key === undefined)
      key = ({ 13: 'Enter', 27: 'Escape', 32: ' ' })[ev.which];
    if (key === 'Enter' || key === ' ') {
      ev.preventDefault();
      ev.stopPropagation();
      this._onClick();
    } else if (key === 'Escape') {
      ev.stopPropagation();
      if (this.domContainer.blur) this.domContainer.blur();
    }
  }

  _onClick() {
    if (this.callback) this.callback();
  }
}

export default MenuButton;
