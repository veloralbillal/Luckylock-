import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  Bold,
  CheckCircle2,
  Code2,
  Database,
  Edit3,
  Eye,
  FileText,
  Heading1,
  Heading2,
  Image as ImageIcon,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  Loader2,
  MessageSquare,
  PaintBucket,
  PenTool,
  Plus,
  Quote,
  RefreshCw,
  RemoveFormatting,
  Save,
  Search,
  Send,
  Sparkles,
  Strikethrough,
  Trash2,
  Underline,
  Upload,
  X,
} from "lucide-react";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiRequest } from "../../lib/api";
import { markdownToBlogHtml, sanitizeBlogHtmlClient } from "../../lib/blogHtml";
import { emitRealtimeEvent, useRealtimeEvents } from "../../lib/realtime";
import type { BlogContentMode, BlogPostRecord, BlogPostStatus } from "../../types/lottery";
import { SafeBlogHtmlView } from "../SafeBlogHtmlView";
import { useToast } from "../ToastProvider";

interface AdminBlogWorkspaceProps {
  defaultAuthor?: string;
  onChanged?: () => void;
}

interface AdminBlogListResponse {
  success: boolean;
  posts: BlogPostRecord[];
  stats: {
    total: number;
    published: number;
    drafts: number;
    totalViews: number;
    totalComments: number;
  };
}

const DEFAULT_BANNER_IMAGE = "/assets/aistudio/file_0000000061a48211bbd812eeabf34d07_633be4a5.png";
const CATEGORY_PRESETS = [
  "Draws & Fairness",
  "Shop & Digital",
  "Agent Tips",
  "Platform Updates",
];

function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function AdminBlogWorkspace({
  defaultAuthor = "System Administrator",
  onChanged,
}: AdminBlogWorkspaceProps) {
  const { showToast } = useToast();

  // List state
  const [loading, setLoading] = useState(true);
  const [posts, setPosts] = useState<BlogPostRecord[]>([]);
  const [stats, setStats] = useState({
    total: 0,
    published: 0,
    drafts: 0,
    totalViews: 0,
    totalComments: 0,
  });
  const [statusFilter, setStatusFilter] = useState<"all" | BlogPostStatus>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [syncingSql, setSyncingSql] = useState(false);

  // Editor state (Blogger-like workspace)
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editorMode, setEditorMode] = useState<"compose" | "html">("compose");
  const [previewModalPost, setPreviewModalPost] = useState<{
    title: string;
    highlightPhrase?: string;
    category: string;
    author: string;
    date: string;
    readTime: string;
    imageUrl: string;
    html: string;
    highlights: string[];
    calloutTitle: string;
    calloutBody: string;
  } | null>(null);

  // Form fields
  const [title, setTitle] = useState("");
  const [highlightPhrase, setHighlightPhrase] = useState("");
  const [slug, setSlug] = useState("");
  const [category, setCategory] = useState("Platform Updates");
  const [excerpt, setExcerpt] = useState("");
  const [author, setAuthor] = useState(defaultAuthor);
  const [readTime, setReadTime] = useState("");
  const [imageUrl, setImageUrl] = useState(DEFAULT_BANNER_IMAGE);
  const [status, setStatus] = useState<BlogPostStatus>("published");
  const [htmlContent, setHtmlContent] = useState("<p></p>");
  const [highlightsText, setHighlightsText] = useState("");
  const [calloutTitle, setCalloutTitle] = useState("");
  const [calloutBody, setCalloutBody] = useState("");
  const [saving, setSaving] = useState(false);

  // Compose toolbar popovers
  const [linkPopoverOpen, setLinkPopoverOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("https://");
  const [linkText, setLinkText] = useState("");
  const [imgPopoverOpen, setImgPopoverOpen] = useState(false);
  const [inlineImgUrl, setInlineImgUrl] = useState("");
  const [inlineImgAlt, setInlineImgAlt] = useState("");

  const composeRef = useRef<HTMLDivElement | null>(null);
  const htmlTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const savedSelectionRef = useRef<Range | null>(null);

  const loadPosts = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await apiRequest<AdminBlogListResponse>("/api/admin/blog/posts");
        setPosts(Array.isArray(res.posts) ? res.posts : []);
        if (res.stats) setStats(res.stats);
      } catch (err) {
        if (!silent) {
          showToast(err instanceof Error ? err.message : "Failed to load blog posts.", "error");
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [showToast]
  );

  const handleSyncSqlTables = async () => {
    if (syncingSql) return;
    setSyncingSql(true);
    try {
      const res = await apiRequest<{
        success: boolean;
        syncedToMysql?: boolean;
        message: string;
      }>("/api/admin/blog/sync-sql", { method: "POST" });
      showToast(res.message, res.syncedToMysql ? "success" : "info");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not sync SQL tables.", "error");
    } finally {
      setSyncingSql(false);
    }
  };

  useEffect(() => {
    void loadPosts(false);
  }, [loadPosts]);

  useRealtimeEvents(["blog:updated"], () => {
    void loadPosts(true);
  });

  // Sync contentEditable HTML when entering compose mode or opening a post
  useEffect(() => {
    if (editorOpen && editorMode === "compose" && composeRef.current) {
      const safe = sanitizeBlogHtmlClient(htmlContent);
      if (composeRef.current.innerHTML !== safe) {
        composeRef.current.innerHTML = safe || "<p><br></p>";
      }
    }
  }, [editorOpen, editorMode]); // intentionally not depending on htmlContent to avoid caret reset

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return posts.filter((p) => {
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      if (categoryFilter !== "All" && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.excerpt.toLowerCase().includes(q) ||
        p.author.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [posts, statusFilter, categoryFilter, searchQuery]);

  const allCategories = useMemo(() => {
    const set = new Set(CATEGORY_PRESETS);
    for (const p of posts) {
      if (p.category) set.add(p.category);
    }
    return ["All", ...Array.from(set)];
  }, [posts]);

  const openNewPost = () => {
    setEditingPostId(null);
    setEditorMode("compose");
    setTitle("");
    setHighlightPhrase("");
    setSlug("");
    setCategory("Platform Updates");
    setExcerpt("");
    setAuthor(defaultAuthor);
    setReadTime("");
    setImageUrl(DEFAULT_BANNER_IMAGE);
    setStatus("published");
    setHtmlContent("<p>Start writing your article here...</p>");
    setHighlightsText("Fully Verified Update\nCommunity First Transparency");
    setCalloutTitle("");
    setCalloutBody("");
    setLinkPopoverOpen(false);
    setImgPopoverOpen(false);
    setEditorOpen(true);
  };

  const openEditPost = (post: BlogPostRecord) => {
    const initialHtml =
      post.contentMode === "markdown"
        ? markdownToBlogHtml(post.content)
        : sanitizeBlogHtmlClient(post.content);
    setEditingPostId(post.id);
    setEditorMode(post.contentMode === "html" ? "html" : "compose");
    setTitle(post.title);
    setHighlightPhrase(post.highlightPhrase || "");
    setSlug(post.slug);
    setCategory(post.category || "Platform Updates");
    setExcerpt(post.excerpt || "");
    setAuthor(post.author || defaultAuthor);
    setReadTime(post.readTime || "");
    setImageUrl(post.imageUrl || DEFAULT_BANNER_IMAGE);
    setStatus(post.status || "published");
    setHtmlContent(initialHtml || "<p></p>");
    setHighlightsText((post.highlights || []).join("\n"));
    setCalloutTitle(post.calloutTitle || "");
    setCalloutBody(post.calloutBody || "");
    setLinkPopoverOpen(false);
    setImgPopoverOpen(false);
    setEditorOpen(true);
  };

  const getCurrentEditorHtml = (): string => {
    if (editorMode === "compose" && composeRef.current) {
      return sanitizeBlogHtmlClient(composeRef.current.innerHTML);
    }
    return sanitizeBlogHtmlClient(htmlContent);
  };

  const handleSwitchMode = (nextMode: "compose" | "html") => {
    if (nextMode === editorMode) return;
    if (editorMode === "compose" && composeRef.current) {
      const sanitized = sanitizeBlogHtmlClient(composeRef.current.innerHTML);
      setHtmlContent(sanitized);
    } else if (editorMode === "html") {
      const sanitized = sanitizeBlogHtmlClient(htmlContent);
      setHtmlContent(sanitized);
    }
    setLinkPopoverOpen(false);
    setImgPopoverOpen(false);
    setEditorMode(nextMode);
  };

  const saveSelection = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && composeRef.current?.contains(sel.anchorNode)) {
      savedSelectionRef.current = sel.getRangeAt(0).cloneRange();
    }
  };

  const restoreSelection = () => {
    const sel = window.getSelection();
    if (sel && savedSelectionRef.current) {
      sel.removeAllRanges();
      sel.addRange(savedSelectionRef.current);
    }
  };

  const execFormat = (command: string, value?: string) => {
    if (editorMode !== "compose" || !composeRef.current) return;
    composeRef.current.focus();
    restoreSelection();
    document.execCommand(command, false, value);
    setHtmlContent(sanitizeBlogHtmlClient(composeRef.current.innerHTML));
    saveSelection();
  };

  const insertHtmlIntoEditor = (snippet: string) => {
    if (editorMode === "html") {
      const textarea = htmlTextareaRef.current;
      if (textarea) {
        const start = textarea.selectionStart ?? htmlContent.length;
        const end = textarea.selectionEnd ?? htmlContent.length;
        const next = htmlContent.slice(0, start) + "\n" + snippet + "\n" + htmlContent.slice(end);
        setHtmlContent(next);
        setTimeout(() => {
          textarea.focus();
          const pos = start + snippet.length + 2;
          textarea.setSelectionRange(pos, pos);
        }, 20);
      } else {
        setHtmlContent((prev) => `${prev}\n${snippet}`);
      }
      return;
    }

    if (composeRef.current) {
      composeRef.current.focus();
      restoreSelection();
      document.execCommand("insertHTML", false, snippet);
      setHtmlContent(sanitizeBlogHtmlClient(composeRef.current.innerHTML));
      saveSelection();
    }
  };

  const handleInsertLink = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUrl = linkUrl.trim();
    if (!/^https?:\/\//i.test(cleanUrl) && !cleanUrl.startsWith("/") && !cleanUrl.startsWith("#")) {
      showToast("Enter a valid URL starting with https://, http://, or /", "error");
      return;
    }
    const label = linkText.trim() || cleanUrl;
    const html = `<a href="${escapeHtmlText(cleanUrl)}">${escapeHtmlText(label)}</a>`;
    insertHtmlIntoEditor(html);
    setLinkPopoverOpen(false);
    setLinkUrl("https://");
    setLinkText("");
  };

  const handleInsertInlineImage = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSrc = inlineImgUrl.trim();
    if (
      !cleanSrc ||
      (!/^https?:\/\//i.test(cleanSrc) &&
        !cleanSrc.startsWith("/assets/") &&
        !cleanSrc.startsWith("data:image/"))
    ) {
      showToast("Provide a valid image URL or upload an image file.", "error");
      return;
    }
    const alt = inlineImgAlt.trim() || "Blog illustration";
    const html = `<figure><img src="${escapeHtmlText(cleanSrc)}" alt="${escapeHtmlText(alt)}" /><figcaption>${escapeHtmlText(alt)}</figcaption></figure><p></p>`;
    insertHtmlIntoEditor(html);
    setImgPopoverOpen(false);
    setInlineImgUrl("");
    setInlineImgAlt("");
  };

  const handleImageFileUpload = (
    file: File | undefined,
    target: "cover" | "inline"
  ) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      showToast("Please select a valid PNG, JPG, GIF, or WebP image.", "error");
      return;
    }
    if (file.size > 1_500_000) {
      showToast("Image file must be under 1.5 MB.", "error");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        if (target === "cover") {
          setImageUrl(reader.result);
          showToast("Cover image loaded!", "success");
        } else {
          setInlineImgUrl(reader.result);
          showToast("Inline image ready to insert!", "success");
        }
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSavePost = async (targetStatus: BlogPostStatus) => {
    const cleanTitle = title.trim();
    if (cleanTitle.length < 3) {
      showToast("Please enter a post title (at least 3 characters).", "error");
      return;
    }

    const latestHtml = getCurrentEditorHtml();
    const plain = latestHtml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    if (plain.length < 5 && latestHtml.length < 5) {
      showToast("Please write some content before saving.", "error");
      return;
    }
    setStatus(targetStatus);

    const parsedHighlights = highlightsText
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 8);

    const contentMode: BlogContentMode = editorMode === "html" ? "html" : "rich";

    setSaving(true);
    try {
      const payload = {
        title: cleanTitle,
        highlightPhrase: highlightPhrase.trim(),
        slug: slug.trim(),
        category: category.trim() || "Platform Updates",
        excerpt: excerpt.trim(),
        contentMode,
        content: latestHtml,
        highlights: parsedHighlights,
        calloutTitle: calloutTitle.trim(),
        calloutBody: calloutBody.trim(),
        author: author.trim() || defaultAuthor,
        readTime: readTime.trim(),
        imageUrl: imageUrl.trim() || DEFAULT_BANNER_IMAGE,
        status: targetStatus,
      };

      if (editingPostId) {
        const res = await apiRequest<{ post: BlogPostRecord; message: string }>(
          `/api/admin/blog/posts/${encodeURIComponent(editingPostId)}`,
          { method: "PUT", body: payload }
        );
        showToast(res.message || "Blog post updated!", "success");
      } else {
        const res = await apiRequest<{ post: BlogPostRecord; message: string }>(
          "/api/admin/blog/posts",
          { method: "POST", body: payload }
        );
        showToast(res.message || "Blog post saved!", "success");
      }

      setEditorOpen(false);
      await loadPosts(true);
      emitRealtimeEvent("blog:updated", { action: editingPostId ? "updated" : "created" });
      onChanged?.();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save blog post.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleQuickToggleStatus = async (post: BlogPostRecord) => {
    if (togglingId) return;
    const nextStatus: BlogPostStatus = post.status === "published" ? "draft" : "published";
    setTogglingId(post.id);
    try {
      await apiRequest(`/api/admin/blog/posts/${encodeURIComponent(post.id)}`, {
        method: "PUT",
        body: {
          title: post.title,
          highlightPhrase: post.highlightPhrase || "",
          slug: post.slug,
          category: post.category,
          excerpt: post.excerpt,
          contentMode: post.contentMode || "rich",
          content: post.content,
          highlights: post.highlights || [],
          calloutTitle: post.calloutTitle || "",
          calloutBody: post.calloutBody || "",
          author: post.author,
          readTime: post.readTime,
          imageUrl: post.imageUrl,
          status: nextStatus,
        },
      });
      showToast(
        nextStatus === "published" ? "Post published live!" : "Moved post to Drafts.",
        "success"
      );
      await loadPosts(true);
      emitRealtimeEvent("blog:updated", { action: "updated", postId: post.id });
      onChanged?.();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not update status.", "error");
    } finally {
      setTogglingId(null);
    }
  };

  const handleDeletePost = async (postId: string) => {
    if (deletingId) return;
    setDeletingId(postId);
    try {
      const res = await apiRequest<{ message: string }>(
        `/api/admin/blog/posts/${encodeURIComponent(postId)}`,
        { method: "DELETE" }
      );
      showToast(res.message || "Post deleted.", "success");
      setConfirmDeleteId(null);
      await loadPosts(true);
      emitRealtimeEvent("blog:updated", { action: "deleted", postId });
      onChanged?.();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not delete post.", "error");
    } finally {
      setDeletingId(null);
    }
  };

  const openEditorPreview = () => {
    const html = getCurrentEditorHtml();
    const parsedHighlights = highlightsText
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    setPreviewModalPost({
      title: title.trim() || "Untitled Blog Post",
      highlightPhrase: highlightPhrase.trim() || undefined,
      category: category.trim() || "Platform Updates",
      author: author.trim() || defaultAuthor,
      date: new Date().toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      }),
      readTime: readTime.trim() || "3 min read",
      imageUrl: imageUrl.trim() || DEFAULT_BANNER_IMAGE,
      html,
      highlights: parsedHighlights,
      calloutTitle: calloutTitle.trim(),
      calloutBody: calloutBody.trim(),
    });
  };

  const openSavedPreview = (post: BlogPostRecord) => {
    const html =
      post.contentMode === "markdown" ? markdownToBlogHtml(post.content) : post.content;
    setPreviewModalPost({
      title: post.title,
      highlightPhrase: post.highlightPhrase,
      category: post.category,
      author: post.author,
      date: post.date,
      readTime: post.readTime,
      imageUrl: post.imageUrl || DEFAULT_BANNER_IMAGE,
      html,
      highlights: post.highlights || [],
      calloutTitle: post.calloutTitle || "",
      calloutBody: post.calloutBody || "",
    });
  };

  // =========================================================================
  // PREVIEW MODAL (MATCHES LIVE DARK INDIGO BLOG READER)
  // =========================================================================
  const previewModal = previewModalPost && (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-3xl max-h-[90vh] rounded-3xl border border-purple-500/40 bg-[#060D1E] text-slate-100 shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-3 bg-[#0B1221]">
          <div className="flex items-center gap-2">
            <Eye className="w-4 h-4 text-[#FACC15]" />
            <span className="text-xs sm:text-sm font-bold text-white">
              Live Blog Reader Preview
            </span>
          </div>
          <button
            type="button"
            onClick={() => setPreviewModalPost(null)}
            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>Close</span>
          </button>
        </div>

        <div className="overflow-y-auto p-5 sm:p-7 space-y-5">
          <div className="rounded-2xl border border-purple-500/40 bg-gradient-to-br from-[#161248] via-[#0B103B] to-[#080D2B] p-5 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
              <span className="font-bold text-purple-300">{previewModalPost.category}</span>
              <span>·</span>
              <span>{previewModalPost.date}</span>
              <span>·</span>
              <span className="text-[#FACC15]">{previewModalPost.readTime}</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-white leading-tight">
              {previewModalPost.title}
            </h2>
            <p className="text-xs text-slate-300">By {previewModalPost.author}</p>
          </div>

          <div className="h-44 sm:h-52 rounded-2xl overflow-hidden border border-indigo-400/35 relative">
            <img
              src={previewModalPost.imageUrl}
              alt={previewModalPost.title}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#060D1E]/85 via-[#060D1E]/35 to-transparent" />
            <div className="absolute inset-0 flex flex-col justify-center px-6">
              <p className="text-xl font-black text-white">
                Lottery <span className="text-[#FACC15]">Winner</span>
              </p>
              <p className="text-xs font-semibold text-amber-200">Play • Win • Earn</p>
            </div>
          </div>

          <div className="rounded-2xl border border-indigo-400/25 bg-[#0B1221] p-5 space-y-5">
            <SafeBlogHtmlView html={previewModalPost.html} theme="dark" />

            {previewModalPost.highlights.length > 0 && (
              <ul className="space-y-2 pt-3 border-t border-white/10">
                {previewModalPost.highlights.map((item, i) => (
                  <li key={i} className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                    <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            )}

            {previewModalPost.calloutTitle && (
              <div className="rounded-xl border border-purple-400/30 bg-purple-950/30 p-4 space-y-1">
                <p className="text-sm font-bold text-[#FACC15]">{previewModalPost.calloutTitle}</p>
                {previewModalPost.calloutBody && (
                  <p className="text-xs sm:text-sm text-slate-200">{previewModalPost.calloutBody}</p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  // =========================================================================
  // BLOGGER EDITOR WORKSPACE
  // =========================================================================
  if (editorOpen) {
    return (
      <div className="space-y-5">
        {previewModal}

        {/* Top Blogger Action Header */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Posts</span>
            </button>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Title (e.g., How Instant bKash Payouts Work in 2026)"
              className="flex-1 min-w-0 h-10 px-3 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-amber-500 focus:outline-none text-sm sm:text-base font-bold text-slate-900 placeholder:text-slate-400"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={openEditorPreview}
              className="h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Eye className="w-4 h-4 text-indigo-600" />
              <span>Preview</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSavePost("draft")}
              className="h-10 px-4 rounded-xl border border-slate-300 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>Save Draft</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSavePost("published")}
              className="h-10 px-5 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span>{editingPostId ? "Update & Publish" : "Publish"}</span>
            </button>
          </div>
        </div>

        {/* 2-Column Blogger Editor Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_330px] gap-5 items-start">
          {/* Left: Compose / HTML Editor */}
          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden flex flex-col">
            {/* Blogger Mode Switcher + Formatting Toolbar */}
            <div className="border-b border-slate-200 bg-slate-50 px-3 py-2.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {/* Blogger Compose vs HTML Switcher */}
                <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
                  <button
                    type="button"
                    onClick={() => handleSwitchMode("compose")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                      editorMode === "compose"
                        ? "bg-slate-900 text-amber-400"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <PenTool className="w-3.5 h-3.5" />
                    <span>Compose (Text)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSwitchMode("html")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                      editorMode === "html"
                        ? "bg-slate-900 text-emerald-400"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Code2 className="w-3.5 h-3.5" />
                    <span>HTML View</span>
                  </button>
                </div>

                <span className="text-[11px] font-medium text-slate-500">
                  {editorMode === "compose"
                    ? "Visual Blogger-style Rich Text Editor"
                    : "Raw HTML Mode (auto-sanitized for safe rendering)"}
                </span>
              </div>

              {/* Toolbar Row */}
              {editorMode === "compose" ? (
                <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-slate-200/80">
                  <button
                    type="button"
                    title="Paragraph"
                    onClick={() => execFormat("formatBlock", "P")}
                    className="h-8 px-2 rounded-lg hover:bg-slate-200/80 text-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    P
                  </button>
                  <button
                    type="button"
                    title="Heading 1"
                    onClick={() => execFormat("formatBlock", "H1")}
                    className="h-8 w-8 rounded-lg hover:bg-slate-200/80 text-slate-700 flex items-center justify-center cursor-pointer"
                  >
                    <Heading1 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    title="Heading 2"
                    onClick={() => execFormat("formatBlock", "H2")}
                    className="h-8 w-8 rounded-lg hover:bg-slate-200/80 text-slate-700 flex items-center justify-center cursor-pointer"
                  >
                    <Heading2 className="w-4 h-4" />
                  </button>

                  <span className="w-px h-5 bg-slate-200 mx-1" />

                  <button
                    type="button"
                    title="Bold"
                    onClick={() => execFormat("bold")}
                    className="h-8 w-8 rounded-lg hover:bg-slate-200/80 text-slate-700 flex items-center justify-center cursor-pointer"
                  >
                    <Bold className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    title="Italic"
                    onClick={() => execFormat("italic")}
                    className="h-8 w-8 rounded-lg hover:bg-slate-200/80 text-slate-700 flex items-center justify-center cursor-pointer"
                  >
                    <Italic className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    title="Underline"
                    onClick={() => execFormat("underline")}
                    className="h-8 w-8 rounded-lg hover:bg-slate-200/80 text-slate-700 flex items-center justify-center cursor-pointer"
                  >
                    <Underline className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    title="Strikethrough"
                    onClick={() => execFormat("strikeThrough")}
                    className="h-8 w-8 rounded-lg hover:bg-slate-200/80 text-slate-700 flex items-center justify-center cursor-pointer"
                  >
                    <Strikethrough className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    title="Highlight Gold"
                    onClick={() => execFormat("hiliteColor", "#fde047")}
                    className="h-8 w-8 rounded-lg hover:bg-slate-200/80 text-amber-600 flex items-center justify-center cursor-pointer"
                  >
                    <PaintBucket className="w-4 h-4" />
                  </button>

                  <span className="w-px h-5 bg-slate-200 mx-1" />

                  <button
                    type="button"
                    title="Bullet List"
                    onClick={() => execFormat("insertUnorderedList")}
                    className="h-8 w-8 rounded-lg hover:bg-slate-200/80 text-slate-700 flex items-center justify-center cursor-pointer"
                  >
                    <List className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    title="Numbered List"
                    onClick={() => execFormat("insertOrderedList")}
                    className="h-8 w-8 rounded-lg hover:bg-slate-200/80 text-slate-700 flex items-center justify-center cursor-pointer"
                  >
                    <ListOrdered className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    title="Blockquote"
                    onClick={() => execFormat("formatBlock", "BLOCKQUOTE")}
                    className="h-8 w-8 rounded-lg hover:bg-slate-200/80 text-slate-700 flex items-center justify-center cursor-pointer"
                  >
                    <Quote className="w-4 h-4" />
                  </button>

                  <span className="w-px h-5 bg-slate-200 mx-1" />

                  <button
                    type="button"
                    title="Align Left"
                    onClick={() => execFormat("justifyLeft")}
                    className="h-8 w-8 rounded-lg hover:bg-slate-200/80 text-slate-700 flex items-center justify-center cursor-pointer"
                  >
                    <AlignLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    title="Align Center"
                    onClick={() => execFormat("justifyCenter")}
                    className="h-8 w-8 rounded-lg hover:bg-slate-200/80 text-slate-700 flex items-center justify-center cursor-pointer"
                  >
                    <AlignCenter className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    title="Align Right"
                    onClick={() => execFormat("justifyRight")}
                    className="h-8 w-8 rounded-lg hover:bg-slate-200/80 text-slate-700 flex items-center justify-center cursor-pointer"
                  >
                    <AlignRight className="w-4 h-4" />
                  </button>

                  <span className="w-px h-5 bg-slate-200 mx-1" />

                  <button
                    type="button"
                    title="Insert Link"
                    onClick={() => {
                      saveSelection();
                      setImgPopoverOpen(false);
                      setLinkPopoverOpen((v) => !v);
                    }}
                    className={`h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                      linkPopoverOpen
                        ? "bg-indigo-100 text-indigo-700"
                        : "hover:bg-slate-200/80 text-slate-700"
                    }`}
                  >
                    <LinkIcon className="w-3.5 h-3.5" />
                    <span>Link</span>
                  </button>
                  <button
                    type="button"
                    title="Insert Image"
                    onClick={() => {
                      saveSelection();
                      setLinkPopoverOpen(false);
                      setImgPopoverOpen((v) => !v);
                    }}
                    className={`h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                      imgPopoverOpen
                        ? "bg-indigo-100 text-indigo-700"
                        : "hover:bg-slate-200/80 text-slate-700"
                    }`}
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>Image</span>
                  </button>
                  <button
                    type="button"
                    title="Clear Formatting"
                    onClick={() => execFormat("removeFormat")}
                    className="h-8 w-8 rounded-lg hover:bg-slate-200/80 text-slate-500 flex items-center justify-center cursor-pointer ml-auto"
                  >
                    <RemoveFormatting className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-200/80">
                  <span className="text-[11px] font-bold text-slate-500 mr-1">Insert HTML:</span>
                  <button
                    type="button"
                    onClick={() =>
                      insertHtmlIntoEditor(
                        `<h2>Section Heading</h2>\n<p>Write detailed explanation paragraph here with <strong>bold highlights</strong>.</p>`
                      )
                    }
                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
                  >
                    + Heading &amp; Paragraph
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      insertHtmlIntoEditor(
                        `<ul>\n  <li><strong>Step 1:</strong> Verify campaign draw details</li>\n  <li><strong>Step 2:</strong> Instant payout via bKash or Nagad</li>\n</ul>`
                      )
                    }
                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
                  >
                    + List
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      insertHtmlIntoEditor(
                        `<blockquote>Important tip: Always check your Ticket Inbox for verified draw hashes.</blockquote>`
                      )
                    }
                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
                  >
                    + Quote Box
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      insertHtmlIntoEditor(
                        `<table>\n  <thead><tr><th>Tier</th><th>Prize</th></tr></thead>\n  <tbody><tr><td>1st Rank</td><td>৳5,000</td></tr></tbody>\n</table>`
                      )
                    }
                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
                  >
                    + Table
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLinkPopoverOpen(false);
                      setImgPopoverOpen((v) => !v);
                    }}
                    className="px-2.5 py-1 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-[11px] font-semibold text-indigo-700 cursor-pointer"
                  >
                    + Image Tag
                  </button>
                </div>
              )}

              {/* Link Insert Inline Bar */}
              {linkPopoverOpen && (
                <form
                  onSubmit={handleInsertLink}
                  className="p-3 rounded-xl border border-indigo-200 bg-indigo-50/70 flex flex-wrap items-center gap-2"
                >
                  <input
                    type="text"
                    value={linkText}
                    onChange={(e) => setLinkText(e.target.value)}
                    placeholder="Link label (optional)"
                    className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 flex-1 min-w-[140px]"
                  />
                  <input
                    type="text"
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    placeholder="https://..."
                    className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 flex-1 min-w-[180px]"
                  />
                  <button
                    type="submit"
                    className="h-9 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                  >
                    Insert Link
                  </button>
                  <button
                    type="button"
                    onClick={() => setLinkPopoverOpen(false)}
                    className="h-9 px-2.5 rounded-lg text-slate-500 hover:bg-white text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                </form>
              )}

              {/* Image Insert Inline Bar */}
              {imgPopoverOpen && (
                <form
                  onSubmit={handleInsertInlineImage}
                  className="p-3 rounded-xl border border-indigo-200 bg-indigo-50/70 flex flex-wrap items-center gap-2"
                >
                  <input
                    type="text"
                    value={inlineImgUrl}
                    onChange={(e) => setInlineImgUrl(e.target.value)}
                    placeholder="Image URL (https://... or /assets/...)"
                    className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 flex-1 min-w-[190px]"
                  />
                  <input
                    type="text"
                    value={inlineImgAlt}
                    onChange={(e) => setInlineImgAlt(e.target.value)}
                    placeholder="Caption / Alt text"
                    className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 w-40"
                  />
                  <label className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleImageFileUpload(e.target.files?.[0], "inline")}
                    />
                  </label>
                  <button
                    type="submit"
                    className="h-9 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                  >
                    Insert Image
                  </button>
                  <button
                    type="button"
                    onClick={() => setImgPopoverOpen(false)}
                    className="h-9 px-2.5 rounded-lg text-slate-500 hover:bg-white text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                </form>
              )}
            </div>

            {/* Editor Body Surface */}
            {editorMode === "compose" ? (
              <div
                ref={composeRef}
                contentEditable
                suppressContentEditableWarning
                onMouseUp={saveSelection}
                onKeyUp={saveSelection}
                onInput={(e) => setHtmlContent(e.currentTarget.innerHTML)}
                className="min-h-[420px] p-5 sm:p-7 text-sm sm:text-[15px] text-slate-800 leading-relaxed focus:outline-none [&_h1]:text-2xl [&_h1]:font-black [&_h1]:text-slate-950 [&_h1]:mb-3 [&_h2]:text-xl [&_h2]:font-extrabold [&_h2]:text-slate-900 [&_h2]:mt-4 [&_h2]:mb-2 [&_h3]:text-lg [&_h3]:font-bold [&_p]:mb-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:mb-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:mb-3 [&_blockquote]:border-l-4 [&_blockquote]:border-indigo-500 [&_blockquote]:bg-indigo-50/70 [&_blockquote]:pl-4 [&_blockquote]:py-2 [&_blockquote]:my-3 [&_blockquote]:italic [&_a]:text-indigo-600 [&_a]:underline [&_img]:rounded-xl [&_img]:max-w-full [&_img]:my-3 [&_table]:w-full [&_table]:border-collapse [&_th]:border [&_th]:border-slate-300 [&_th]:bg-slate-100 [&_th]:p-2 [&_td]:border [&_td]:border-slate-300 [&_td]:p-2"
              />
            ) : (
              <div className="p-4 bg-[#0B1221]">
                <textarea
                  ref={htmlTextareaRef}
                  value={htmlContent}
                  onChange={(e) => setHtmlContent(e.target.value)}
                  spellCheck={false}
                  placeholder="<h2>Write your Blogger HTML here...</h2>&#10;<p>Use &lt;strong&gt;, &lt;ul&gt;, &lt;blockquote&gt;, &lt;img&gt;, &lt;table&gt;, or custom inline styles.</p>"
                  className="w-full min-h-[420px] bg-transparent text-emerald-300 font-mono text-xs sm:text-[13px] leading-relaxed focus:outline-none resize-y placeholder:text-slate-500"
                />
              </div>
            )}
          </div>

          {/* Right: Blogger Post Settings Sidebar */}
          <aside className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
              <FileText className="w-4 h-4 text-amber-500" />
              <h3 className="text-sm font-extrabold text-slate-900">Post Settings</h3>
            </div>

            {/* Status */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">Visibility Status</label>
              <div className="grid grid-cols-2 gap-2">
                {(["published", "draft"] as BlogPostStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatus(st)}
                    className={`h-9 rounded-xl text-xs font-bold border capitalize cursor-pointer transition-colors ${
                      status === st
                        ? st === "published"
                          ? "bg-emerald-50 border-emerald-500 text-emerald-700"
                          : "bg-amber-50 border-amber-500 text-amber-800"
                        : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {/* Category / Labels */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">Labels / Category</label>
              <div className="flex flex-wrap gap-1.5 mb-1.5">
                {CATEGORY_PRESETS.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                      category === cat
                        ? "bg-slate-900 text-amber-400 border-slate-900"
                        : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Custom category..."
                className="w-full h-9 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-amber-500"
              />
            </div>

            {/* Cover Banner */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700">Cover Banner Image</label>
                <label className="text-[11px] font-bold text-indigo-600 hover:text-indigo-700 cursor-pointer inline-flex items-center gap-1">
                  <Upload className="w-3 h-3" />
                  <span>Upload</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleImageFileUpload(e.target.files?.[0], "cover")}
                  />
                </label>
              </div>
              <div className="h-24 rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                <img
                  src={imageUrl || DEFAULT_BANNER_IMAGE}
                  alt="Cover preview"
                  className="w-full h-full object-cover"
                />
              </div>
              <input
                type="text"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="Cover image URL or /assets/..."
                className="w-full h-9 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-amber-500"
              />
            </div>

            {/* Gold Title Highlight */}
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">
                Gold Title Highlight Phrase
              </label>
              <input
                type="text"
                value={highlightPhrase}
                onChange={(e) => setHighlightPhrase(e.target.value)}
                placeholder="Exact words in title to highlight gold"
                className="w-full h-9 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-amber-500"
              />
            </div>

            {/* Search Excerpt */}
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">
                Search Description (Excerpt)
              </label>
              <textarea
                rows={2}
                value={excerpt}
                onChange={(e) => setExcerpt(e.target.value)}
                placeholder="Short summary shown on blog list cards (auto-generated if blank)"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-amber-500 resize-y"
              />
            </div>

            {/* Verified Checklist Highlights */}
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">
                Checklist Bullets (1 per line)
              </label>
              <textarea
                rows={3}
                value={highlightsText}
                onChange={(e) => setHighlightsText(e.target.value)}
                placeholder="Fully Transparent Process&#10;Instant Wallet Credit"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-amber-500 resize-y"
              />
            </div>

            {/* Callout Box */}
            <div className="space-y-1.5 rounded-xl bg-slate-50 border border-slate-200 p-3">
              <label className="block text-xs font-bold text-slate-700">
                Highlight Callout Box (Optional)
              </label>
              <input
                type="text"
                value={calloutTitle}
                onChange={(e) => setCalloutTitle(e.target.value)}
                placeholder="Callout title (e.g., Your Trust, Our Priority)"
                className="w-full h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-900"
              />
              <textarea
                rows={2}
                value={calloutBody}
                onChange={(e) => setCalloutBody(e.target.value)}
                placeholder="Callout summary text..."
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 resize-y"
              />
            </div>

            {/* Permalink, Author, Read Time */}
            <div className="grid grid-cols-1 gap-2.5 pt-1 border-t border-slate-100">
              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-600">Permalink Slug</label>
                <input
                  type="text"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="auto-generated-from-title"
                  className="w-full h-8 px-2.5 rounded-lg border border-slate-200 font-mono text-[11px] text-slate-800"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-slate-600">Author</label>
                  <input
                    type="text"
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                    className="w-full h-8 px-2.5 rounded-lg border border-slate-200 text-xs text-slate-800"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-slate-600">Read Time</label>
                  <input
                    type="text"
                    value={readTime}
                    onChange={(e) => setReadTime(e.target.value)}
                    placeholder="Auto"
                    className="w-full h-8 px-2.5 rounded-lg border border-slate-200 text-xs text-slate-800"
                  />
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSavePost("draft")}
                className="h-10 rounded-xl border border-slate-300 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Draft</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSavePost("published")}
                className="h-10 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-slate-950 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>{editingPostId ? "Update & Publish" : "Publish"}</span>
              </button>
            </div>
          </aside>
        </div>
      </div>
    );
  }

  // =========================================================================
  // BLOG POSTS LIST MANAGER
  // =========================================================================
  return (
    <div className="space-y-5">
      {previewModal}

      {/* Top Banner + CTA */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 flex items-center justify-center shrink-0 shadow-sm">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">
              Blog Studio (Compose &amp; HTML Publisher)
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              Publish articles like Blogger using visual rich text or custom HTML code, manage drafts, and monitor engagement.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={syncingSql}
            onClick={() => void handleSyncSqlTables()}
            className="h-10 px-3.5 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-60 text-indigo-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Database className={`w-3.5 h-3.5 ${syncingSql ? "animate-pulse" : ""}`} />
            <span>{syncingSql ? "Syncing SQL..." : "Sync SQL Tables"}</span>
          </button>
          <button
            type="button"
            onClick={() => void loadPosts(false)}
            className="h-10 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={openNewPost}
            className="h-10 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>New Post</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { label: "Total Posts", value: stats.total, tone: "text-slate-900" },
          { label: "Published", value: stats.published, tone: "text-emerald-600" },
          { label: "Drafts", value: stats.drafts, tone: "text-amber-600" },
          { label: "Total Views", value: stats.totalViews.toLocaleString(), tone: "text-indigo-600" },
          { label: "Comments", value: stats.totalComments, tone: "text-purple-600" },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-2xl border border-slate-200 bg-white px-4 py-3.5 shadow-xs"
          >
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              {kpi.label}
            </p>
            <p className={`text-xl font-black tabular-nums mt-0.5 ${kpi.tone}`}>{kpi.value}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(["all", "published", "draft"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`h-9 px-3.5 rounded-xl text-xs font-bold capitalize cursor-pointer transition-colors ${
                statusFilter === st
                  ? "bg-slate-900 text-amber-400"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {st}
            </button>
          ))}

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
          >
            {allCategories.map((cat) => (
              <option key={cat} value={cat}>
                {cat === "All" ? "All Categories" : cat}
              </option>
            ))}
          </select>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search posts by title, author..."
            className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-amber-500"
          />
        </div>
      </div>

      {/* Posts List */}
      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-slate-500 text-sm flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-amber-500" />
          <span>Loading blog posts...</span>
        </div>
      ) : filteredPosts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center space-y-3">
          <FileText className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-bold text-slate-800">No blog posts match your filter</p>
          <button
            type="button"
            onClick={openNewPost}
            className="h-9 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Write Your First Post</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredPosts.map((post) => {
            const isConfirming = confirmDeleteId === post.id;
            return (
              <div
                key={post.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs hover:border-slate-300 transition-colors flex flex-col sm:flex-row sm:items-center gap-4"
              >
                <div className="w-full sm:w-32 h-24 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shrink-0">
                  <img
                    src={post.imageUrl || DEFAULT_BANNER_IMAGE}
                    alt={post.title}
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-bold uppercase ${
                        post.status === "published"
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-amber-50 text-amber-700 border border-amber-200"
                      }`}
                    >
                      {post.status}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-semibold">
                      {post.category}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[11px] font-mono">
                      {post.contentMode === "html"
                        ? "HTML"
                        : post.contentMode === "markdown"
                        ? "Markdown"
                        : "Compose"}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {post.date} · {post.author}
                    </span>
                  </div>

                  <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                    {post.title}
                  </h3>
                  <p className="text-xs text-slate-500 line-clamp-1">{post.excerpt}</p>

                  <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500 font-semibold pt-0.5 tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Eye className="w-3.5 h-3.5 text-slate-400" />
                      {post.views.toLocaleString()} views
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MessageSquare className="w-3.5 h-3.5 text-slate-400" />
                      {post.commentsCount ?? 0} comments
                    </span>
                    <span className="font-mono text-slate-400 truncate max-w-[200px]">
                      /{post.slug}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openSavedPreview(post)}
                    title="Preview"
                    className="h-9 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span className="hidden md:inline">Preview</span>
                  </button>
                  <button
                    type="button"
                    disabled={togglingId === post.id}
                    onClick={() => void handleQuickToggleStatus(post)}
                    className="h-9 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    {togglingId === post.id
                      ? "..."
                      : post.status === "published"
                      ? "Unpublish"
                      : "Publish"}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditPost(post)}
                    className="h-9 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-400 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>

                  {isConfirming ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        disabled={deletingId === post.id}
                        onClick={() => void handleDeletePost(post.id)}
                        className="h-9 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                      >
                        {deletingId === post.id ? "..." : "Confirm"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="h-9 px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(post.id)}
                      title="Delete post"
                      className="h-9 w-9 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-600 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
