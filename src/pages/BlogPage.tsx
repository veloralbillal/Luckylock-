import {
  ArrowLeft,
  Bell,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  CornerDownRight,
  Eye,
  Heart,
  Home,
  Lightbulb,
  Loader2,
  Menu,
  MessageSquare,
  Search,
  Send,
  Share2,
  ShoppingCart,
  Sparkles,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatTaka } from "../components/LotteryVisuals";
import { SafeBlogHtmlView } from "../components/SafeBlogHtmlView";
import { useToast } from "../components/ToastProvider";
import { apiRequest } from "../lib/api";
import { useRealtimeEvents } from "../lib/realtime";
import type { BlogCommentRecord, BlogPostRecord, PublicUser } from "../types/lottery";

type BlogPost = BlogPostRecord;

const INITIAL_FALLBACK_POSTS: BlogPost[] = [
  {
    id: "blog_1",
    title: "How Cryptographic Verifiable Draws Ensure 100% Fairness in Lottery Winner",
    highlightPhrase: "Ensure 100% Fairness",
    slug: "cryptographic-verifiable-draws-fairness",
    category: "Draws & Fairness",
    excerpt:
      "Discover the advanced random number generation and cryptographic hashing algorithms that guarantee every lottery draw is tamper-proof and fully verifiable.",
    contentMode: "markdown",
    content: `In today's digital lottery ecosystem, fairness and transparency are more important than ever. Lottery Winner uses advanced cryptographic verifiable draws to ensure every result is 100% fair, random and tamper-proof.

## The Seed & Hash Architecture
Every lottery campaign utilizes a pre-committed cryptographic seed hash generated before ticket sales commence. Once the countdown concludes:
1. **Server Seed Revelation**: The true server seed is publicly hashed and revealed alongside client transaction entropy.
2. **Algorithmic Selection**: Winning ticket indices are computed mathematically using SHA-256 modulus operations.
3. **Immutable Audit Trail**: All draw logs are permanently saved to our database audit ledger, allowing any participant to inspect winning hashes instantly.

## Why Verification Matters
Traditional lottery platforms often operate as black boxes. By providing transparent draw mechanics, our community can independently audit results. Whether you win a daily draw or a grand jackpot, your victory is mathematically verified.`,
    highlights: [
      "Fully Transparent Draw Process",
      "Cryptographic Verification",
      "No Manual Interference",
    ],
    calloutTitle: "Your Trust, Our Priority",
    calloutBody:
      "With Lottery Winner, you can play with confidence, knowing every draw is secure and fair.",
    author: "System Auditor",
    date: "Nov 28, 2026",
    readTime: "4 min read",
    views: 1420,
    likes: 312,
    imageUrl: "/assets/aistudio/file_0000000061a48211bbd812eeabf34d07_633be4a5.png",
    status: "published",
    createdAt: "2026-11-28T00:00:00.000Z",
    updatedAt: "2026-11-28T00:00:00.000Z",
  },
  {
    id: "blog_2",
    title: "Top 5 Strategies to Maximize Your Winning Odds in 10-Taka Fast Cash Draws",
    highlightPhrase: "Winning Odds",
    slug: "strategies-maximize-winning-odds-fast-cash",
    category: "Draws & Fairness",
    excerpt:
      "Smart tips and tactical ticket allocation methods used by seasoned players to increase their probability of winning daily fast cash rounds.",
    contentMode: "markdown",
    content: `Fast cash draws offer rapid excitement and instant prize settlement. While lottery outcomes are fundamentally games of chance, experienced players apply disciplined allocation principles.

## 1. Diversify Across Active Campaigns
Instead of allocating all your balance to a single ticket in one draw, spreading entries across multiple active 10-taka and 20-taka sliders balances risk and multiplies your ticket share.

## 2. Monitor Draw Countdowns
Entering campaigns during high-activity hours ensures rapid filling and quicker draw execution, minimizing idle wait time.

## 3. Leverage Daily Mission Rewards
Complete daily micro-tasks and check-in bonuses to collect free wallet credit, allowing you to enter draws without spending additional personal funds.`,
    highlights: [
      "Smart Budget Allocation",
      "Real-Time Countdown Tracking",
      "Daily Mission Bonus Stacking",
    ],
    calloutTitle: "Play Smart Every Round",
    calloutBody:
      "Consistent participation combined with daily free spin and task rewards keeps your wallet active responsibly.",
    author: "VIP Strategist",
    date: "Nov 27, 2026",
    readTime: "3 min read",
    views: 2180,
    likes: 485,
    imageUrl: "/assets/aistudio/file_0000000061a48211bbd812eeabf34d07_633be4a5.png",
    status: "published",
    createdAt: "2026-11-27T00:00:00.000Z",
    updatedAt: "2026-11-27T00:00:00.000Z",
  },
  {
    id: "blog_3",
    title: "Instant Digital Delivery: How Auto-Email & API License Keys Work in Our Shop",
    highlightPhrase: "Auto-Email & API",
    slug: "instant-digital-delivery-auto-email-api",
    category: "Shop & Digital",
    excerpt:
      "A deep dive into our automated digital fulfillment pipeline that delivers game keys, software downloads, and gift cards instantly upon MFS payment.",
    contentMode: "markdown",
    content: `Our digital shop bridges the gap between high-speed commerce and secure delivery. When you purchase a digital bundle or Free Fire cyber pack, automated pipelines handle fulfillment within seconds.

## Automated Dispatch Pipeline
1. **Instant MFS Verification**: Once bKash, Nagad, or Rocket payment is confirmed, our payment gateway webhook instantly marks the order as paid.
2. **License Key Generation**: The system automatically pulls a verified serial key or download link from our encrypted inventory pool.
3. **Multi-Channel Delivery**: Your purchase details are instantly dispatched via email, displayed in your Shop Inbox, and archived in your order history.`,
    highlights: [
      "Zero-Wait License Dispatch",
      "Encrypted Key Vault",
      "Email & Shop Inbox Archive",
    ],
    calloutTitle: "Instant Digital Fulfillment",
    calloutBody:
      "Every verified digital order is archived permanently inside your Shop Inbox so you never lose a license key.",
    author: "Lead Architect",
    date: "Nov 25, 2026",
    readTime: "5 min read",
    views: 950,
    likes: 194,
    imageUrl: "/assets/aistudio/file_0000000061a48211bbd812eeabf34d07_633be4a5.png",
    status: "published",
    createdAt: "2026-11-25T00:00:00.000Z",
    updatedAt: "2026-11-25T00:00:00.000Z",
  },
  {
    id: "blog_4",
    title: "Agent & Sub-Agent Business Program: Earn Daily Commissions in Bangladesh",
    highlightPhrase: "Earn Daily Commissions",
    slug: "agent-sub-agent-business-program-commissions",
    category: "Agent Tips",
    excerpt:
      "Learn how to register as an official Agent or Sub-Agent, manage local deposits, and earn attractive daily commissions on ticket sales.",
    contentMode: "markdown",
    content: `The Lottery Winner Agent Network is designed for trusted local business owners and digital entrepreneurs across all districts of Bangladesh.

## Program Benefits
- **Attractive Commission Structure**: Earn percentage commissions on every deposit processed and ticket sold through your agent handle.
- **Dedicated Management Portal**: Access a robust dashboard to monitor user activations and settlement requests.
- **Instant MFS Settlements**: Fast withdrawal requests processed securely via bKash, Nagad, and Bank transfer.`,
    highlights: [
      "Daily Deposit & Sales Commissions",
      "Sub-Agent Hierarchy Tools",
      "Fast bKash & Nagad Settlements",
    ],
    calloutTitle: "Build Your Regional Network",
    calloutBody:
      "Verified district agents unlock priority liquidity support and multi-tier sub-agent commission tracking.",
    author: "Director of Partnerships",
    date: "Nov 22, 2026",
    readTime: "6 min read",
    views: 3100,
    likes: 720,
    imageUrl: "/assets/aistudio/file_0000000061a48211bbd812eeabf34d07_633be4a5.png",
    status: "published",
    createdAt: "2026-11-22T00:00:00.000Z",
    updatedAt: "2026-11-22T00:00:00.000Z",
  },
];

function formatCommentTime(iso: string): string {
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(ts).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

function getCommentInitials(name: string): string {
  const clean = (name || "LW").trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

function renderTitleWithHighlight(title: string, highlightPhrase?: string) {
  if (!highlightPhrase || !title.includes(highlightPhrase)) {
    return title;
  }
  const idx = title.indexOf(highlightPhrase);
  const before = title.slice(0, idx);
  const after = title.slice(idx + highlightPhrase.length);
  return (
    <>
      {before}
      <span className="text-[#FACC15]">{highlightPhrase}</span>
      {after}
    </>
  );
}

function renderInlineBold(text: string): React.ReactNode {
  const segments = text.split(/(\*\*[^*]+\*\*)/g);
  return segments.map((seg, idx) => {
    if (seg.startsWith("**") && seg.endsWith("**")) {
      return (
        <strong key={idx} className="font-bold text-white">
          {seg.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{seg}</React.Fragment>;
  });
}

function renderArticleBlocks(markdown: string): React.ReactNode {
  const blocks = markdown.trim().split(/\n\n+/);
  return blocks.map((block, bIdx) => {
    const trimmed = block.trim();
    if (trimmed.startsWith("## ")) {
      return (
        <h3
          key={bIdx}
          className="text-base sm:text-lg font-extrabold text-white tracking-tight pt-2"
        >
          {trimmed.slice(3)}
        </h3>
      );
    }
    if (trimmed.startsWith("# ")) {
      return (
        <h2
          key={bIdx}
          className="text-lg sm:text-xl font-black text-white tracking-tight pt-2"
        >
          {trimmed.slice(2)}
        </h2>
      );
    }
    const lines = trimmed.split("\n");
    const isOrderedList = lines.every((l) => /^\d+\.\s/.test(l.trim()));
    const isBulletList = lines.every((l) => /^[-*]\s/.test(l.trim()));

    if (isOrderedList) {
      return (
        <ol key={bIdx} className="space-y-2.5 pl-1">
          {lines.map((line, lIdx) => {
            const match = line.trim().match(/^(\d+\.)\s+(.*)$/);
            if (!match) return null;
            return (
              <li key={lIdx} className="flex items-start gap-2.5 text-sm sm:text-[15px] text-slate-200 leading-relaxed">
                <span className="font-mono text-xs font-bold text-[#FACC15] pt-1 shrink-0">
                  {match[1]}
                </span>
                <span>{renderInlineBold(match[2])}</span>
              </li>
            );
          })}
        </ol>
      );
    }

    if (isBulletList) {
      return (
        <ul key={bIdx} className="space-y-2 pl-1">
          {lines.map((line, lIdx) => (
            <li key={lIdx} className="flex items-start gap-2.5 text-sm sm:text-[15px] text-slate-200 leading-relaxed">
              <span className="text-[#22C55E] font-bold pt-0.5 shrink-0">•</span>
              <span>{renderInlineBold(line.trim().replace(/^[-*]\s+/, ""))}</span>
            </li>
          ))}
        </ul>
      );
    }

    return (
      <p key={bIdx} className="text-sm sm:text-[15px] text-slate-200/95 leading-relaxed">
        {renderInlineBold(trimmed)}
      </p>
    );
  });
}

function VerifiedShieldBallsArt() {
  return (
    <div className="relative w-36 h-32 sm:w-44 sm:h-40 shrink-0 flex items-center justify-center select-none" aria-hidden="true">
      <div className="absolute inset-2 rounded-full bg-emerald-500/15 blur-xl" />
      <svg viewBox="0 0 180 160" className="w-full h-full drop-shadow-[0_8px_22px_rgba(16,185,129,0.35)]">
        <defs>
          <linearGradient id="shieldGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#34D399" />
            <stop offset="100%" stopColor="#059669" />
          </linearGradient>
          <radialGradient id="ball7" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#C084FC" />
            <stop offset="100%" stopColor="#6D28D9" />
          </radialGradient>
          <radialGradient id="ball3" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#60A5FA" />
            <stop offset="100%" stopColor="#1D4ED8" />
          </radialGradient>
          <radialGradient id="ball8" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#FDE047" />
            <stop offset="100%" stopColor="#D97706" />
          </radialGradient>
          <linearGradient id="orbitGold" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#FACC15" stopOpacity="0.1" />
            <stop offset="50%" stopColor="#FDE047" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#FACC15" stopOpacity="0.15" />
          </linearGradient>
        </defs>

        {/* Orbital Gold Ring */}
        <ellipse
          cx="92"
          cy="115"
          rx="68"
          ry="18"
          fill="none"
          stroke="url(#orbitGold)"
          strokeWidth="2.5"
        />

        {/* Emerald Verified Shield */}
        <path
          d="M112 16 L154 30 V66 C154 94 134 114 112 124 C90 114 70 94 70 66 V30 Z"
          fill="url(#shieldGrad)"
          fillOpacity="0.22"
          stroke="#34D399"
          strokeWidth="3"
        />
        <path
          d="M95 66 L108 79 L132 52"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Purple Ball 7 */}
        <circle cx="56" cy="84" r="24" fill="url(#ball7)" stroke="#E9D5FF" strokeWidth="1.5" />
        <circle cx="56" cy="84" r="13" fill="#FFFFFF" fillOpacity="0.92" />
        <text x="56" y="90" textAnchor="middle" fill="#4C1D95" fontSize="16" fontWeight="900" fontFamily="monospace">
          7
        </text>

        {/* Blue Ball 3 */}
        <circle cx="96" cy="116" r="22" fill="url(#ball3)" stroke="#BFDBFE" strokeWidth="1.5" />
        <circle cx="96" cy="116" r="12" fill="#FFFFFF" fillOpacity="0.92" />
        <text x="96" y="121" textAnchor="middle" fill="#1E3A8A" fontSize="15" fontWeight="900" fontFamily="monospace">
          3
        </text>

        {/* Gold Ball 8 */}
        <circle cx="144" cy="116" r="20" fill="url(#ball8)" stroke="#FEF08A" strokeWidth="1.5" />
        <circle cx="144" cy="116" r="11" fill="#FFFFFF" fillOpacity="0.92" />
        <text x="144" y="121" textAnchor="middle" fill="#92400E" fontSize="14" fontWeight="900" fontFamily="monospace">
          8
        </text>
      </svg>
    </div>
  );
}

interface BlogPageProps {
  currencySymbol: string;
  user: PublicUser | null;
  initialPostId?: string | null;
  onBackHome: () => void;
  onOpenShop: () => void;
  onOpenProfile?: () => void;
  onOpenChat?: () => void;
  onOpenWallet?: () => void;
  onRequireAuth: (mode: "login" | "register") => void;
}

export function BlogPage({
  currencySymbol,
  user,
  initialPostId,
  onBackHome,
  onOpenShop,
  onOpenProfile,
  onOpenChat,
  onOpenWallet,
  onRequireAuth,
}: BlogPageProps) {
  const { showToast } = useToast();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [posts, setPosts] = useState<BlogPost[]>(INITIAL_FALLBACK_POSTS);
  const [postsLoading, setPostsLoading] = useState(true);
  const [activeArticle, setActiveArticle] = useState<BlogPost | null>(null);
  const appliedInitialPostRef = useRef<string | null>(null);
  const [likedPosts, setLikedPosts] = useState<Record<string, boolean>>({});
  const [bannerImgFailed, setBannerImgFailed] = useState(false);

  // Persistent comments state
  const [commentCounts, setCommentCounts] = useState<Record<string, number>>({});
  const [comments, setComments] = useState<BlogCommentRecord[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentDraft, setCommentDraft] = useState("");
  const [replyTarget, setReplyTarget] = useState<BlogCommentRecord | null>(null);
  const [submittingComment, setSubmittingComment] = useState(false);
  const [likingCommentId, setLikingCommentId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingCommentId, setDeletingCommentId] = useState<string | null>(null);
  const [commentSort, setCommentSort] = useState<"newest" | "top">("newest");

  const commentsSectionRef = useRef<HTMLElement | null>(null);
  const composerInputRef = useRef<HTMLTextAreaElement | null>(null);

  const categories = useMemo(() => {
    const base = ["Draws & Fairness", "Shop & Digital", "Agent Tips", "Platform Updates"];
    const set = new Set<string>(base);
    for (const p of posts) {
      if (p.category) set.add(p.category);
    }
    return ["All", ...Array.from(set)];
  }, [posts]);

  const loadPosts = useCallback(async (silent = false) => {
    if (!silent) setPostsLoading(true);
    try {
      const res = await apiRequest<{ posts: BlogPost[] }>("/api/blog/posts");
      if (Array.isArray(res.posts)) {
        setPosts(res.posts);
        const likedMap: Record<string, boolean> = {};
        const countMap: Record<string, number> = {};
        for (const p of res.posts) {
          if (p.likedByMe) likedMap[p.id] = true;
          if (typeof p.commentsCount === "number") countMap[p.id] = p.commentsCount;
        }
        setLikedPosts((prev) => ({ ...prev, ...likedMap }));
        setCommentCounts((prev) => ({ ...prev, ...countMap }));
        setActiveArticle((curr) => {
          if (curr) {
            return res.posts.find((p) => p.id === curr.id) || curr;
          }
          if (initialPostId && appliedInitialPostRef.current !== initialPostId) {
            const matched = res.posts.find((p) => p.id === initialPostId);
            if (matched) {
              appliedInitialPostRef.current = initialPostId;
              return matched;
            }
          }
          return null;
        });
      }
    } catch {
      // Keep fallback posts on transient failure
    } finally {
      if (!silent) setPostsLoading(false);
    }
  }, [initialPostId]);

  const loadCommentCounts = useCallback(async () => {
    try {
      const res = await apiRequest<{ counts: Record<string, number> }>("/api/blog/comments/counts");
      if (res.counts) {
        setCommentCounts(res.counts);
      }
    } catch {
      // Non-blocking count hydration
    }
  }, []);

  const loadArticleComments = useCallback(
    async (postId: string) => {
      setCommentsLoading(true);
      try {
        const res = await apiRequest<{ comments: BlogCommentRecord[]; totalCount: number }>(
          `/api/blog/${encodeURIComponent(postId)}/comments`
        );
        setComments(Array.isArray(res.comments) ? res.comments : []);
        setCommentCounts((prev) => ({
          ...prev,
          [postId]: typeof res.totalCount === "number" ? res.totalCount : (res.comments || []).length,
        }));
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Could not load comments.", "error");
      } finally {
        setCommentsLoading(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    void loadPosts(false);
    void loadCommentCounts();
  }, [loadPosts, loadCommentCounts, user?.id]);

  useRealtimeEvents(["blog:updated"], () => {
    void loadPosts(true);
    void loadCommentCounts();
  });

  useEffect(() => {
    if (activeArticle?.id) {
      setReplyTarget(null);
      setConfirmDeleteId(null);
      void loadArticleComments(activeArticle.id);
    } else {
      setComments([]);
      setReplyTarget(null);
      setConfirmDeleteId(null);
    }
  }, [activeArticle?.id, user?.id, loadArticleComments]);

  const threadedComments = useMemo(() => {
    const repliesMap = new Map<string, BlogCommentRecord[]>();
    const roots: BlogCommentRecord[] = [];

    for (const c of comments) {
      if (!c.parentId) {
        roots.push(c);
      } else {
        const list = repliesMap.get(c.parentId) || [];
        list.push(c);
        repliesMap.set(c.parentId, list);
      }
    }

    roots.sort((a, b) => {
      if (commentSort === "top") {
        if (b.likesCount !== a.likesCount) return b.likesCount - a.likesCount;
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    for (const [, list] of repliesMap) {
      list.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    }

    return roots.map((root) => ({
      root,
      replies: repliesMap.get(root.id) || [],
    }));
  }, [comments, commentSort]);

  const filteredPosts = posts.filter((post) => {
    const matchesCat = selectedCategory === "All" || post.category === selectedCategory;
    const q = searchQuery.trim().toLowerCase();
    const matchesQ =
      !q || post.title.toLowerCase().includes(q) || post.excerpt.toLowerCase().includes(q);
    return matchesCat && matchesQ;
  });

  const handleOpenArticle = (post: BlogPost) => {
    setBannerImgFailed(false);
    setCommentDraft("");
    setActiveArticle(post);
    window.scrollTo({ top: 0, behavior: "smooth" });
    void apiRequest<{ views: number | null }>(`/api/blog/posts/${encodeURIComponent(post.id)}/view`, {
      method: "POST",
    })
      .then((res) => {
        if (typeof res.views === "number") {
          setPosts((prev) => prev.map((p) => (p.id === post.id ? { ...p, views: res.views! } : p)));
          setActiveArticle((curr) => (curr && curr.id === post.id ? { ...curr, views: res.views! } : curr));
        }
      })
      .catch(() => {});
  };

  const handleLike = async (postId: string) => {
    if (!user) {
      showToast("Sign in to like articles.", "info");
      onRequireAuth("login");
      return;
    }
    try {
      const res = await apiRequest<{ postId: string; likes: number; likedByMe: boolean }>(
        `/api/blog/posts/${encodeURIComponent(postId)}/like`,
        { method: "POST" }
      );
      setLikedPosts((prev) => ({ ...prev, [postId]: res.likedByMe }));
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId ? { ...p, likes: res.likes, likedByMe: res.likedByMe } : p
        )
      );
      setActiveArticle((curr) =>
        curr && curr.id === postId ? { ...curr, likes: res.likes, likedByMe: res.likedByMe } : curr
      );
      showToast(res.likedByMe ? "Post liked successfully!" : "Removed like.", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not update like.", "error");
    }
  };

  const handleShare = async (post: BlogPost) => {
    const shareUrl = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: post.title,
          text: post.excerpt,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to clipboard below
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast("Article link copied to clipboard!", "success");
    } catch {
      showToast("Could not copy article link.", "error");
    }
  };

  const scrollToComments = () => {
    commentsSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleStartReply = (comment: BlogCommentRecord) => {
    if (!user) {
      showToast("Sign in to reply to comments.", "info");
      onRequireAuth("login");
      return;
    }
    setReplyTarget(comment);
    setTimeout(() => {
      composerInputRef.current?.focus();
    }, 60);
  };

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeArticle) return;
    if (!user) {
      onRequireAuth("login");
      return;
    }
    const clean = commentDraft.trim();
    if (clean.length < 2) {
      showToast("Please write at least 2 characters.", "error");
      return;
    }

    setSubmittingComment(true);
    try {
      const res = await apiRequest<{ comment: BlogCommentRecord }>(
        `/api/blog/${encodeURIComponent(activeArticle.id)}/comments`,
        {
          method: "POST",
          body: {
            body: clean,
            parentId: replyTarget ? replyTarget.id : undefined,
          },
        }
      );
      setComments((prev) => [res.comment, ...prev]);
      setCommentCounts((prev) => ({
        ...prev,
        [activeArticle.id]: (prev[activeArticle.id] ?? comments.length) + 1,
      }));
      setCommentDraft("");
      setReplyTarget(null);
      showToast("Comment posted!", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not post comment.", "error");
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleToggleCommentLike = async (commentId: string) => {
    if (!user) {
      showToast("Sign in to like comments.", "info");
      onRequireAuth("login");
      return;
    }
    if (likingCommentId) return;
    setLikingCommentId(commentId);
    try {
      const res = await apiRequest<{
        commentId: string;
        likesCount: number;
        likedByMe: boolean;
      }>(`/api/blog/comments/${encodeURIComponent(commentId)}/like`, {
        method: "POST",
      });
      setComments((prev) =>
        prev.map((c) =>
          c.id === res.commentId
            ? { ...c, likesCount: res.likesCount, likedByMe: res.likedByMe }
            : c
        )
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not update like.", "error");
    } finally {
      setLikingCommentId(null);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!activeArticle || deletingCommentId) return;
    setDeletingCommentId(commentId);
    try {
      const res = await apiRequest<{ deletedIds: string[] }>(
        `/api/blog/comments/${encodeURIComponent(commentId)}`,
        { method: "DELETE" }
      );
      const removed = new Set(res.deletedIds || [commentId]);
      setComments((prev) => {
        const next = prev.filter((c) => !removed.has(c.id));
        setCommentCounts((counts) => ({
          ...counts,
          [activeArticle.id]: next.length,
        }));
        return next;
      });
      setConfirmDeleteId(null);
      showToast("Comment deleted.", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not delete comment.", "error");
    } finally {
      setDeletingCommentId(null);
    }
  };

  const walletBalance = user?.balance ?? 0;
  const userInitials = (user?.fullName || user?.username || "LW")
    .trim()
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="min-h-screen bg-[#060D1E] text-slate-100 flex flex-col pb-20 md:pb-8 relative overflow-x-clip">
      {/* Subtle Ambient Violet & Indigo Glow */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-24 -left-24 w-[380px] h-[380px] rounded-full bg-[#4F46E5]/18 blur-[110px]" />
        <div className="absolute top-32 -right-24 w-[400px] h-[400px] rounded-full bg-[#9333EA]/20 blur-[120px]" />
      </div>

      {/* Top Header Bar */}
      <header className="sticky top-0 z-30 h-14 bg-[#060D1E]/95 backdrop-blur-md border-b border-purple-500/20 px-4 sm:px-6 flex items-center justify-between gap-4 shadow-md">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={activeArticle ? () => setActiveArticle(null) : onBackHome}
            aria-label={activeArticle ? "Back to Blog List" : "Back to Home"}
            className="w-10 h-10 rounded-xl bg-[#0B1221] border border-white/15 text-white flex items-center justify-center hover:bg-white/10 cursor-pointer shrink-0 transition-colors"
          >
            {activeArticle ? <ArrowLeft className="w-4 h-4" /> : <Menu className="w-5 h-5" />}
          </button>
          <span className="text-sm sm:text-base font-extrabold text-white tracking-tight whitespace-nowrap shrink-0">
            Lottery <span className="text-[#FACC15]">Winner</span>
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => showToast("All platform alerts are up to date.", "info")}
            aria-label="Notifications"
            className="w-10 h-10 rounded-xl bg-[#0B1221] border border-white/15 text-slate-200 flex items-center justify-center hover:bg-white/10 cursor-pointer transition-colors"
          >
            <Bell className="w-4 h-4 text-[#FACC15]" />
          </button>
          <button
            type="button"
            onClick={onOpenWallet}
            className="h-10 px-3.5 rounded-xl bg-[#0B1221] border border-amber-400/40 text-amber-300 font-mono text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:bg-white/10 transition-colors tabular-nums whitespace-nowrap shrink-0"
          >
            <Wallet className="w-4 h-4 text-amber-400 shrink-0" />
            <span>{formatTaka(walletBalance, currencySymbol)}</span>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="relative z-10 flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-7 space-y-5">
        {activeArticle ? (
          <div className="space-y-5">
            {/* Breadcrumb Bar: Home > Blog & Insights > Details */}
            <nav
              aria-label="Breadcrumb"
              className="rounded-full bg-[#0C1245]/85 border border-indigo-400/25 px-4 py-2 backdrop-blur-md flex items-center gap-2 text-xs text-slate-300 overflow-x-auto"
            >
              <button
                type="button"
                onClick={onBackHome}
                className="inline-flex items-center gap-1.5 font-semibold text-white hover:text-[#FACC15] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Home className="w-3.5 h-3.5 text-[#FACC15]" />
                <span>Home</span>
              </button>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <button
                type="button"
                onClick={() => setActiveArticle(null)}
                className="font-semibold text-slate-200 hover:text-[#FACC15] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Blog &amp; Insights
              </button>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="font-semibold text-[#FACC15] whitespace-nowrap shrink-0">
                Details
              </span>
            </nav>

            {/* 1. Article Hero Card (Headline + Shield/Balls Art) */}
            <section className="rounded-3xl border border-purple-500/40 bg-gradient-to-br from-[#161248] via-[#0B103B] to-[#080D2B] p-5 sm:p-7 shadow-[0_14px_36px_rgba(79,70,229,0.22)]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                <div className="flex-1 min-w-0 space-y-3">
                  {/* Unboxed Typographic Metadata */}
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-300">
                    <span className="font-bold text-purple-300 tracking-wide">
                      {activeArticle.category}
                    </span>
                    <span aria-hidden="true" className="text-slate-500">·</span>
                    <span className="inline-flex items-center gap-1 text-slate-300">
                      <Calendar className="w-3.5 h-3.5 text-[#FACC15]" />
                      {activeArticle.date}
                    </span>
                    <span aria-hidden="true" className="text-slate-500">·</span>
                    <span className="inline-flex items-center gap-1 text-[#FACC15] font-medium">
                      <Clock className="w-3.5 h-3.5" />
                      {activeArticle.readTime}
                    </span>
                  </div>

                  <h2 className="text-xl sm:text-3xl font-black text-white tracking-tight leading-tight [text-wrap:balance]">
                    {renderTitleWithHighlight(activeArticle.title, activeArticle.highlightPhrase)}
                  </h2>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300 pt-1">
                    <span>By {activeArticle.author}</span>
                    <span aria-hidden="true" className="text-slate-500">·</span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Eye className="w-3.5 h-3.5 text-slate-400" />
                      {activeArticle.views.toLocaleString()} views
                    </span>
                    <span aria-hidden="true" className="text-slate-500">·</span>
                    <button
                      type="button"
                      onClick={scrollToComments}
                      className="inline-flex items-center gap-1 text-purple-200 hover:text-[#FACC15] transition-colors cursor-pointer tabular-nums"
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-[#FACC15]" />
                      {commentsLoading && comments.length === 0
                        ? commentCounts[activeArticle.id] ?? 0
                        : comments.length}{" "}
                      comments
                    </button>
                  </div>
                </div>

                <div className="flex justify-center sm:justify-end">
                  <VerifiedShieldBallsArt />
                </div>
              </div>
            </section>

            {/* 2. Featured Visual Showcase Card */}
            <section className="relative rounded-3xl border border-indigo-400/40 overflow-hidden bg-gradient-to-r from-[#1A1054] via-[#12164D] to-[#081034] shadow-[0_12px_32px_rgba(4,7,32,0.5)]">
              <div className="relative h-44 sm:h-60 w-full">
                {!bannerImgFailed ? (
                  <img
                    src={activeArticle.imageUrl}
                    alt={activeArticle.title}
                    referrerPolicy="no-referrer"
                    onError={() => setBannerImgFailed(true)}
                    className="w-full h-full object-cover object-center"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-purple-900/60 via-indigo-900/60 to-slate-950 flex items-center justify-center">
                    <Sparkles className="w-10 h-10 text-[#FACC15]" />
                  </div>
                )}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-r from-[#060D1E]/90 via-[#060D1E]/45 to-transparent"
                />
                <div className="absolute inset-0 flex flex-col justify-center px-6 sm:px-8 max-w-md space-y-1.5">
                  <p className="text-xl sm:text-3xl font-black text-white tracking-tight">
                    Lottery <span className="text-[#FACC15]">Winner</span>
                  </p>
                  <p className="text-xs sm:text-sm font-semibold text-amber-200/90 tracking-wider">
                    Play • Win • Earn
                  </p>
                </div>
              </div>
            </section>

            {/* 3. Article Body, Verified Checklist & Trust Callout */}
            <article className="rounded-3xl border border-indigo-400/25 bg-[#0B1221]/95 p-5 sm:p-8 space-y-6 shadow-xl">
              <div className="space-y-4">
                {activeArticle.contentMode === "markdown" ? (
                  renderArticleBlocks(activeArticle.content)
                ) : (
                  <SafeBlogHtmlView html={activeArticle.content} theme="dark" />
                )}
              </div>

              {/* Verified Highlights Checklist */}
              {activeArticle.highlights.length > 0 && (
                <ul className="space-y-2.5 pt-2 border-t border-white/10">
                  {activeArticle.highlights.map((item, idx) => (
                    <li
                      key={idx}
                      className="flex items-center gap-2.5 text-sm font-semibold text-slate-100"
                    >
                      <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              )}

              {/* Trust Priority Callout Box (All-around hairline border, no thick left bar) */}
              {(activeArticle.calloutTitle || activeArticle.calloutBody) && (
                <div className="rounded-2xl border border-purple-400/30 bg-purple-950/30 p-4 sm:p-5 flex items-start gap-3.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-400/15 border border-amber-400/30 text-[#FACC15] flex items-center justify-center shrink-0">
                    <Lightbulb className="w-5 h-5" />
                  </div>
                  <div className="space-y-1 min-w-0">
                    {activeArticle.calloutTitle && (
                      <h4 className="text-sm font-bold text-[#FACC15]">
                        {activeArticle.calloutTitle}
                      </h4>
                    )}
                    {activeArticle.calloutBody && (
                      <p className="text-xs sm:text-sm text-slate-200/90 leading-relaxed">
                        {activeArticle.calloutBody}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </article>

            {/* 4. Bottom Action Row: Likes + Comments + Share + Back to Blog CTA */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
              <div className="rounded-full border border-purple-500/35 bg-[#0B1221] flex items-center divide-x divide-white/10 overflow-hidden shadow-md">
                <button
                  type="button"
                  onClick={() => void handleLike(activeArticle.id)}
                  className={`min-h-[44px] px-4 sm:px-5 flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-bold cursor-pointer transition-colors whitespace-nowrap ${
                    likedPosts[activeArticle.id]
                      ? "bg-rose-500/20 text-rose-300"
                      : "text-slate-100 hover:bg-white/5"
                  }`}
                >
                  <Heart
                    className={`w-4 h-4 ${
                      likedPosts[activeArticle.id] ? "fill-current text-rose-400" : "text-rose-400"
                    }`}
                  />
                  <span className="tabular-nums">
                    {activeArticle.likes} Likes
                  </span>
                </button>
                <button
                  type="button"
                  onClick={scrollToComments}
                  className="min-h-[44px] px-4 sm:px-5 flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-bold text-slate-100 hover:bg-white/5 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <MessageSquare className="w-4 h-4 text-[#FACC15]" />
                  <span className="tabular-nums">{comments.length}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleShare(activeArticle)}
                  className="min-h-[44px] px-4 sm:px-5 flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-bold text-slate-100 hover:bg-white/5 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <Share2 className="w-4 h-4 text-slate-300" />
                  <span>Share</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setActiveArticle(null);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="min-h-[46px] px-7 rounded-full bg-gradient-to-r from-[#FDE047] via-[#FACC15] to-[#EAB308] hover:brightness-105 text-slate-950 text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer shadow-[0_8px_24px_rgba(250,204,21,0.35)] transition-all whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Blog</span>
              </button>
            </div>

            {/* 5. Community Comments Section */}
            <section
              id="blog-comments"
              ref={commentsSectionRef}
              className="rounded-3xl border border-indigo-400/25 bg-[#0B1221]/95 p-5 sm:p-7 space-y-5 shadow-xl"
            >
              {/* Section Header + Sort Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-purple-500/20 border border-purple-400/30 text-[#FACC15] flex items-center justify-center shrink-0">
                    <MessageSquare className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-extrabold text-white tracking-tight flex items-center gap-2">
                      <span>Comments</span>
                      <span className="px-2 py-0.5 rounded-md bg-purple-500/20 border border-purple-400/30 text-xs font-mono text-[#FACC15] tabular-nums">
                        {comments.length}
                      </span>
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Share your thoughts, verify results, or ask questions
                    </p>
                  </div>
                </div>

                {comments.length > 1 && (
                  <div className="inline-flex rounded-xl border border-white/10 bg-[#060D1E] p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setCommentSort("newest")}
                      className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer transition-colors ${
                        commentSort === "newest"
                          ? "bg-purple-600/40 text-white"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      Newest
                    </button>
                    <button
                      type="button"
                      onClick={() => setCommentSort("top")}
                      className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer transition-colors ${
                        commentSort === "top"
                          ? "bg-purple-600/40 text-white"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      Top Liked
                    </button>
                  </div>
                )}
              </div>

              {/* Comment Composer */}
              {user ? (
                <form onSubmit={handleSubmitComment} className="space-y-3">
                  {replyTarget && (
                    <div className="rounded-xl border border-purple-400/30 bg-purple-950/35 px-3.5 py-2 flex items-center justify-between gap-2 text-xs">
                      <span className="text-purple-200 flex items-center gap-1.5 truncate">
                        <CornerDownRight className="w-3.5 h-3.5 text-[#FACC15] shrink-0" />
                        <span>
                          Replying to{" "}
                          <strong className="text-white">@{replyTarget.username}</strong>
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setReplyTarget(null)}
                        aria-label="Cancel reply"
                        className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-full overflow-hidden border border-purple-400/40 bg-gradient-to-tr from-purple-600 to-indigo-500 flex items-center justify-center shrink-0 mt-0.5">
                      {user.avatarUrl ? (
                        <img
                          src={user.avatarUrl}
                          alt={user.fullName || user.username}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-xs font-bold text-white">{userInitials}</span>
                      )}
                    </div>

                    <div className="flex-1 min-w-0 space-y-2.5">
                      <textarea
                        ref={composerInputRef}
                        value={commentDraft}
                        onChange={(e) => setCommentDraft(e.target.value.slice(0, 500))}
                        rows={3}
                        maxLength={500}
                        placeholder={
                          replyTarget
                            ? `Write a reply to @${replyTarget.username}...`
                            : "Write a comment or ask a question..."
                        }
                        className="w-full rounded-2xl border border-purple-500/35 bg-[#060D1E] px-4 py-3 text-xs sm:text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#FACC15] focus:ring-2 focus:ring-[#FACC15]/20 resize-y min-h-[84px] transition-all"
                      />

                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                          {commentDraft.trim().length}/500
                        </span>

                        <button
                          type="submit"
                          disabled={submittingComment || commentDraft.trim().length < 2}
                          className="min-h-[40px] px-5 rounded-xl bg-gradient-to-r from-[#FDE047] via-[#FACC15] to-[#EAB308] hover:brightness-105 disabled:opacity-45 disabled:cursor-not-allowed text-slate-950 text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer shadow-[0_6px_18px_rgba(250,204,21,0.25)] transition-all whitespace-nowrap"
                        >
                          {submittingComment ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Send className="w-3.5 h-3.5" />
                          )}
                          <span>{replyTarget ? "Post Reply" : "Post Comment"}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </form>
              ) : (
                <div className="rounded-2xl border border-purple-500/30 bg-[#060D1E]/90 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <p className="text-sm font-bold text-white">Join the conversation</p>
                    <p className="text-xs text-slate-300">
                      Sign in with your account to comment, reply, and upvote insights.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onRequireAuth("login")}
                      className="min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-[#FDE047] to-[#EAB308] text-slate-950 text-xs font-extrabold cursor-pointer hover:brightness-105 whitespace-nowrap"
                    >
                      Sign In
                    </button>
                    <button
                      type="button"
                      onClick={() => onRequireAuth("register")}
                      className="min-h-[40px] px-4 rounded-xl border border-purple-400/40 bg-purple-950/40 text-purple-100 text-xs font-bold cursor-pointer hover:bg-purple-900/40 whitespace-nowrap"
                    >
                      Register
                    </button>
                  </div>
                </div>
              )}

              {/* Comments Feed */}
              {commentsLoading ? (
                <div className="py-8 flex items-center justify-center gap-2.5 text-xs text-slate-300">
                  <Loader2 className="w-4 h-4 animate-spin text-[#FACC15]" />
                  <span>Loading comments...</span>
                </div>
              ) : threadedComments.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/15 bg-[#060D1E]/50 py-8 px-4 text-center space-y-1.5">
                  <MessageSquare className="w-6 h-6 text-slate-500 mx-auto" />
                  <p className="text-sm font-bold text-slate-200">No comments yet</p>
                  <p className="text-xs text-slate-400">
                    Be the first to share your feedback on this article.
                  </p>
                </div>
              ) : (
                <div className="space-y-4 pt-1">
                  {threadedComments.map(({ root, replies }) => {
                    const renderSingleComment = (
                      cmt: BlogCommentRecord,
                      isReply: boolean
                    ) => {
                      const canDelete =
                        Boolean(user) &&
                        (user!.id === cmt.userId ||
                          user!.role === "admin" ||
                          user!.role === "moderator");
                      const isConfirmingDelete = confirmDeleteId === cmt.id;
                      const roleBadge =
                        cmt.role === "admin"
                          ? { label: "Admin", cls: "bg-amber-400/15 text-[#FACC15] border-amber-400/30" }
                          : cmt.role === "moderator"
                          ? { label: "Mod", cls: "bg-cyan-400/15 text-cyan-300 border-cyan-400/30" }
                          : cmt.role === "agent" || cmt.role === "sub_agent"
                          ? { label: "Agent", cls: "bg-emerald-400/15 text-emerald-300 border-emerald-400/30" }
                          : null;

                      return (
                        <div
                          key={cmt.id}
                          className={`rounded-2xl border p-3.5 sm:p-4 transition-colors ${
                            isReply
                              ? "border-purple-500/20 bg-[#081028]/85"
                              : "border-white/10 bg-[#060D1E]/90"
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full overflow-hidden border border-purple-400/35 bg-gradient-to-tr from-indigo-700 to-purple-600 flex items-center justify-center shrink-0">
                              {cmt.avatarUrl ? (
                                <img
                                  src={cmt.avatarUrl}
                                  alt={cmt.fullName || cmt.username}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <span className="text-[11px] font-bold text-white">
                                  {getCommentInitials(cmt.fullName || cmt.username)}
                                </span>
                              )}
                            </div>

                            <div className="flex-1 min-w-0 space-y-1.5">
                              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                  <span className="text-xs sm:text-sm font-bold text-white truncate">
                                    {cmt.fullName || cmt.username}
                                  </span>
                                  <span className="text-[11px] text-slate-400 truncate">
                                    @{cmt.username}
                                  </span>
                                  {roleBadge && (
                                    <span
                                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${roleBadge.cls}`}
                                    >
                                      {roleBadge.label}
                                    </span>
                                  )}
                                </div>
                                <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                                  {formatCommentTime(cmt.createdAt)}
                                </span>
                              </div>

                              <p className="text-xs sm:text-sm text-slate-200 leading-relaxed whitespace-pre-line break-words">
                                {cmt.body}
                              </p>

                              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                <button
                                  type="button"
                                  disabled={likingCommentId === cmt.id}
                                  onClick={() => void handleToggleCommentLike(cmt.id)}
                                  className={`min-h-[32px] px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                                    cmt.likedByMe
                                      ? "bg-rose-500/20 text-rose-300 border border-rose-400/30"
                                      : "text-slate-300 hover:bg-white/10 hover:text-white border border-transparent"
                                  }`}
                                >
                                  <Heart
                                    className={`w-3.5 h-3.5 ${
                                      cmt.likedByMe ? "fill-current text-rose-400" : "text-slate-400"
                                    }`}
                                  />
                                  <span className="tabular-nums">{cmt.likesCount}</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleStartReply(cmt)}
                                  className="min-h-[32px] px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:bg-white/10 hover:text-[#FACC15] cursor-pointer transition-colors"
                                >
                                  <CornerDownRight className="w-3.5 h-3.5" />
                                  <span>Reply</span>
                                </button>

                                {canDelete && (
                                  isConfirmingDelete ? (
                                    <div className="inline-flex items-center gap-1 ml-auto">
                                      <button
                                        type="button"
                                        disabled={deletingCommentId === cmt.id}
                                        onClick={() => void handleDeleteComment(cmt.id)}
                                        className="min-h-[30px] px-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold cursor-pointer"
                                      >
                                        {deletingCommentId === cmt.id ? "Deleting..." : "Confirm"}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteId(null)}
                                        className="min-h-[30px] px-2 rounded-lg bg-white/10 hover:bg-white/15 text-slate-300 text-[11px] font-semibold cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(cmt.id)}
                                      aria-label="Delete comment"
                                      className="min-h-[32px] px-2 rounded-lg inline-flex items-center gap-1 text-xs text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 cursor-pointer transition-colors ml-auto"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      <span className="hidden sm:inline">Delete</span>
                                    </button>
                                  )
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    };

                    return (
                      <div key={root.id} className="space-y-2.5">
                        {renderSingleComment(root, false)}
                        {replies.length > 0 && (
                          <div className="border-l border-purple-500/30 pl-3 sm:pl-4 ml-3 sm:ml-6 space-y-2.5">
                            {replies.map((reply) => renderSingleComment(reply, true))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        ) : (
          <>
            {/* Hero Banner */}
            <div className="relative rounded-3xl bg-gradient-to-r from-[#221056] via-[#15133E] to-[#0A102A] border border-purple-500/50 shadow-[0_12px_40px_rgba(139,92,246,0.25)] p-6 sm:p-7 flex flex-col sm:flex-row items-center justify-between gap-6 overflow-hidden">
              <div className="space-y-2 text-center sm:text-left z-10">
                <p className="text-[11px] font-bold tracking-wider uppercase text-amber-300">
                  Knowledge Base
                </p>
                <h2 className="text-xl sm:text-2xl font-black text-white leading-tight tracking-tight [text-wrap:balance]">
                  Official Guides, Fairness Audits &amp; Winner Tips
                </h2>
                <p className="text-xs sm:text-sm text-purple-200/80 font-medium">
                  Learn · Play Smart · Win Bigger
                </p>
              </div>

              <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-3xl bg-gradient-to-tr from-amber-500/25 to-purple-600/30 border border-purple-400/40 flex items-center justify-center shrink-0">
                <Sparkles className="w-10 h-10 text-[#FACC15]" />
              </div>
            </div>

            {/* Search Bar */}
            <div className="relative">
              <Search className="w-4 h-4 text-purple-300 absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search articles, guides & tips..."
                className="w-full min-h-[48px] rounded-2xl border border-purple-500/40 bg-[#0B1221] pl-11 pr-4 text-xs sm:text-sm text-white placeholder:text-purple-300/60 focus:outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20 transition-all"
              />
            </div>

            {/* Interactive Filter Controls */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {categories.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`min-h-[40px] px-4 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-all inline-flex items-center gap-2 ${
                      active
                        ? "bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-950 shadow-[0_4px_16px_rgba(250,204,21,0.3)]"
                        : "bg-[#0B1221] border border-purple-500/30 text-purple-200 hover:bg-purple-950/40"
                    }`}
                  >
                    <span>{cat}</span>
                  </button>
                );
              })}
            </div>

            {/* Article Cards List */}
            {postsLoading && posts.length === 0 ? (
              <div className="rounded-3xl border border-purple-500/30 bg-[#0B1221] p-10 text-center flex items-center justify-center gap-2 text-xs text-slate-300">
                <Loader2 className="w-4 h-4 animate-spin text-[#FACC15]" />
                <span>Loading articles...</span>
              </div>
            ) : filteredPosts.length === 0 ? (
              <div className="rounded-3xl border border-purple-500/30 bg-[#0B1221] p-10 text-center space-y-2">
                <p className="text-sm font-bold text-white">No articles found</p>
                <p className="text-xs text-slate-400">
                  Try another search keyword or switch category filter.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredPosts.map((post) => (
                  <div
                    key={post.id}
                    onClick={() => handleOpenArticle(post)}
                    className="group rounded-3xl border border-purple-500/30 bg-gradient-to-r from-[#0B1221] to-[#070E1B] hover:border-amber-400/70 p-4 sm:p-5 flex flex-col sm:flex-row gap-4 items-center cursor-pointer transition-all hover:-translate-y-0.5 shadow-xl"
                  >
                    <div className="w-full sm:w-44 h-32 rounded-2xl overflow-hidden border border-purple-500/30 shrink-0 bg-slate-900 relative">
                      <img
                        src={post.imageUrl}
                        alt={post.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>

                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-300">
                        <span className="truncate">
                          <span className="font-bold text-purple-300">{post.category}</span>
                          <span className="mx-1.5 text-slate-500">·</span>
                          <span>{post.author}</span>
                          <span className="mx-1.5 text-slate-500">·</span>
                          <span>{post.date}</span>
                        </span>
                        <span className="font-mono text-slate-400 shrink-0">{post.readTime}</span>
                      </div>

                      <h3 className="text-base sm:text-lg font-bold text-white group-hover:text-amber-400 transition-colors leading-snug tracking-tight line-clamp-2">
                        {post.title}
                      </h3>

                      <p className="text-xs text-slate-300 line-clamp-2 leading-relaxed">
                        {post.excerpt}
                      </p>

                      <div className="flex items-center justify-between pt-1">
                        <div className="flex items-center gap-3">
                          <div className="flex items-center gap-1.5 text-xs text-rose-400 font-semibold tabular-nums">
                            <Heart className="w-3.5 h-3.5 fill-current" />
                            <span>{post.likes}</span>
                          </div>
                          <div className="flex items-center gap-1.5 text-xs text-purple-200 font-semibold tabular-nums">
                            <MessageSquare className="w-3.5 h-3.5 text-[#FACC15]" />
                            <span>{commentCounts[post.id] ?? post.commentsCount ?? 0}</span>
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-1 text-xs font-extrabold text-amber-400 group-hover:translate-x-1 transition-transform">
                          Read →
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Bottom Navigation"
        className="fixed bottom-0 left-0 right-0 z-40 h-14 bg-[#060D1E]/95 backdrop-blur-lg border-t border-purple-500/20 px-4 flex items-center justify-around md:hidden shadow-2xl"
      >
        <button
          type="button"
          onClick={onBackHome}
          className="min-h-[44px] min-w-[44px] flex flex-col items-center justify-center gap-0.5 text-slate-400 hover:text-amber-400 cursor-pointer"
        >
          <Home className="w-5 h-5" />
          <span className="text-[10px] font-semibold">Home</span>
        </button>
        <button
          type="button"
          onClick={onOpenShop}
          className="min-h-[44px] min-w-[44px] flex flex-col items-center justify-center gap-0.5 text-slate-400 hover:text-amber-400 cursor-pointer"
        >
          <ShoppingCart className="w-5 h-5" />
          <span className="text-[10px] font-semibold">Shop</span>
        </button>
        <button
          type="button"
          onClick={onOpenProfile}
          className="min-h-[44px] min-w-[44px] flex flex-col items-center justify-center gap-0.5 text-slate-400 hover:text-amber-400 cursor-pointer"
        >
          <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-purple-600 to-indigo-500 p-0.5 shadow-lg flex items-center justify-center -mt-2">
            <span className="text-[11px] font-bold text-white">{userInitials}</span>
          </div>
          <span className="text-[10px] font-semibold text-purple-300">Profile</span>
        </button>
        <button
          type="button"
          onClick={onOpenChat}
          className="min-h-[44px] min-w-[44px] flex flex-col items-center justify-center gap-0.5 text-slate-400 hover:text-amber-400 cursor-pointer"
        >
          <MessageSquare className="w-5 h-5" />
          <span className="text-[10px] font-semibold">Chat</span>
        </button>
        <button
          type="button"
          onClick={onOpenWallet}
          className="min-h-[44px] min-w-[44px] flex flex-col items-center justify-center gap-0.5 text-amber-400 cursor-pointer"
        >
          <Wallet className="w-5 h-5" />
          <span className="text-[10px] font-semibold">Wallet</span>
        </button>
      </nav>
    </div>
  );
}
