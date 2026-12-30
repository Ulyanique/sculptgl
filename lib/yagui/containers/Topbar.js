import Menu from 'containers/Menu';
import EditStyle from 'utils/EditStyle';

// Vendored a11y patch helper: normalized key name from a
// keyboard event (modern `key` or legacy `which`).
function keyName(ev) {
  if (ev.key !== undefined)
    return ev.key;
  return ({ 13: 'Enter', 27: 'Escape', 32: ' ' })[ev.which];
}

class Topbar {

  constructor(callbackResize) {
    this.domTopbar = document.createElement('div');
    this.domTopbar.className = 'gui-topbar';

    this.domUl = document.createElement('ul');
    this.domTopbar.appendChild(this.domUl);

    this.callbackResize = callbackResize;
    this.uiExtra = {};
  }

  _updateViewportPosition(viewport) {
    var h = this.domTopbar.hidden ? 0 : this.domTopbar.offsetHeight;
    viewport.style.top = h + 'px';
    viewport.style.height = (viewport.clientHeight - h) + 'px';
  }

  _onChangeColor(callback, color) {
    callback(color);
    this.uiExtra.overallColor.setValue(EditStyle._curWidgetColor, true);
    this.uiExtra.widgetColor.setValue(EditStyle._curWidgetColor, true);
    this.uiExtra.backColor.setValue(EditStyle._curBackgroundColor, true);
    this.uiExtra.textColor.setValue(EditStyle._curTextColor, true);
  }

  addMenu(name) {
    var menu = new Menu();
    var li = document.createElement('li');
    // iOS trick to trigger click on hover. Property assignment (not an
    // inline handler attribute) so it survives the pages' CSP.
    li.onclick = function () {};
    li.innerHTML = name || '';
    // Vendored a11y patch: focusable trigger; Enter/Space or a
    // click on the title toggles the dropdown (CSS :focus-within
    // also opens it while tabbing through the items).
    li.tabIndex = 0;
    li.setAttribute('role', 'button');
    li.setAttribute('aria-haspopup', 'true');
    li.setAttribute('aria-expanded', 'false');
    var syncExpanded = function (open) {
      li.setAttribute('aria-expanded', String(open));
    };
    var toggleExpanded = function () {
      syncExpanded(li.classList.toggle('gui-menu-expanded'));
    };
    li.addEventListener('click', function (ev) {
      if (ev.target === li)
        toggleExpanded();
    });
    li.addEventListener('keydown', function (ev) {
      var key = keyName(ev);
      if ((key === 'Enter' || key === ' ') && ev.target === li) {
        ev.preventDefault();
        ev.stopPropagation();
        toggleExpanded();
      } else if (key === 'Escape') {
        ev.stopPropagation();
        if (li.blur) li.blur();
      }
    });
    li.addEventListener('focusin', function () { syncExpanded(true); });
    li.addEventListener('focusout', function (ev) {
      var inside = ev.relatedTarget && li.contains && li.contains(ev.relatedTarget);
      if (!inside)
        syncExpanded(li.classList.contains('gui-menu-expanded'));
    });
    this.domUl.appendChild(li);
    li.appendChild(menu.domUl);
    menu._setDomContainer(li);
    return menu;
  }

  addExtra() {
    var cb = this._onChangeColor;
    var menu = this.addMenu('Extra UI');
    var ext = this.uiExtra;
    menu.addTitle('Overall');
    ext.overallColor = menu.addColor('', EditStyle._curWidgetColor, cb.bind(this, EditStyle.changeOverallColor));

    menu.addTitle('Advanced');
    ext.widgetColor = menu.addColor('Widget', EditStyle._curWidgetColor, cb.bind(this, EditStyle.changeWidgetsColor));
    ext.backColor = menu.addColor('Back', EditStyle._curBackgroundColor, cb.bind(this, EditStyle.changeBackgroundColor));
    ext.textColor = menu.addColor('Text', EditStyle._curTextColor, cb.bind(this, EditStyle.changeTextColor));
    ext.showBorder = menu.addCheckbox('Border', EditStyle._curShowBorder, EditStyle.changeDisplayBoorder);
    return menu;
  }

  setVisibility(visible) {
    this.domTopbar.hidden = !visible;
    this.callbackResize();
  }
}

export default Topbar;
