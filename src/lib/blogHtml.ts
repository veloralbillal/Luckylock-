const ALLOWED_TAGS = new Set([
  "p",
  "br",
  "hr",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "del",
  "mark",
  "blockquote",
  "pre",
  "code",
  "ul",
  "ol",
  "li",
  "a",
  "img",
  "div",
  "span",
  "table",
  "thead",
  "tbody",
  "tr",
  "th",
  "td",
  "figure",
  "figcaption",
]);

const STRIP_WITH_CONTENT_TAGS = new Set([
  "script",
  "style",
  "iframe",
  "object",
  "embed",
  "applet",
  "svg",
  "math",
  "form",
  "noscript",
  "template",
]);

const SAFE_STYLE_PROPS = new Set([
  "color",
  "background-color",
  "background",
  "text-align",
  "font-size",
  "font-weight",
  "font-style",
  "text-decoration",
  "line-height",
  "border",
  "border-left",
  "border-radius",
  "padding",
  "margin",
  "max-width",
  "width",
]);

function isSafeLinkHref(raw: string): boolean {
  const val = raw.trim();
  if (!val) return false;
  if (val.startsWith("/") || val.startsWith("#")) return true;
  try {
    const parsed = new URL(val);
    return parsed.protocol === "https:" || parsed.protocol === "http:" || parsed.protocol === "mailto:";
  } catch {
    return false;
  }
}

function isSafeImageSrc(raw: string): boolean {
  const val = raw.trim();
  if (!val) return false;
  if (val.startsWith("/")) return true;
  if (/^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(val)) {
    return true;
  }
  try {
    const parsed = new URL(val);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function sanitizeInlineStyle(rawStyle: string): string {
  const cleaned: string[] = [];
  for (const decl of rawStyle.split(";")) {
    const colonIdx = decl.indexOf(":");
    if (colonIdx <= 0) continue;
    const prop = decl.slice(0, colonIdx).trim().toLowerCase();
    const val = decl.slice(colonIdx + 1).trim();
    if (!SAFE_STYLE_PROPS.has(prop)) continue;
    const lowerVal = val.toLowerCase();
    if (
      lowerVal.includes("expression") ||
      lowerVal.includes("javascript:") ||
      lowerVal.includes("vbscript:") ||
      lowerVal.includes("url(")
    ) {
      continue;
    }
    cleaned.push(`${prop}: ${val}`);
  }
  return cleaned.join("; ");
}

function cleanNodeTree(node: Node, doc: Document): void {
  const children = Array.from(node.childNodes);
  for (const child of children) {
    if (child.nodeType === Node.COMMENT_NODE) {
      node.removeChild(child);
      continue;
    }
    if (child.nodeType !== Node.ELEMENT_NODE) {
      continue;
    }
    const el = child as HTMLElement;
    const tag = el.tagName.toLowerCase();

    if (STRIP_WITH_CONTENT_TAGS.has(tag)) {
      node.removeChild(el);
      continue;
    }

    if (!ALLOWED_TAGS.has(tag)) {
      // Recursively clean descendants first, then unwrap tag safely
      cleanNodeTree(el, doc);
      while (el.firstChild) {
        node.insertBefore(el.firstChild, el);
      }
      node.removeChild(el);
      continue;
    }

    // Filter attributes
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      const val = attr.value;

      if (name.startsWith("on") || name === "srcdoc") {
        el.removeAttribute(attr.name);
        continue;
      }

      if (name === "style") {
        const safe = sanitizeInlineStyle(val);
        if (safe) el.setAttribute("style", safe);
        else el.removeAttribute("style");
        continue;
      }

      if (name === "class") {
        const safeClass = val.replace(/[^a-zA-Z0-9_\-\s:/]/g, "").trim();
        if (safeClass) el.setAttribute("class", safeClass);
        else el.removeAttribute("class");
        continue;
      }

      if (tag === "a" && name === "href") {
        if (isSafeLinkHref(val)) {
          el.setAttribute("href", val.trim());
          if (/^https?:/i.test(val.trim())) {
            el.setAttribute("target", "_blank");
            el.setAttribute("rel", "noopener noreferrer");
          }
        } else {
          el.removeAttribute("href");
        }
        continue;
      }

      if (tag === "a" && (name === "target" || name === "rel")) {
        continue;
      }

      if (tag === "img" && name === "src") {
        if (isSafeImageSrc(val)) {
          el.setAttribute("src", val.trim());
          el.setAttribute("referrerpolicy", "no-referrer");
        } else {
          el.removeAttribute("src");
        }
        continue;
      }

      if (tag === "img" && (name === "alt" || name === "width" || name === "height")) {
        continue;
      }

      if ((tag === "td" || tag === "th") && (name === "colspan" || name === "rowspan")) {
        if (/^\d+$/.test(val.trim())) continue;
      }

      el.removeAttribute(attr.name);
    }

    if (tag === "img" && !el.getAttribute("src")) {
      node.removeChild(el);
      continue;
    }

    cleanNodeTree(el, doc);
  }
}

export function sanitizeBlogHtmlClient(rawHtml: string): string {
  if (!rawHtml || typeof rawHtml !== "string") return "";
  if (typeof DOMParser === "undefined") {
    return rawHtml.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "");
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div>${rawHtml}</div>`, "text/html");
  const container = doc.body.firstElementChild;
  if (!container) return "";
  cleanNodeTree(container, doc);
  return container.innerHTML;
}

export function markdownToBlogHtml(markdown: string): string {
  const blocks = markdown.trim().split(/\n\n+/);
  return blocks
    .map((block) => {
      const trimmed = block.trim();
      const applyInline = (s: string) =>
        s
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");

      if (trimmed.startsWith("## ")) {
        return `<h2>${applyInline(trimmed.slice(3))}</h2>`;
      }
      if (trimmed.startsWith("# ")) {
        return `<h1>${applyInline(trimmed.slice(2))}</h1>`;
      }
      const lines = trimmed.split("\n");
      if (lines.every((l) => /^\d+\.\s/.test(l.trim()))) {
        const items = lines
          .map((l) => `<li>${applyInline(l.trim().replace(/^\d+\.\s+/, ""))}</li>`)
          .join("");
        return `<ol>${items}</ol>`;
      }
      if (lines.every((l) => /^[-*]\s/.test(l.trim()))) {
        const items = lines
          .map((l) => `<li>${applyInline(l.trim().replace(/^[-*]\s+/, ""))}</li>`)
          .join("");
        return `<ul>${items}</ul>`;
      }
      return `<p>${applyInline(trimmed).replace(/\n/g, "<br />")}</p>`;
    })
    .join("\n");
}
