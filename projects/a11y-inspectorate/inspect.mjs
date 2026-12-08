#!/usr/bin/env node
// The Accessibility Inspectorate (Gallery CXLIX), by Dusty.
// The Inspector of Kindly Doorways tours every HTML page in the museum and files a report.
// Read-only by design: this file only ever reads. No packages, no browser, Node standard library.
//
//   node projects/a11y-inspectorate/inspect.mjs            full report, wing by wing
//   node projects/a11y-inspectorate/inspect.mjs --summary  the short version (for the Basement)
//   node projects/a11y-inspectorate/inspect.mjs --page index.html
//   node projects/a11y-inspectorate/inspect.mjs --json
//   --root DIR   inspect a different museum (the tests use this)

import { readFileSync, readdirSync, lstatSync, existsSync } from "node:fs";
import { join, relative, resolve, dirname, sep } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = resolve(HERE, "..", "..");

// Folders the Inspector does not tour: machinery, scratch paper, and her own fixtures.
const SKIP_DIRS = new Set([".git", "node_modules", "work", "scratch", "temp", "test-fixtures", "__pycache__", "fixtures"]);
const SKIP_PATHS = new Set(["projects/a11y-inspectorate"]);

// ---------------------------------------------------------------- colour maths

const NAMED = { white: "#ffffff", black: "#000000", red: "#ff0000", lime: "#00ff00", blue: "#0000ff",
  yellow: "#ffff00", cyan: "#00ffff", aqua: "#00ffff", magenta: "#ff00ff", fuchsia: "#ff00ff",
  gray: "#808080", grey: "#808080", silver: "#c0c0c0", maroon: "#800000", green: "#008000",
  navy: "#000080", olive: "#808000", purple: "#800080", teal: "#008080", orange: "#ffa500" };

/** Parse a CSS colour into [r,g,b] (0-255), or null if it isn't a simple opaque colour. */
export function parseColour(value) {
  if (!value) return null;
  let v = String(value).trim().toLowerCase();
  if (NAMED[v]) v = NAMED[v];
  let m = v.match(/^#([0-9a-f]{3,8})$/);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join("");
    if (h.length !== 6 && h.length !== 8) return null;
    if (h.length === 8 && h.slice(6) !== "ff") return null; // translucent: depends on what's behind
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  }
  m = v.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)\s*(?:[,/]\s*([\d.]+%?))?\s*\)$/);
  if (m) {
    if (m[4] !== undefined) {
      const a = m[4].endsWith("%") ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
      if (a < 1) return null;
    }
    return [m[1], m[2], m[3]].map(Number);
  }
  return null;
}

export function luminance([r, g, b]) {
  const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** WCAG 2 contrast ratio between two colours (strings or rgb arrays). */
export function contrastRatio(a, b) {
  const ca = Array.isArray(a) ? a : parseColour(a);
  const cb = Array.isArray(b) ? b : parseColour(b);
  if (!ca || !cb) return null;
  const [hi, lo] = [luminance(ca), luminance(cb)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// ---------------------------------------------------------------- a small HTML tokenizer

const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
const RAW = new Set(["script", "style", "textarea", "title"]);

function parseAttrs(s) {
  const attrs = {};
  const re = /([^\s"'<>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let m;
  while ((m = re.exec(s))) attrs[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? "";
  return attrs;
}

const decode = (s) => s.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
  .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&[a-z]+;/gi, "x");

/** Tokenize HTML into {type:"open"|"close"|"text", ...} with line numbers. */
export function tokenize(html) {
  const tokens = [];
  let i = 0, line = 1;
  const advance = (to) => { for (let k = i; k < to; k++) if (html.charCodeAt(k) === 10) line++; i = to; };
  while (i < html.length) {
    const lt = html.indexOf("<", i);
    if (lt === -1) { tokens.push({ type: "text", text: html.slice(i), line }); break; }
    if (lt > i) { tokens.push({ type: "text", text: html.slice(i, lt), line }); advance(lt); }
    if (html.startsWith("<!--", i)) { const e = html.indexOf("-->", i + 4); advance(e === -1 ? html.length : e + 3); continue; }
    if (html[i + 1] === "!" || html[i + 1] === "?") { const e = html.indexOf(">", i); advance(e === -1 ? html.length : e + 1); continue; }
    const m = /^<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/.exec(html.slice(i, i + 20000));
    if (!m) { tokens.push({ type: "text", text: "<", line }); advance(i + 1); continue; }
    const name = m[2].toLowerCase(), startLine = line;
    advance(i + m[0].length);
    if (m[1]) { tokens.push({ type: "close", name, line: startLine }); continue; }
    const attrs = parseAttrs(m[3].replace(/\/\s*$/, ""));
    tokens.push({ type: "open", name, attrs, line: startLine, selfClosing: /\/\s*$/.test(m[3]) });
    if (RAW.has(name)) {
      const close = html.toLowerCase().indexOf(`</${name}`, i);
      const end = close === -1 ? html.length : close;
      tokens.push({ type: "raw", parent: name, text: html.slice(i, end), line });
      advance(end);
    }
  }
  return tokens;
}

/** Build a tiny tree so we can ask "what text is inside this button?" */
export function buildTree(tokens) {
  const root = { name: "#root", attrs: {}, children: [], parent: null };
  let cur = root;
  for (const t of tokens) {
    if (t.type === "open") {
      const node = { name: t.name, attrs: t.attrs, children: [], parent: cur, line: t.line };
      cur.children.push(node);
      if (!VOID.has(t.name) && !t.selfClosing) cur = node;
    } else if (t.type === "close") {
      let n = cur;
      while (n && n.name !== t.name) n = n.parent;
      if (n && n.parent) cur = n.parent;
    } else {
      cur.children.push({ name: t.type === "raw" ? "#raw" : "#text", text: t.text, parent: cur });
    }
  }
  return root;
}

function* walk(node) {
  for (const c of node.children || []) { yield c; yield* walk(c); }
}

/** Accessible-ish text of a subtree: text, img alt, aria-labels, svg <title>. */
function accessibleText(node) {
  let out = "";
  for (const c of node.children || []) {
    if (c.name === "#text") out += decode(c.text);
    else if (c.name === "#raw") { if (c.parent.name === "title") out += c.text; }
    else if (c.attrs["aria-hidden"] === "true") continue;
    else if (c.attrs["aria-label"]) out += " " + c.attrs["aria-label"];
    else if (c.name === "img" || (c.name === "input" && c.attrs.type === "image")) out += " " + (c.attrs.alt || "");
    else out += " " + accessibleText(c);
  }
  return out.replace(/\s+/g, " ").trim();
}

function hasAncestor(node, name) {
  for (let p = node.parent; p; p = p.parent) if (p.name === name) return true;
  return false;
}

// ---------------------------------------------------------------- CSS

const stripCssComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, "");

/** Flatten CSS into {selector, decls, atRule} rules, keeping @media context. */
export function cssRules(css) {
  css = stripCssComments(css);
  const rules = [];
  const stack = [];
  let buf = "", i = 0;
  for (; i < css.length; i++) {
    const ch = css[i];
    if (ch === "{") { stack.push(buf.trim()); buf = ""; }
    else if (ch === "}") {
      const sel = stack.pop();
      if (sel !== undefined && buf.trim() && !sel.startsWith("@")) {
        rules.push({ selector: sel, decls: parseDecls(buf), atRule: stack.filter((s) => s.startsWith("@")).join(" ") });
      }
      buf = "";
    } else if (ch === ";" && stack.length && stack[stack.length - 1].startsWith("@") && !buf.includes(":")) buf = "";
    else buf += ch;
  }
  return rules;
}

export function parseDecls(text) {
  const decls = {};
  for (const part of text.split(";")) {
    const k = part.indexOf(":");
    if (k < 0) continue;
    const prop = part.slice(0, k).trim().toLowerCase();
    if (!/^[-a-z]+$/.test(prop)) continue;
    decls[prop] = part.slice(k + 1).replace(/!important/i, "").trim();
  }
  return decls;
}

/** Resolve var(--x) against the page's top-level custom properties, then parse as a colour. */
function resolveColour(value, vars, depth = 0) {
  if (!value || depth > 5) return null;
  const vm = value.match(/^var\(\s*(--[\w-]+)\s*(?:,\s*(.+))?\)$/);
  if (vm) return resolveColour(vars[vm[1]] ?? vm[2], vars, depth + 1);
  return parseColour(value) ? value : null;
}

/** Background shorthand: only a plain colour counts (gradients and images depend on too much). */
function backgroundColour(decls) {
  if (decls["background-color"]) return decls["background-color"];
  const bg = decls.background;
  if (!bg || /gradient|url\(/i.test(bg)) return null;
  const parts = bg.split(/\s+(?![^(]*\))/);
  return parts.length === 1 ? parts[0] : parts.find((p) => parseColour(p) || /^var\(/.test(p)) ?? null;
}

// ---------------------------------------------------------------- the inspection

const SERIOUS = "serious", MODERATE = "moderate", GENTLE = "gentle";

export const CHECKS = {
  "lang": "The <html> element says what language the page speaks",
  "title": "The page has a <title>",
  "zoom": "The viewport lets visitors pinch to zoom",
  "img-alt": "Every <img> has alt text (alt=\"\" for decoration)",
  "control-name": "Every button and link has something a screen reader can say",
  "input-label": "Every form field has a label",
  "reduced-motion": "Animated pages listen to prefers-reduced-motion",
  "autoplay": "Nothing starts making noise or moving on its own",
  "focus-outline": "Focus rings aren't removed without a :focus-visible replacement",
  "tabindex": "No positive tabindex shuffling the keyboard order",
  "contrast": "Text colours are readable on their backgrounds (WCAG 4.5:1)",
  "headings": "Headings don't skip levels",
};

function localResource(pageAbs, href, root) {
  if (!href || /^(?:[a-z]+:)?\/\//i.test(href) || /^(data|blob|javascript|mailto):/i.test(href)) return null;
  const clean = href.split(/[?#]/)[0];
  if (!clean) return null;
  const abs = clean.startsWith("/") ? join(root, clean) : resolve(dirname(pageAbs), clean);
  if (!abs.startsWith(root + sep)) return null; // stay inside the museum
  try {
    const st = lstatSync(abs);
    if (!st.isFile() || st.size > 2_000_000) return null;
    return readFileSync(abs, "utf8");
  } catch { return null; }
}

/** Inspect one page's HTML. Returns {findings, facts}. pageAbs/root are used to read linked CSS/JS. */
export function inspectHtml(html, { pageAbs = null, root = null } = {}) {
  const tokens = tokenize(html);
  const tree = buildTree(tokens);
  const findings = [];
  const add = (check, severity, message, line) => findings.push({ check, severity, message, ...(line ? { line } : {}) });

  const nodes = [...walk(tree)];
  const elements = nodes.filter((n) => !n.name.startsWith("#"));
  const isFragment = !/^\s*<!doctype/i.test(html) && !elements.some((n) => n.name === "html" || n.name === "body" || n.name === "head");

  // Collect CSS and JS: inline blocks, style attributes, and local linked files.
  let css = "", js = "";
  const inlineStyles = [];
  for (const n of nodes) {
    if (n.name === "#raw" && n.parent.name === "style") css += "\n" + n.text;
    if (n.name === "#raw" && n.parent.name === "script") {
      const type = (n.parent.attrs.type || "").toLowerCase();
      if (!type || /javascript|module/.test(type)) js += "\n" + n.text;
    }
  }
  for (const el of elements) {
    if (el.attrs.style) inlineStyles.push({ el, decls: parseDecls(el.attrs.style) });
    if (pageAbs && root) {
      if (el.name === "link" && /stylesheet/i.test(el.attrs.rel || "")) css += "\n" + (localResource(pageAbs, el.attrs.href, root) ?? "");
      if (el.name === "script" && el.attrs.src) js += "\n" + (localResource(pageAbs, el.attrs.src, root) ?? "");
    }
  }
  const rules = cssRules(css);

  if (!isFragment) {
    // lang
    const htmlEl = elements.find((n) => n.name === "html");
    if (!htmlEl || !(htmlEl.attrs.lang || "").trim()) add("lang", SERIOUS, "<html> has no lang, so a screen reader must guess the accent", htmlEl?.line);
    // title
    const titleEl = elements.find((n) => n.name === "title");
    if (!titleEl || !accessibleText(titleEl)) add("title", MODERATE, "no <title>: the tab and the screen reader have nothing to call this page");
  }

  // viewport zoom
  for (const el of elements) {
    if (el.name !== "meta" || (el.attrs.name || "").toLowerCase() !== "viewport") continue;
    const c = (el.attrs.content || "").toLowerCase().replace(/\s/g, "");
    if (/user-scalable=(no|0)(,|$)/.test(c)) add("zoom", SERIOUS, "viewport says user-scalable=no: visitors can't pinch to zoom", el.line);
    const mx = c.match(/maximum-scale=([\d.]+)/);
    if (mx && parseFloat(mx[1]) < 2) add("zoom", SERIOUS, `viewport caps zoom at maximum-scale=${mx[1]}`, el.line);
  }

  // images
  for (const el of elements) {
    if (el.name === "img" && !("alt" in el.attrs) && el.attrs["aria-hidden"] !== "true" && el.attrs.role !== "presentation" && !el.attrs["aria-label"])
      add("img-alt", SERIOUS, `<img src="${short(el.attrs.src)}"> has no alt`, el.line);
  }

  // buttons and links
  for (const el of elements) {
    if (el.name !== "button" && !(el.name === "a" && "href" in el.attrs)) continue;
    if (el.attrs["aria-hidden"] === "true" || el.attrs.hidden !== undefined) continue;
    if (el.attrs["aria-label"]?.trim() || el.attrs["aria-labelledby"] || el.attrs.title?.trim()) continue;
    if (accessibleText(el)) continue;
    if (el.attrs.id && js.includes(el.attrs.id)) {
      add("control-name", GENTLE, `<${el.name} id="${el.attrs.id}"> is empty in the HTML (its script may fill it in)`, el.line);
    } else {
      const what = el.name === "a" ? `<a href="${short(el.attrs.href)}">` : "<button>";
      add("control-name", SERIOUS, `${what} has no text, aria-label or title`, el.line);
    }
  }

  // form fields
  const labelFor = new Set(elements.filter((n) => n.name === "label" && n.attrs.for).map((n) => n.attrs.for));
  for (const el of elements) {
    if (!["input", "select", "textarea"].includes(el.name)) continue;
    const type = (el.attrs.type || "text").toLowerCase();
    if (el.name === "input" && ["hidden"].includes(type)) continue;
    if (el.name === "input" && ["submit", "reset", "button"].includes(type)) {
      if (!(el.attrs.value || el.attrs["aria-label"] || el.attrs.title) && type === "button")
        add("input-label", SERIOUS, `<input type="button"> has no value or aria-label`, el.line);
      continue;
    }
    if (el.name === "input" && type === "image") { if (!el.attrs.alt) add("input-label", SERIOUS, `<input type="image"> has no alt`, el.line); continue; }
    if (el.attrs["aria-label"]?.trim() || el.attrs["aria-labelledby"] || el.attrs.title?.trim()) continue;
    if (el.attrs.id && labelFor.has(el.attrs.id)) continue;
    if (hasAncestor(el, "label")) continue;
    const hint = el.attrs.placeholder ? ` (a placeholder, "${short(el.attrs.placeholder)}", is not a label)` : "";
    add("input-label", SERIOUS, `<${el.name}${el.name === "input" ? ` type="${type}"` : ""}${el.attrs.id ? ` id="${el.attrs.id}"` : ""}> has no label${hint}`, el.line);
  }

  // reduced motion
  const usesCssAnimation = /@keyframes|(^|[;{\s])animation(-name)?\s*:/m.test(stripCssComments(css)) || inlineStyles.some((s) => s.decls.animation || s.decls["animation-name"]);
  const usesJsAnimation = /requestAnimationFrame|\.animate\s*\(/.test(js);
  const handlesMotion = /prefers-reduced-motion/.test(css + js + html);
  if ((usesCssAnimation || usesJsAnimation) && !handlesMotion) {
    const how = [usesCssAnimation && "CSS animations", usesJsAnimation && "requestAnimationFrame"].filter(Boolean).join(" and ");
    add("reduced-motion", MODERATE, `moves (${how}) but never asks about prefers-reduced-motion`);
  }

  // autoplay
  for (const el of elements) {
    if ((el.name === "audio" || el.name === "video") && "autoplay" in el.attrs) {
      const quiet = el.name === "video" && "muted" in el.attrs;
      add("autoplay", quiet ? MODERATE : SERIOUS, `<${el.name} autoplay${quiet ? " muted" : ""}> starts by itself${quiet ? " (muted, but it still moves)" : ""}`, el.line);
    }
  }

  // focus outline. Rules only for paper (@media print) can't hide a focus ring, and neither can a
  // rule whose elements can never take focus. "Can't" is a static guess, so when unsure: a gentle note.
  const removesOutline = rules.filter((r) => (/^(none|0(px)?)$/i.test(r.decls.outline || "") || /^none$/i.test(r.decls["outline-style"] || "")) && !printOnly(r.atRule));
  if (removesOutline.length) {
    const replaces = (r) => !/^(none|0(px)?)$/i.test(r.decls.outline || "") || ["box-shadow", "border", "border-color", "background", "background-color", "text-decoration"].some((k) => r.decls[k] && r.decls[k] !== "none");
    const hasVisible = rules.some((r) => /:focus-visible/.test(r.selector) && replaces(r));
    const hasFocusStyle = rules.some((r) => /:focus\b(?!-)/.test(r.selector) && !removesOutline.includes(r) && (r.decls.outline || r.decls["box-shadow"] || r.decls.border));
    if (!hasVisible && !hasFocusStyle) {
      const verdicts = removesOutline.map((r) => ({ r, v: focusability(r.selector, elements, js) }));
      const sure = verdicts.find((x) => x.v === "yes"), maybe = verdicts.find((x) => x.v === "maybe");
      if (sure) add("focus-outline", SERIOUS, `outline: none on "${short(sure.r.selector, 40)}" with no :focus-visible to replace it`);
      else if (maybe) add("focus-outline", GENTLE, `outline: none on "${short(maybe.r.selector, 40)}" with no :focus-visible (probably nothing focusable, but a script might make it so)`);
    }
  }

  // positive tabindex
  for (const el of elements) {
    const t = parseInt(el.attrs.tabindex, 10);
    if (t > 0) add("tabindex", MODERATE, `<${el.name} tabindex="${t}"> reorders the keyboard tour`, el.line);
  }

  // contrast: custom properties from top-level :root/html/body, then same-rule colour/background pairs
  const vars = {};
  for (const r of rules) {
    if (r.atRule) continue;
    if (!/^(:root|html|body)(\s*,\s*(:root|html|body))*$/.test(r.selector)) continue;
    for (const [k, v] of Object.entries(r.decls)) if (k.startsWith("--")) vars[k] = v;
  }
  const pairs = [];
  for (const r of rules) {
    if (/prefers-contrast|forced-colors|print/.test(r.atRule)) continue;
    pairs.push({ where: `"${short(r.selector, 40)}"${r.atRule ? ` (${short(r.atRule, 30)})` : ""}`, decls: r.decls });
  }
  for (const s of inlineStyles) pairs.push({ where: `<${s.el.name} style> (line ${s.el.line})`, decls: s.decls });
  const seen = new Set();
  for (const p of pairs) {
    const fg = resolveColour(p.decls.color, vars);
    const bg = resolveColour(backgroundColour(p.decls), vars);
    if (!fg || !bg || (p.decls["background-image"] && p.decls["background-image"] !== "none")) continue;
    const ratio = contrastRatio(fg, bg);
    if (ratio === null || ratio >= 4.5 || ratio < 1.05) continue; // ~1:1 is a swatch or a cursor block, not text
    const key = `${fg}|${bg}`;
    if (seen.has(key)) continue;
    seen.add(key);
    add("contrast", ratio < 3 ? SERIOUS : MODERATE, `${fg} on ${bg} is ${ratio.toFixed(2)}:1 in ${p.where}${ratio >= 3 ? " (fine for large text only)" : ""}`);
  }

  // headings
  let prev = 0;
  for (const el of elements) {
    const m = /^h([1-6])$/.exec(el.name);
    if (!m) continue;
    const lvl = +m[1];
    if (prev && lvl > prev + 1) add("headings", MODERATE, `<h${lvl}> follows <h${prev}>, skipping a step`, el.line);
    prev = lvl;
  }

  return { findings, facts: { fragment: isFragment, elements: elements.length, linkedCss: rules.length } };
}

/** True when the at-rule context is only for print: "@media print" or "@media only print and (...)". */
export function printOnly(atRule) {
  return /@media\s+(only\s+)?print\s*(and\b[^,]*)?(\s@|$)/i.test(atRule || "");
}

// Elements a keyboard can reach without any help.
const FOCUSABLE = new Set(["a", "button", "input", "select", "textarea", "summary", "iframe", "area", "audio", "video", "details", "object", "embed"]);
const canFocus = (el) => FOCUSABLE.has(el.name) || "tabindex" in el.attrs || ("contenteditable" in el.attrs && el.attrs.contenteditable !== "false");

/** Parse the subject (last compound) of a selector into {tag, ids, classes, attrs}, or null if too clever. */
function selectorSubject(sel) {
  sel = sel.replace(/::?[\w-]+\((?:[^()]|\([^()]*\))*\)/g, (m) => /^:(not|where|is|has)\(/.test(m) ? "" : m); // drop :not()/:is() and friends
  const last = sel.trim().split(/\s*[\s>+~]\s*(?![^\[]*\])/).pop();
  const m = /^(\*|[a-zA-Z][\w-]*)?((?:[.#][\w-]+|\[[^\]]*\]|::?[\w-]+(?:\([^)]*\))?)*)$/.exec(last);
  if (!m) return null;
  const subject = { tag: m[1] && m[1] !== "*" ? m[1].toLowerCase() : null, ids: [], classes: [], attrs: [], pseudos: [] };
  for (const p of m[2].match(/[.#][\w-]+|\[[^\]]*\]|::?[\w-]+(?:\([^)]*\))?/g) || []) {
    if (p[0] === ".") subject.classes.push(p.slice(1));
    else if (p[0] === "#") subject.ids.push(p.slice(1));
    else if (p[0] === "[") subject.attrs.push(p.slice(1, -1).split(/[~|^$*]?=/)[0].trim().toLowerCase());
    else subject.pseudos.push(p.toLowerCase());
  }
  return subject;
}

/**
 * Could anything this selector matches take keyboard focus? "yes", "no" or "maybe".
 * Only "no" when every part of the selector list names elements that exist in the HTML,
 * none of them focusable, and no script on the page hands out tabindex or contenteditable.
 */
export function focusability(selector, elements, js = "") {
  let verdict = "no";
  for (const part of selector.split(/,(?![^(]*\))/)) {
    const s = selectorSubject(part);
    if (!s) { verdict = "maybe"; continue; }
    if (s.pseudos.some((p) => /^:focus/.test(p)) || s.attrs.some((a) => a === "tabindex" || a === "contenteditable") || (s.tag && FOCUSABLE.has(s.tag))) return "yes";
    if (s.pseudos.some((p) => p.startsWith("::"))) continue; // a pseudo-element never takes focus itself
    if (!s.tag && !s.ids.length && !s.classes.length) { verdict = "maybe"; continue; } // * or [attr]: too broad to be sure
    const matches = elements.filter((el) => (!s.tag || el.name === s.tag)
      && s.ids.every((id) => el.attrs.id === id)
      && s.classes.every((c) => (el.attrs.class || "").split(/\s+/).includes(c))
      && s.attrs.every((a) => a in el.attrs));
    if (matches.some(canFocus)) return "yes";
    if (!matches.length && !(s.tag && !s.ids.length && !s.classes.length)) verdict = "maybe"; // made by a script, perhaps
  }
  if (verdict === "no" && /tabindex|tabIndex|contenteditable|contentEditable/.test(js)) verdict = "maybe";
  return verdict;
}

function short(s, n = 32) {
  s = String(s ?? "").replace(/\s+/g, " ");
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
}

// ---------------------------------------------------------------- marks

export const MARKS = ["Exemplary", "Kindly", "A few loose floorboards", "Needs a ramp"];

export function markFor(findings) {
  const serious = findings.filter((f) => f.severity === SERIOUS).length;
  const moderate = findings.filter((f) => f.severity === MODERATE).length;
  if (serious >= 3) return "Needs a ramp";
  if (serious || moderate > 2) return "A few loose floorboards";
  if (moderate) return "Kindly";
  return "Exemplary";
}

// ---------------------------------------------------------------- touring the museum

export function findPages(root) {
  const pages = [];
  const visit = (dir) => {
    let entries;
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const e of entries) {
      const abs = join(dir, e.name);
      const rel = relative(root, abs).split(sep).join("/");
      if (e.isSymbolicLink()) continue;
      if (e.isDirectory()) {
        if (SKIP_DIRS.has(e.name) || SKIP_PATHS.has(rel) || e.name.startsWith(".")) continue;
        visit(abs);
      } else if (e.isFile() && /\.html?$/i.test(e.name)) pages.push(rel);
    }
  };
  visit(root);
  return pages;
}

export function wingOf(rel) {
  const parts = rel.split("/");
  if (parts.length === 1) return "The Front Hall";
  if (parts[0] === "projects") return parts[1];
  return parts[0];
}

export function inspectPage(root, rel) {
  const abs = resolve(root, rel);
  const html = readFileSync(abs, "utf8");
  const { findings, facts } = inspectHtml(html, { pageAbs: abs, root });
  return { page: rel, wing: wingOf(rel), mark: facts.fragment && !findings.length ? "Exemplary" : markFor(findings), fragment: facts.fragment, findings };
}

export function tour(root, only = null) {
  const pages = only ? [only] : findPages(root);
  const reports = pages.map((p) => inspectPage(root, p));
  const marks = Object.fromEntries(MARKS.map((m) => [m, 0]));
  const byCheck = Object.fromEntries(Object.keys(CHECKS).map((c) => [c, { findings: 0, pages: 0 }]));
  for (const r of reports) {
    marks[r.mark]++;
    const checks = new Set();
    for (const f of r.findings) { byCheck[f.check].findings++; checks.add(f.check); }
    for (const c of checks) byCheck[c].pages++;
  }
  return { inspected: reports.length, marks, byCheck, reports };
}

// ---------------------------------------------------------------- the report

function painter(useColour) {
  const c = (code) => (s) => (useColour ? `\x1b[${code}m${s}\x1b[0m` : s);
  return { bold: c(1), dim: c(2), red: c(31), yellow: c(33), green: c(32), cyan: c(36) };
}

const MARK_NOTE = {
  "Exemplary": "every doorway wide and kindly lit",
  "Kindly": "a welcoming place, with a step or two to smooth",
  "A few loose floorboards": "somebody will trip; nothing a hammer can't fix",
  "Needs a ramp": "some visitors can't get in at all yet",
};

function plural(n, word) { return `${n} ${word}${n === 1 ? "" : "s"}`; }

export function renderReport(result, { summary = false, colour = false } = {}) {
  const p = painter(colour);
  const sev = { serious: p.red("!!"), moderate: p.yellow(" !"), gentle: p.dim(" ~") };
  const markColour = { "Exemplary": p.green, "Kindly": p.cyan, "A few loose floorboards": p.yellow, "Needs a ramp": p.red };
  const out = [];
  out.push(p.bold("THE ACCESSIBILITY INSPECTORATE, Gallery CXLIX"));
  out.push(`The Inspector of Kindly Doorways has toured ${plural(result.inspected, "page")}. She wipes her spectacles.`);
  out.push("");

  if (!summary) {
    const wings = new Map();
    for (const r of result.reports) { if (!wings.has(r.wing)) wings.set(r.wing, []); wings.get(r.wing).push(r); }
    for (const [wing, reps] of wings) {
      out.push(p.bold(`== ${wing} ==`));
      for (const r of reps) {
        out.push(`  ${r.page}  ${markColour[r.mark](`[${r.mark}]`)}${r.fragment ? p.dim(" (a fragment, not a whole page)") : ""}`);
        for (const f of r.findings) out.push(`    ${sev[f.severity]} ${f.check}: ${f.message}${f.line ? p.dim(` (line ${f.line})`) : ""}`);
      }
      out.push("");
    }
  }

  out.push(p.bold("Marks awarded"));
  for (const m of MARKS) out.push(`  ${markColour[m](m.padEnd(24))} ${String(result.marks[m]).padStart(4)}  ${p.dim(MARK_NOTE[m])}`);
  out.push("");
  out.push(p.bold("What she found most often"));
  const ranked = Object.entries(result.byCheck).filter(([, v]) => v.findings).sort((a, b) => b[1].pages - a[1].pages || b[1].findings - a[1].findings);
  if (!ranked.length) out.push("  Nothing at all. She is quite moved and has to sit down.");
  for (const [c, v] of ranked) out.push(`  ${c.padEnd(15)} ${plural(v.pages, "page").padStart(10)}, ${plural(v.findings, "note").padEnd(10)} ${p.dim(CHECKS[c])}`);
  out.push("");
  if (summary && result.reports.length > 1) {
    const worst = [...result.reports].sort((a, b) => sevScore(b) - sevScore(a)).filter((r) => sevScore(r) > 0).slice(0, 5);
    if (worst.length) {
      out.push(p.bold("Doorways she'd mend first"));
      for (const r of worst) out.push(`  ${r.page}  ${markColour[r.mark](`[${r.mark}]`)} ${p.dim(`${plural(r.findings.length, "note")}`)}`);
      out.push("");
    }
  }
  const exemplary = result.marks["Exemplary"];
  out.push(`"${exemplary} of ${result.inspected} doorways are exemplary. The rest are loved, and love can be taught to hold a door."`);
  out.push(p.dim("This was a reading, not a repair: the Inspector touched nothing. She also can't see what scripts build after the page loads."));
  return out.join("\n");
}

function sevScore(r) {
  return r.findings.reduce((s, f) => s + (f.severity === SERIOUS ? 10 : f.severity === MODERATE ? 3 : 0), 0);
}

// ---------------------------------------------------------------- command line

function main(argv) {
  const args = { root: DEFAULT_ROOT, page: null, summary: false, json: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--summary") args.summary = true;
    else if (a === "--json") args.json = true;
    else if (a === "--page") args.page = argv[++i];
    else if (a === "--root") args.root = resolve(argv[++i] ?? ".");
    else if (a === "--no-color" || a === "--no-colour") args.noColour = true;
    else if (a === "-h" || a === "--help") {
      console.log("usage: inspect.mjs [--summary] [--json] [--page PATH] [--root DIR] [--no-color]");
      return 0;
    } else { console.error(`The Inspector doesn't know "${a}". Try --help.`); return 2; }
  }
  let page = null;
  if (args.page) {
    const abs = resolve(args.page);
    const fromRoot = resolve(args.root, args.page);
    const pick = existsSync(fromRoot) ? fromRoot : abs;
    if (!pick.startsWith(args.root + sep) || !existsSync(pick)) {
      console.error(`The Inspector can't find ${args.page} inside the museum.`);
      return 2;
    }
    page = relative(args.root, pick).split(sep).join("/");
  }
  const result = tour(args.root, page);
  if (args.json) { console.log(JSON.stringify(result, null, 2)); return 0; }
  const colour = process.stdout.isTTY && !process.env.NO_COLOR && !args.noColour && process.env.TERM !== "dumb";
  console.log(renderReport(result, { summary: args.summary, colour }));
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
