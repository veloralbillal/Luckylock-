import React, { useMemo } from "react";
import { sanitizeBlogHtmlClient } from "../lib/blogHtml";

interface SafeBlogHtmlViewProps {
  html: string;
  theme?: "dark" | "light";
}

function parseSafeInlineStyle(raw: string | null): React.CSSProperties | undefined {
  if (!raw) return undefined;
  const style: Record<string, string> = {};
  for (const decl of raw.split(";")) {
    const idx = decl.indexOf(":");
    if (idx <= 0) continue;
    const prop = decl.slice(0, idx).trim().toLowerCase();
    const val = decl.slice(idx + 1).trim();
    if (!val) continue;
    const camel = prop.replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase());
    style[camel] = val;
  }
  return Object.keys(style).length > 0 ? (style as React.CSSProperties) : undefined;
}

function renderDomNode(
  node: ChildNode,
  key: string,
  theme: "dark" | "light"
): React.ReactNode {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  const children = Array.from(el.childNodes).map((c, idx) =>
    renderDomNode(c, `${key}-${idx}`, theme)
  );
  const inlineStyle = parseSafeInlineStyle(el.getAttribute("style"));
  const isDark = theme === "dark";

  switch (tag) {
    case "br":
      return <br key={key} />;
    case "hr":
      return (
        <hr
          key={key}
          className={isDark ? "border-white/15 my-4" : "border-slate-200 my-4"}
        />
      );
    case "h1":
      return (
        <h1
          key={key}
          style={inlineStyle}
          className={`text-xl sm:text-2xl font-black tracking-tight pt-2 ${
            isDark ? "text-white" : "text-slate-900"
          }`}
        >
          {children}
        </h1>
      );
    case "h2":
      return (
        <h2
          key={key}
          style={inlineStyle}
          className={`text-lg sm:text-xl font-extrabold tracking-tight pt-2 ${
            isDark ? "text-white" : "text-slate-900"
          }`}
        >
          {children}
        </h2>
      );
    case "h3":
      return (
        <h3
          key={key}
          style={inlineStyle}
          className={`text-base sm:text-lg font-bold tracking-tight pt-1.5 ${
            isDark ? "text-[#FACC15]" : "text-slate-800"
          }`}
        >
          {children}
        </h3>
      );
    case "h4":
    case "h5":
    case "h6":
      return (
        <h4
          key={key}
          style={inlineStyle}
          className={`text-sm sm:text-base font-bold pt-1 ${
            isDark ? "text-purple-200" : "text-slate-800"
          }`}
        >
          {children}
        </h4>
      );
    case "p":
      return (
        <p
          key={key}
          style={inlineStyle}
          className={`text-sm sm:text-[15px] leading-relaxed ${
            isDark ? "text-slate-200/95" : "text-slate-700"
          }`}
        >
          {children}
        </p>
      );
    case "strong":
    case "b":
      return (
        <strong
          key={key}
          style={inlineStyle}
          className={isDark ? "font-bold text-white" : "font-bold text-slate-900"}
        >
          {children}
        </strong>
      );
    case "em":
    case "i":
      return (
        <em key={key} style={inlineStyle} className="italic">
          {children}
        </em>
      );
    case "u":
      return (
        <u key={key} style={inlineStyle} className="underline underline-offset-2">
          {children}
        </u>
      );
    case "s":
    case "del":
      return (
        <s key={key} style={inlineStyle} className="line-through opacity-80">
          {children}
        </s>
      );
    case "mark":
      return (
        <mark
          key={key}
          style={inlineStyle}
          className={
            isDark
              ? "bg-amber-400/25 text-amber-200 px-1 rounded"
              : "bg-amber-200 text-slate-900 px-1 rounded"
          }
        >
          {children}
        </mark>
      );
    case "blockquote":
      return (
        <blockquote
          key={key}
          style={inlineStyle}
          className={`rounded-r-xl border-l-4 pl-4 py-2 my-2 italic text-sm ${
            isDark
              ? "border-[#FACC15] bg-purple-950/35 text-purple-100"
              : "border-indigo-500 bg-indigo-50 text-slate-700"
          }`}
        >
          {children}
        </blockquote>
      );
    case "pre":
      return (
        <pre
          key={key}
          style={inlineStyle}
          className={`rounded-xl p-3.5 overflow-x-auto text-xs font-mono leading-relaxed border ${
            isDark
              ? "bg-[#050A18] border-purple-500/30 text-emerald-300"
              : "bg-slate-900 border-slate-700 text-emerald-300"
          }`}
        >
          {children}
        </pre>
      );
    case "code":
      return (
        <code
          key={key}
          style={inlineStyle}
          className={`px-1.5 py-0.5 rounded font-mono text-xs ${
            isDark
              ? "bg-white/10 text-[#FACC15]"
              : "bg-slate-100 text-indigo-700"
          }`}
        >
          {children}
        </code>
      );
    case "ul":
      return (
        <ul
          key={key}
          style={inlineStyle}
          className={`list-disc pl-5 space-y-1.5 text-sm sm:text-[15px] ${
            isDark ? "text-slate-200" : "text-slate-700"
          }`}
        >
          {children}
        </ul>
      );
    case "ol":
      return (
        <ol
          key={key}
          style={inlineStyle}
          className={`list-decimal pl-5 space-y-1.5 text-sm sm:text-[15px] ${
            isDark ? "text-slate-200" : "text-slate-700"
          }`}
        >
          {children}
        </ol>
      );
    case "li":
      return (
        <li key={key} style={inlineStyle} className="leading-relaxed">
          {children}
        </li>
      );
    case "a": {
      const href = el.getAttribute("href") || "#";
      const external = /^https?:/i.test(href);
      return (
        <a
          key={key}
          href={href}
          target={external ? "_blank" : undefined}
          rel={external ? "noopener noreferrer" : undefined}
          style={inlineStyle}
          className={`underline underline-offset-2 font-semibold ${
            isDark
              ? "text-[#FACC15] hover:text-amber-300"
              : "text-indigo-600 hover:text-indigo-800"
          }`}
        >
          {children}
        </a>
      );
    }
    case "img": {
      const src = el.getAttribute("src");
      if (!src) return null;
      return (
        <img
          key={key}
          src={src}
          alt={el.getAttribute("alt") || "Blog image"}
          referrerPolicy="no-referrer"
          style={inlineStyle}
          className="max-w-full h-auto rounded-2xl border border-white/15 my-2 shadow-md"
        />
      );
    }
    case "table":
      return (
        <div key={key} className="overflow-x-auto my-2 rounded-xl border border-white/15">
          <table
            style={inlineStyle}
            className={`w-full text-left text-xs sm:text-sm border-collapse ${
              isDark ? "text-slate-200" : "text-slate-700"
            }`}
          >
            {children}
          </table>
        </div>
      );
    case "thead":
      return (
        <thead
          key={key}
          className={isDark ? "bg-purple-950/60 text-white" : "bg-slate-100 text-slate-900"}
        >
          {children}
        </thead>
      );
    case "tbody":
      return <tbody key={key}>{children}</tbody>;
    case "tr":
      return (
        <tr
          key={key}
          className={isDark ? "border-b border-white/10" : "border-b border-slate-200"}
        >
          {children}
        </tr>
      );
    case "th":
      return (
        <th key={key} style={inlineStyle} className="px-3 py-2 font-bold">
          {children}
        </th>
      );
    case "td":
      return (
        <td key={key} style={inlineStyle} className="px-3 py-2">
          {children}
        </td>
      );
    case "figure":
      return (
        <figure key={key} style={inlineStyle} className="my-3 space-y-1.5">
          {children}
        </figure>
      );
    case "figcaption":
      return (
        <figcaption
          key={key}
          style={inlineStyle}
          className={`text-xs text-center ${isDark ? "text-slate-400" : "text-slate-500"}`}
        >
          {children}
        </figcaption>
      );
    case "div":
      return (
        <div key={key} style={inlineStyle} className="space-y-2">
          {children}
        </div>
      );
    case "span":
      return (
        <span key={key} style={inlineStyle}>
          {children}
        </span>
      );
    default:
      return <React.Fragment key={key}>{children}</React.Fragment>;
  }
}

export function SafeBlogHtmlView({ html, theme = "dark" }: SafeBlogHtmlViewProps) {
  const nodes = useMemo(() => {
    const clean = sanitizeBlogHtmlClient(html);
    if (!clean) return [];
    if (typeof DOMParser === "undefined") return [];
    const doc = new DOMParser().parseFromString(`<div>${clean}</div>`, "text/html");
    const root = doc.body.firstElementChild;
    if (!root) return [];
    return Array.from(root.childNodes);
  }, [html]);

  return (
    <div className="space-y-3.5 break-words">
      {nodes.map((node, idx) => renderDomNode(node, `bnode-${idx}`, theme))}
    </div>
  );
}
