/*
 * Small template runtime shared by every app page. No build step, no network.
 *
 * A page holds its markup in <template id="app-template"> and loads app.js, which
 * defines a class extending AppRuntime.View and calls AppRuntime.mount(Class, props).
 * The class is a React component; renderVals() returns the values the template shows.
 *
 * Template syntax: {{ path }} holes in text and attributes, <sc-if value>,
 * <sc-for list as>, on* event handlers and ref.
 * Inside <select>, repeat with <option sc-each="{{ list }}" sc-as="item"> instead: older
 * browsers drop unknown tags such as <sc-for> there, which leaves one blank option.
 * Holes are dotted lookups and literals only, never expressions.
 */
(function () {
  'use strict';
  var React = window.React, ReactDOM = window.ReactDOM;
  var HOLE = /\{\{\s*([^{}]*?)\s*\}\}/g;
  var WHOLE = /^\s*\{\{\s*([^{}]*?)\s*\}\}\s*$/;
  var LITERAL = { 'true': true, 'false': false, 'null': null, 'undefined': undefined };
  var ATTR = {
    'class': 'className', 'for': 'htmlFor', tabindex: 'tabIndex', readonly: 'readOnly',
    maxlength: 'maxLength', minlength: 'minLength', autocomplete: 'autoComplete',
    autofocus: 'autoFocus', inputmode: 'inputMode', enterkeyhint: 'enterKeyHint',
    colspan: 'colSpan', rowspan: 'rowSpan', srcset: 'srcSet', crossorigin: 'crossOrigin'
  };
  // The HTML parser lower-cases attribute names, so restore React's event names.
  var EVENTS = {};
  ('Click DoubleClick Change Input Submit Focus Blur KeyDown KeyUp Scroll Wheel ' +
   'PointerDown PointerMove PointerUp PointerCancel PointerLeave PointerEnter ' +
   'TouchStart TouchMove TouchEnd TouchCancel MouseDown MouseMove MouseUp MouseEnter MouseLeave')
    .split(' ').forEach(function (n) { EVENTS['on' + n.toLowerCase()] = 'on' + n; });

  function lookup(path, scope) {
    if (Object.prototype.hasOwnProperty.call(LITERAL, path)) return LITERAL[path];
    if (/^-?\d+(\.\d+)?$/.test(path)) return Number(path);
    return path.split('.').reduce(function (o, k) { return o == null ? undefined : o[k]; }, scope);
  }

  // Compile a string to a function of the scope. A lone hole keeps its raw type.
  function compileText(src) {
    var whole = WHOLE.exec(src);
    if (whole) return function (s) { return lookup(whole[1], s); };
    if (src.indexOf('{{') < 0) return function () { return src; };
    return function (s) {
      return src.replace(HOLE, function (_, p) { var v = lookup(p, s); return v == null ? '' : String(v); });
    };
  }

  function styleObject(css) {
    if (css == null || typeof css === 'object') return css || undefined;
    var out = {}, depth = 0, start = 0, quote = '', parts = [];
    for (var i = 0; i < css.length; i++) {
      var c = css[i];
      if (quote) { if (c === quote) quote = ''; }
      else if (c === '"' || c === "'") quote = c;
      else if (c === '(') depth++;
      else if (c === ')') depth--;
      else if (c === ';' && !depth) { parts.push(css.slice(start, i)); start = i + 1; }
    }
    parts.push(css.slice(start));
    parts.forEach(function (d) {
      var at = d.indexOf(':');
      if (at < 0) return;
      var name = d.slice(0, at).trim(), value = d.slice(at + 1).trim();
      if (!name || !value) return;
      if (name.slice(0, 2) !== '--') {
        name = name.toLowerCase().replace(/^-ms-/, 'ms-')
          .replace(/-([a-z])/g, function (_, l) { return l.toUpperCase(); });
      }
      out[name] = value;
    });
    return out;
  }

  function attrName(name, isSvg) {
    if (EVENTS[name]) return EVENTS[name];
    if (ATTR[name]) return ATTR[name];
    if (/^(aria|data)-/.test(name)) return name;
    if (isSvg && name.indexOf('-') > 0) {
      return name.replace(/-([a-z])/g, function (_, l) { return l.toUpperCase(); });
    }
    return name;
  }

  function compileChildren(node) {
    var kids = Array.prototype.map.call(node.childNodes, compileNode).filter(Boolean);
    return function (scope) { return kids.map(function (k) { return k(scope); }); };
  }

  function fragment(children, key) {
    return React.createElement.apply(null, [React.Fragment, key == null ? null : { key: key }].concat(children));
  }

  // Render once per list item, with the item in scope under the name `as`.
  function repeat(listSrc, as, render) {
    var list = compileText(listSrc || '');
    as = as || 'item';
    return function (s) {
      return fragment((list(s) || []).map(function (item, i) {
        var inner = Object.create(s);
        inner[as] = item;
        inner.$index = i;
        return fragment(render(inner), i);
      }));
    };
  }

  function compileNode(node) {
    if (node.nodeType === 3) {
      var raw = node.nodeValue;
      if (!raw.trim() && raw.indexOf('\n') >= 0) return null;
      var text = compileText(raw);
      return function (s) {
        var v = text(s);
        return typeof v === 'boolean' || v == null ? null : (typeof v === 'object' && !React.isValidElement(v) ? String(v) : v);
      };
    }
    if (node.nodeType !== 1) return null;
    var tag = node.localName, kids = compileChildren(node);

    if (tag === 'script') return null;
    if (tag === 'sc-if') {
      var cond = compileText(node.getAttribute('value') || '');
      return function (s) { return cond(s) ? fragment(kids(s)) : null; };
    }
    if (tag === 'sc-for') return repeat(node.getAttribute('list'), node.getAttribute('as'), kids);

    var isSvg = node.namespaceURI === 'http://www.w3.org/2000/svg';
    var attrs = Array.prototype.map.call(node.attributes, function (a) {
      return { name: attrName(a.name, isSvg), value: a.value === '' ? function () { return ''; } : compileText(a.value) };
    }).filter(function (a) { return !/^(hint|sc)-/.test(a.name); });
    var BOOL = { disabled: 1, checked: 1, readOnly: 1, autoFocus: 1, hidden: 1, required: 1, selected: 1, multiple: 1 };
    var element = function (s) {
      var props = {};
      attrs.forEach(function (a) {
        var v = a.value(s);
        if (a.name === 'style') v = styleObject(v);
        else if (BOOL[a.name] && v === '') v = true;
        if (v !== undefined) props[a.name] = v;
      });
      if ('value' in props && !props.onChange && /^(input|textarea|select)$/.test(tag)) props.readOnly = true;
      return React.createElement.apply(null, [tag, props].concat(kids(s)));
    };
    if (!node.hasAttribute('sc-each')) return element;
    return repeat(node.getAttribute('sc-each'), node.getAttribute('sc-as'), function (s) { return [element(s)]; });
  }

  var template = null;

  class View extends React.Component {
    renderVals() { return {}; }
    render() { return fragment(template(this.renderVals())); }
  }

  function mount(Component, defaults) {
    var props = Object.assign({}, defaults);
    // A declared prop can be overridden in the URL, e.g. ?nightShift=true
    new URLSearchParams(location.search).forEach(function (v, k) {
      if (k in props) props[k] = Object.prototype.hasOwnProperty.call(LITERAL, v) ? LITERAL[v] : v;
    });
    template = compileChildren(document.getElementById('app-template').content);
    ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(Component, props));
  }

  window.AppRuntime = { View: View, mount: mount };
})();
