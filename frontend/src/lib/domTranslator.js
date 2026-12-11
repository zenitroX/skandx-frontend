/**
 * Swaps English UI text for a translation, in place, under a root element.
 *
 * Only text-node values and a few attributes change; the element tree React
 * owns is never restructured, so reconciliation keeps working. When React
 * writes new English text into a node, the observer sees it and translates it.
 * Anything inside an element with translate="no" is left alone.
 */

const ATTRIBUTES = ['placeholder', 'aria-label', 'title', 'alt'];
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'CODE', 'PRE', 'SVG']);

// node -> { original: English text, shown: value we last wrote }
const textState = new WeakMap();
// element -> { [attr]: { original, shown } }
const attrState = new WeakMap();

const normalize = (text) => text.replace(/\s+/g, ' ').trim();

function isSkipped(el) {
  for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
    if (SKIP_TAGS.has(node.tagName.toUpperCase())) return true;
    if (node.getAttribute('translate') === 'no' || node.isContentEditable) return true;
    // Material icon ligatures are text ("search", "close"); translating them breaks the icon.
    if (node.classList.contains('material-icons-outlined') || node.classList.contains('material-icons')) return true;
  }
  return false;
}

function lookup(dict, english) {
  const key = normalize(english);
  return key && Object.prototype.hasOwnProperty.call(dict, key) ? dict[key] : null;
}

function translateText(node, dict) {
  const state = textState.get(node);
  // A value we did not write means React (or the user) put new English here.
  const original = state && node.nodeValue === state.shown ? state.original : node.nodeValue;
  const translated = lookup(dict, original);
  if (!translated) {
    if (state && node.nodeValue === state.shown) node.nodeValue = original;
    textState.delete(node);
    return;
  }
  const lead = original.match(/^\s*/)[0];
  const trail = original.match(/\s*$/)[0];
  const shown = `${lead}${translated}${trail}`;
  textState.set(node, { original, shown });
  if (node.nodeValue !== shown) node.nodeValue = shown;
}

function translateAttributes(el, dict) {
  let states = attrState.get(el);
  for (const attr of ATTRIBUTES) {
    const value = el.getAttribute(attr);
    if (value == null) continue;
    const prev = states?.[attr];
    const original = prev && value === prev.shown ? prev.original : value;
    const translated = lookup(dict, original);
    if (!translated) {
      if (prev && value === prev.shown) el.setAttribute(attr, original);
      if (states) delete states[attr];
      continue;
    }
    if (!states) attrState.set(el, (states = {}));
    states[attr] = { original, shown: translated };
    if (value !== translated) el.setAttribute(attr, translated);
  }
}

function walk(root, dict) {
  if (root.nodeType === 3) {
    if (!isSkipped(root.parentElement)) translateText(root, dict);
    return;
  }
  if (root.nodeType !== 1 || isSkipped(root)) return;
  translateAttributes(root, dict);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (node.nodeType === 1) {
        return isSkipped(node) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
      }
      return node.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
    },
  });
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === 3) translateText(node, dict);
    else translateAttributes(node, dict);
  }
}

/** Translate everything under `root` with `dict` and keep it translated. Returns a stop function. */
export function startTranslating(root, dict) {
  walk(root, dict);
  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === 'characterData') {
        if (!isSkipped(m.target.parentElement)) translateText(m.target, dict);
      } else if (m.type === 'attributes') {
        if (!isSkipped(m.target)) translateAttributes(m.target, dict);
      } else {
        m.addedNodes.forEach((node) => walk(node, dict));
      }
    }
  });
  observer.observe(root, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ATTRIBUTES,
  });
  return () => observer.disconnect();
}

/** Put back the English text everywhere under `root`. */
export function restoreEnglish(root) {
  walk(root, {});
}
