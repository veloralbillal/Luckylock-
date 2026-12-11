import fs from "fs";
import path from "path";
import AdmZip from "adm-zip";
import { getDbSnapshot, pushAuditLog, replaceFullDatabaseSnapshot } from "../db";
import type { LotteryDatabase } from "../types";

const BACKUP_FORMAT_VERSION = "lottery-winner-full-backup-v1";
const MODULE_FORMAT_VERSION = "lottery-winner-module-v1";
const MAX_ZIP_ENTRIES = 2500;
const MAX_ZIP_UNCOMPRESSED_BYTES = 250 * 1024 * 1024; // 250 MB

export const MANAGED_ASSET_DIRS = [
  "brand_media",
  "shop_cover_images",
  "shop_digital_files",
  "gateway_qr_images",
  "support_attachments",
  "app_releases",
  "micro_task_proofs",
] as const;

export type ManagedAssetDir = (typeof MANAGED_ASSET_DIRS)[number];

export type BackupModuleId =
  | "categories"
  | "campaigns"
  | "tickets_purchases"
  | "users"
  | "agents"
  | "sub_agents"
  | "blog"
  | "shop_catalog"
  | "shop_orders"
  | "finance"
  | "gateways"
  | "banners_tasks_promos"
  | "referrals"
  | "settings_brand"
  | "integrations"
  | "support_audit";

export interface BackupModuleSummary {
  id: BackupModuleId;
  label: string;
  description: string;
  fileName: string;
  recordCount: number;
  mediaDirs: ManagedAssetDir[];
  mediaFilesCount: number;
  mediaTotalBytes: number;
}

export interface BackupInventoryCounts {
  users: number;
  agents: number;
  subAgents: number;
  agentApplications: number;
  categories: number;
  lotteries: number;
  tickets: number;
  payments: number;
  withdrawals: number;
  shopItems: number;
  shopCoupons: number;
  shopOrders: number;
  blogPosts: number;
  blogComments: number;
  paymentGateways: number;
  banners: number;
  microTasks: number;
  microTaskSubmissions: number;
  videoPromotions: number;
  liveSupportChats: number;
  auditLogs: number;
  smtpLogs: number;
  smsLogs: number;
}

export interface FullBackupSummary {
  format: string;
  siteName: string;
  generatedAt: string;
  counts: BackupInventoryCounts;
  modules: BackupModuleSummary[];
  mediaFilesCount: number;
  mediaTotalBytes: number;
  estimatedJsonBytes: number;
}

export interface BackupManifest {
  format: string;
  mode: "full" | "selective";
  createdAt: string;
  siteName: string;
  selectedModules: BackupModuleId[];
  counts: BackupInventoryCounts;
  mediaFilesCount: number;
  mediaTotalBytes: number;
  includedDirectories: string[];
}

interface ModuleSpec {
  id: BackupModuleId;
  label: string;
  description: string;
  fileName: string;
  mediaDirs: ManagedAssetDir[];
  includeInstalledLock?: boolean;
  countRecords: (db: LotteryDatabase) => number;
  extractData: (db: LotteryDatabase) => Record<string, unknown>;
  mergeIntoDb: (targetDb: LotteryDatabase, data: Record<string, unknown>) => void;
}

function getAgentRoleIds(db: LotteryDatabase, tier: "agent" | "sub_agent"): Set<string> {
  const ids = new Set<string>();
  for (const a of db.agents || []) {
    const aTier = (a.tier || "agent") as "agent" | "sub_agent";
    if (aTier === tier && a.id) ids.add(a.id);
  }
  return ids;
}

export const BACKUP_MODULE_SPECS: ModuleSpec[] = [
  {
    id: "categories",
    label: "Categories",
    description: "All lottery categories & prize tier templates",
    fileName: "categories.json",
    mediaDirs: [],
    countRecords: (db) => (db.categories || []).length,
    extractData: (db) => ({
      categories: structuredClone(db.categories || []),
    }),
    mergeIntoDb: (targetDb, data) => {
      if (Array.isArray(data.categories)) {
        targetDb.categories = data.categories as LotteryDatabase["categories"];
      }
    },
  },
  {
    id: "campaigns",
    label: "Campaigns & Winners",
    description: "Lotteries, prize tiers, draw results & winners hall",
    fileName: "campaigns.json",
    mediaDirs: [],
    countRecords: (db) =>
      (db.lotteries || []).length +
      (db.lotteryResults || []).length +
      (db.winners || []).length,
    extractData: (db) => ({
      lotteries: structuredClone(db.lotteries || []),
      prizes: structuredClone(db.prizes || []),
      lotteryResults: structuredClone(db.lotteryResults || []),
      winners: structuredClone(db.winners || []),
    }),
    mergeIntoDb: (targetDb, data) => {
      if (Array.isArray(data.lotteries)) targetDb.lotteries = data.lotteries as LotteryDatabase["lotteries"];
      if (Array.isArray(data.prizes)) targetDb.prizes = data.prizes as LotteryDatabase["prizes"];
      if (Array.isArray(data.lotteryResults))
        targetDb.lotteryResults = data.lotteryResults as LotteryDatabase["lotteryResults"];
      if (Array.isArray(data.winners)) targetDb.winners = data.winners as LotteryDatabase["winners"];
    },
  },
  {
    id: "tickets_purchases",
    label: "Tickets & Purchases",
    description: "Issued tickets, slot reservations & checkout purchases",
    fileName: "tickets_purchases.json",
    mediaDirs: [],
    countRecords: (db) =>
      (db.tickets || []).length +
      (db.ticketReservations || []).length +
      (db.purchases || []).length,
    extractData: (db) => ({
      tickets: structuredClone(db.tickets || []),
      ticketReservations: structuredClone(db.ticketReservations || []),
      purchases: structuredClone(db.purchases || []),
    }),
    mergeIntoDb: (targetDb, data) => {
      if (Array.isArray(data.tickets)) targetDb.tickets = data.tickets as LotteryDatabase["tickets"];
      if (Array.isArray(data.ticketReservations))
        targetDb.ticketReservations = data.ticketReservations as LotteryDatabase["ticketReservations"];
      if (Array.isArray(data.purchases)) targetDb.purchases = data.purchases as LotteryDatabase["purchases"];
    },
  },
  {
    id: "users",
    label: "Users & Staff",
    description: "Player, moderator & admin accounts, global chat, follows, DMs & notifications",
    fileName: "users.json",
    mediaDirs: [],
    countRecords: (db) =>
      (db.users || []).filter((u) => u.role !== "agent" && u.role !== "sub_agent").length,
    extractData: (db) => ({
      users: structuredClone(
        (db.users || []).filter((u) => u.role !== "agent" && u.role !== "sub_agent")
      ),
      notifications: structuredClone(db.notifications || []),
      chatMessages: structuredClone(db.chatMessages || []),
      follows: structuredClone(db.follows || []),
      friendRequests: structuredClone(db.friendRequests || []),
      directMessages: structuredClone(db.directMessages || []),
    }),
    mergeIntoDb: (targetDb, data) => {
      if (Array.isArray(data.users)) {
        const preservedAgents = (targetDb.users || []).filter(
          (u) => u.role === "agent" || u.role === "sub_agent"
        );
        const incoming = (data.users as LotteryDatabase["users"]).filter(Boolean);
        // Ensure at least one active admin remains if incoming omitted one
        const hasAdmin = incoming.some((u) => u.role === "admin" && u.status !== "blocked");
        const fallbackAdmins = hasAdmin
          ? []
          : (targetDb.users || []).filter((u) => u.role === "admin" && u.status !== "blocked");
        const mergedMap = new Map<string, LotteryDatabase["users"][number]>();
        for (const u of [...preservedAgents, ...fallbackAdmins, ...incoming]) {
          mergedMap.set(u.id, u);
        }
        targetDb.users = Array.from(mergedMap.values());
      }
      if (Array.isArray(data.notifications))
        targetDb.notifications = data.notifications as LotteryDatabase["notifications"];
      if (Array.isArray(data.chatMessages))
        targetDb.chatMessages = data.chatMessages as LotteryDatabase["chatMessages"];
      if (Array.isArray(data.follows)) targetDb.follows = data.follows as LotteryDatabase["follows"];
      if (Array.isArray(data.friendRequests))
        targetDb.friendRequests = data.friendRequests as LotteryDatabase["friendRequests"];
      if (Array.isArray(data.directMessages))
        targetDb.directMessages = data.directMessages as LotteryDatabase["directMessages"];
    },
  },
  {
    id: "agents",
    label: "Master Agents",
    description: "District Master Agents, logins, applications, program policy & agent SMS sync",
    fileName: "agents.json",
    mediaDirs: [],
    countRecords: (db) => (db.agents || []).filter((a) => (a.tier || "agent") === "agent").length,
    extractData: (db) => {
      const subIds = getAgentRoleIds(db, "sub_agent");
      return {
        agents: structuredClone((db.agents || []).filter((a) => (a.tier || "agent") === "agent")),
        agentUsers: structuredClone((db.users || []).filter((u) => u.role === "agent")),
        agentProgram: structuredClone(db.agentProgram),
        agentApplications: structuredClone(db.agentApplications || []),
        agentSmsConfigs: structuredClone(
          (db.agentSmsConfigs || []).filter((c) => !subIds.has(c.agentId))
        ),
        agentSmsLogs: structuredClone(
          (db.agentSmsLogs || []).filter((l) => !subIds.has(l.agentId))
        ),
      };
    },
    mergeIntoDb: (targetDb, data) => {
      if (Array.isArray(data.agents)) {
        const subAgents = (targetDb.agents || []).filter((a) => a.tier === "sub_agent");
        const incomingMasters = (data.agents as LotteryDatabase["agents"]).map((a) => ({
          ...a,
          tier: (a.tier || "agent") as "agent" | "sub_agent",
        }));
        targetDb.agents = [...incomingMasters, ...subAgents];
      }
      if (Array.isArray(data.agentUsers)) {
        const otherUsers = (targetDb.users || []).filter((u) => u.role !== "agent");
        const incomingUsers = data.agentUsers as LotteryDatabase["users"];
        const merged = new Map<string, LotteryDatabase["users"][number]>();
        for (const u of [...otherUsers, ...incomingUsers]) merged.set(u.id, u);
        targetDb.users = Array.from(merged.values());
      }
      if (data.agentProgram && typeof data.agentProgram === "object") {
        targetDb.agentProgram = data.agentProgram as LotteryDatabase["agentProgram"];
      }
      if (Array.isArray(data.agentApplications)) {
        targetDb.agentApplications = data.agentApplications as LotteryDatabase["agentApplications"];
      }
      const subIds = getAgentRoleIds(targetDb, "sub_agent");
      if (Array.isArray(data.agentSmsConfigs)) {
        const subCfgs = (targetDb.agentSmsConfigs || []).filter((c) => subIds.has(c.agentId));
        targetDb.agentSmsConfigs = [
          ...(data.agentSmsConfigs as NonNullable<LotteryDatabase["agentSmsConfigs"]>),
          ...subCfgs,
        ];
      }
      if (Array.isArray(data.agentSmsLogs)) {
        const subLogs = (targetDb.agentSmsLogs || []).filter((l) => subIds.has(l.agentId));
        targetDb.agentSmsLogs = [
          ...(data.agentSmsLogs as NonNullable<LotteryDatabase["agentSmsLogs"]>),
          ...subLogs,
        ];
      }
    },
  },
  {
    id: "sub_agents",
    label: "Sub-Agents",
    description: "Sub-Agents network, linked logins & sub-agent SMS configs",
    fileName: "sub_agents.json",
    mediaDirs: [],
    countRecords: (db) => (db.agents || []).filter((a) => a.tier === "sub_agent").length,
    extractData: (db) => {
      const subIds = getAgentRoleIds(db, "sub_agent");
      return {
        subAgents: structuredClone((db.agents || []).filter((a) => a.tier === "sub_agent")),
        subAgentUsers: structuredClone((db.users || []).filter((u) => u.role === "sub_agent")),
        subAgentSmsConfigs: structuredClone(
          (db.agentSmsConfigs || []).filter((c) => subIds.has(c.agentId))
        ),
        subAgentSmsLogs: structuredClone(
          (db.agentSmsLogs || []).filter((l) => subIds.has(l.agentId))
        ),
      };
    },
    mergeIntoDb: (targetDb, data) => {
      if (Array.isArray(data.subAgents)) {
        const masterAgents = (targetDb.agents || []).filter((a) => (a.tier || "agent") !== "sub_agent");
        const incomingSubs = (data.subAgents as LotteryDatabase["agents"]).map((a) => ({
          ...a,
          tier: "sub_agent" as const,
        }));
        targetDb.agents = [...masterAgents, ...incomingSubs];
      }
      if (Array.isArray(data.subAgentUsers)) {
        const otherUsers = (targetDb.users || []).filter((u) => u.role !== "sub_agent");
        const incomingUsers = data.subAgentUsers as LotteryDatabase["users"];
        const merged = new Map<string, LotteryDatabase["users"][number]>();
        for (const u of [...otherUsers, ...incomingUsers]) merged.set(u.id, u);
        targetDb.users = Array.from(merged.values());
      }
      const prevSubIds = getAgentRoleIds(targetDb, "sub_agent");
      if (Array.isArray(data.subAgentSmsConfigs)) {
        const nonSubCfgs = (targetDb.agentSmsConfigs || []).filter((c) => !prevSubIds.has(c.agentId));
        targetDb.agentSmsConfigs = [
          ...nonSubCfgs,
          ...(data.subAgentSmsConfigs as NonNullable<LotteryDatabase["agentSmsConfigs"]>),
        ];
      }
      if (Array.isArray(data.subAgentSmsLogs)) {
        const nonSubLogs = (targetDb.agentSmsLogs || []).filter((l) => !prevSubIds.has(l.agentId));
        targetDb.agentSmsLogs = [
          ...nonSubLogs,
          ...(data.subAgentSmsLogs as NonNullable<LotteryDatabase["agentSmsLogs"]>),
        ];
      }
    },
  },
  {
    id: "blog",
    label: "Blog & Comments",
    description: "Published articles, SEO blog posts & reader comments",
    fileName: "blog.json",
    mediaDirs: [],
    countRecords: (db) => (db.blogPosts || []).length + (db.blogComments || []).length,
    extractData: (db) => ({
      blogPosts: structuredClone(db.blogPosts || []),
      blogComments: structuredClone(db.blogComments || []),
    }),
    mergeIntoDb: (targetDb, data) => {
      if (Array.isArray(data.blogPosts)) targetDb.blogPosts = data.blogPosts as LotteryDatabase["blogPosts"];
      if (Array.isArray(data.blogComments))
        targetDb.blogComments = data.blogComments as LotteryDatabase["blogComments"];
    },
  },
  {
    id: "shop_catalog",
    label: "Shop Products & Coupons",
    description: "Shop items, coupons, product cover images & digital asset files",
    fileName: "shop_catalog.json",
    mediaDirs: ["shop_cover_images", "shop_digital_files"],
    countRecords: (db) => (db.shopItems || []).length + (db.shopCoupons || []).length,
    extractData: (db) => ({
      shopItems: structuredClone(db.shopItems || []),
      shopCoupons: structuredClone(db.shopCoupons || []),
    }),
    mergeIntoDb: (targetDb, data) => {
      if (Array.isArray(data.shopItems)) targetDb.shopItems = data.shopItems as LotteryDatabase["shopItems"];
      if (Array.isArray(data.shopCoupons))
        targetDb.shopCoupons = data.shopCoupons as LotteryDatabase["shopCoupons"];
    },
  },
  {
    id: "shop_orders",
    label: "Shop Orders & Inbox",
    description: "Shop order history, fulfillment & buyer inbox messages",
    fileName: "shop_orders.json",
    mediaDirs: [],
    countRecords: (db) => (db.shopOrders || []).length + (db.shopInboxMessages || []).length,
    extractData: (db) => ({
      shopOrders: structuredClone(db.shopOrders || []),
      shopInboxMessages: structuredClone(db.shopInboxMessages || []),
    }),
    mergeIntoDb: (targetDb, data) => {
      if (Array.isArray(data.shopOrders)) targetDb.shopOrders = data.shopOrders as LotteryDatabase["shopOrders"];
      if (Array.isArray(data.shopInboxMessages))
        targetDb.shopInboxMessages = data.shopInboxMessages as LotteryDatabase["shopInboxMessages"];
    },
  },
  {
    id: "finance",
    label: "Deposits & Withdrawals",
    description: "Payment deposits, withdrawal requests & wallet transactions",
    fileName: "finance.json",
    mediaDirs: [],
    countRecords: (db) =>
      (db.payments || []).length + (db.withdrawals || []).length + (db.transactions || []).length,
    extractData: (db) => ({
      payments: structuredClone(db.payments || []),
      withdrawals: structuredClone(db.withdrawals || []),
      transactions: structuredClone(db.transactions || []),
    }),
    mergeIntoDb: (targetDb, data) => {
      if (Array.isArray(data.payments)) targetDb.payments = data.payments as LotteryDatabase["payments"];
      if (Array.isArray(data.withdrawals))
        targetDb.withdrawals = data.withdrawals as LotteryDatabase["withdrawals"];
      if (Array.isArray(data.transactions))
        targetDb.transactions = data.transactions as LotteryDatabase["transactions"];
    },
  },
  {
    id: "gateways",
    label: "Payment Gateways & QR",
    description: "MFS/Bank gateway configs & uploaded QR images",
    fileName: "gateways.json",
    mediaDirs: ["gateway_qr_images"],
    countRecords: (db) => (db.paymentGateways || []).length,
    extractData: (db) => ({
      paymentGateways: structuredClone(db.paymentGateways || []),
    }),
    mergeIntoDb: (targetDb, data) => {
      if (Array.isArray(data.paymentGateways))
        targetDb.paymentGateways = data.paymentGateways as LotteryDatabase["paymentGateways"];
    },
  },
  {
    id: "banners_tasks_promos",
    label: "Banners, Tasks & Promos",
    description: "Hero banners, Lucky Wheel, Daily Tasks, Micro Tasks, Proof Uploads & Video Promos",
    fileName: "banners_tasks_promos.json",
    mediaDirs: ["micro_task_proofs"],
    countRecords: (db) =>
      (db.banners || []).length +
      (db.microTasks || []).length +
      (db.microTaskSubmissions || []).length +
      (db.wheelSpins || []).length +
      (db.dailyTaskClaims || []).length +
      (db.videoPromotions || []).length,
    extractData: (db) => ({
      banners: structuredClone(db.banners || []),
      wheelSpins: structuredClone(db.wheelSpins || []),
      dailyTaskClaims: structuredClone(db.dailyTaskClaims || []),
      microTasks: structuredClone(db.microTasks || []),
      microTaskSubmissions: structuredClone(db.microTaskSubmissions || []),
      videoPromotions: structuredClone(db.videoPromotions || []),
    }),
    mergeIntoDb: (targetDb, data) => {
      if (Array.isArray(data.banners)) targetDb.banners = data.banners as LotteryDatabase["banners"];
      if (Array.isArray(data.wheelSpins)) targetDb.wheelSpins = data.wheelSpins as LotteryDatabase["wheelSpins"];
      if (Array.isArray(data.dailyTaskClaims))
        targetDb.dailyTaskClaims = data.dailyTaskClaims as LotteryDatabase["dailyTaskClaims"];
      if (Array.isArray(data.microTasks)) targetDb.microTasks = data.microTasks as LotteryDatabase["microTasks"];
      if (Array.isArray(data.microTaskSubmissions))
        targetDb.microTaskSubmissions =
          data.microTaskSubmissions as LotteryDatabase["microTaskSubmissions"];
      if (Array.isArray(data.videoPromotions))
        targetDb.videoPromotions = data.videoPromotions as LotteryDatabase["videoPromotions"];
    },
  },
  {
    id: "referrals",
    label: "Referrals & Commissions",
    description: "Referral bonus policy & earned commission ledger",
    fileName: "referrals.json",
    mediaDirs: [],
    countRecords: (db) => (db.referrals?.commissions || []).length + (db.referrals ? 1 : 0),
    extractData: (db) => ({
      referrals: structuredClone(db.referrals),
    }),
    mergeIntoDb: (targetDb, data) => {
      if (data.referrals && typeof data.referrals === "object") {
        targetDb.referrals = data.referrals as LotteryDatabase["referrals"];
      }
    },
  },
  {
    id: "settings_brand",
    label: "Settings, Brand, SEO & APKs",
    description: "Site settings, checkout brand, SEO/OG, plugins, server, security & APK releases",
    fileName: "settings_brand.json",
    mediaDirs: ["brand_media", "app_releases"],
    includeInstalledLock: true,
    countRecords: (db) => 1 + (db.plugins || []).length,
    extractData: (db) => ({
      settings: structuredClone(db.settings),
      plugins: structuredClone(db.plugins || []),
      serverCluster: structuredClone(db.serverCluster),
      security: structuredClone(db.security),
    }),
    mergeIntoDb: (targetDb, data) => {
      if (data.settings && typeof data.settings === "object") {
        targetDb.settings = data.settings as LotteryDatabase["settings"];
      }
      if (Array.isArray(data.plugins)) targetDb.plugins = data.plugins as LotteryDatabase["plugins"];
      if (data.serverCluster && typeof data.serverCluster === "object") {
        targetDb.serverCluster = data.serverCluster as LotteryDatabase["serverCluster"];
      }
      if (data.security && typeof data.security === "object") {
        targetDb.security = data.security as LotteryDatabase["security"];
      }
    },
  },
  {
    id: "integrations",
    label: "SMTP, Telegram & SMS Sync",
    description: "SMTP/API mail config & logs, Telegram bot & Admin SMS forwarder",
    fileName: "integrations.json",
    mediaDirs: [],
    countRecords: (db) =>
      (db.smtpConfig?.host || db.smtpConfig?.username || db.smtpConfig?.fromEmail ? 1 : 0) +
      (db.telegramBotConfig?.botToken ? 1 : 0) +
      (db.smsForwarderConfig?.secretKey ? 1 : 0) +
      (db.smtpLogs || []).length +
      (db.smsLogs || []).length +
      (db.telegramBotLogs || []).length,
    extractData: (db) => ({
      smtpConfig: structuredClone(db.smtpConfig),
      smtpLogs: structuredClone(db.smtpLogs || []),
      telegramBotConfig: structuredClone(db.telegramBotConfig),
      telegramBotLogs: structuredClone(db.telegramBotLogs || []),
      smsForwarderConfig: structuredClone(db.smsForwarderConfig),
      smsLogs: structuredClone(db.smsLogs || []),
    }),
    mergeIntoDb: (targetDb, data) => {
      if (data.smtpConfig && typeof data.smtpConfig === "object")
        targetDb.smtpConfig = data.smtpConfig as LotteryDatabase["smtpConfig"];
      if (Array.isArray(data.smtpLogs)) targetDb.smtpLogs = data.smtpLogs as LotteryDatabase["smtpLogs"];
      if (data.telegramBotConfig && typeof data.telegramBotConfig === "object")
        targetDb.telegramBotConfig = data.telegramBotConfig as LotteryDatabase["telegramBotConfig"];
      if (Array.isArray(data.telegramBotLogs))
        targetDb.telegramBotLogs = data.telegramBotLogs as LotteryDatabase["telegramBotLogs"];
      if (data.smsForwarderConfig && typeof data.smsForwarderConfig === "object")
        targetDb.smsForwarderConfig = data.smsForwarderConfig as LotteryDatabase["smsForwarderConfig"];
      if (Array.isArray(data.smsLogs)) targetDb.smsLogs = data.smsLogs as LotteryDatabase["smsLogs"];
    },
  },
  {
    id: "support_audit",
    label: "Live Support & Audit Logs",
    description: "Support tickets, staff reps, support attachments & audit trail",
    fileName: "support_audit.json",
    mediaDirs: ["support_attachments"],
    countRecords: (db) =>
      (db.liveSupport?.chats || []).length + (db.auditLogs || []).length,
    extractData: (db) => ({
      liveSupport: structuredClone(db.liveSupport),
      auditLogs: structuredClone(db.auditLogs || []),
    }),
    mergeIntoDb: (targetDb, data) => {
      if (data.liveSupport && typeof data.liveSupport === "object")
        targetDb.liveSupport = data.liveSupport as LotteryDatabase["liveSupport"];
      if (Array.isArray(data.auditLogs))
        targetDb.auditLogs = data.auditLogs as LotteryDatabase["auditLogs"];
    },
  },
];

const MODULE_SPEC_BY_ID = new Map<BackupModuleId, ModuleSpec>(
  BACKUP_MODULE_SPECS.map((m) => [m.id, m])
);

export const ALL_BACKUP_MODULE_IDS: BackupModuleId[] = BACKUP_MODULE_SPECS.map((m) => m.id);

function getDataDir(): string {
  return path.resolve(process.cwd(), "data");
}

function isExcludedRootDbFile(fileName: string): boolean {
  if (fileName === "lottery_db.json" || fileName === "lottery_db.backup.json") return true;
  if (fileName.endsWith(".tmp")) return true;
  if (fileName.startsWith("lottery_db.corrupt.") && fileName.endsWith(".json")) return true;
  if (fileName.startsWith("lottery_db.pre-restore.") && fileName.endsWith(".json")) return true;
  return false;
}

function collectDataFiles(
  dataDir: string
): Array<{ absPath: string; relPosixPath: string; sizeBytes: number; topDir: string }> {
  const results: Array<{ absPath: string; relPosixPath: string; sizeBytes: number; topDir: string }> =
    [];
  if (!fs.existsSync(dataDir)) return results;

  const walk = (dir: string, relBase: string) => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      if (!relBase && isExcludedRootDbFile(entry.name)) continue;

      const absPath = path.join(dir, entry.name);
      const relPosix = relBase ? `${relBase}/${entry.name}` : entry.name;

      if (entry.isDirectory()) {
        walk(absPath, relPosix);
      } else if (entry.isFile()) {
        const stat = fs.statSync(absPath);
        const topDir = relPosix.includes("/") ? relPosix.split("/")[0] : ".";
        results.push({
          absPath,
          relPosixPath: relPosix,
          sizeBytes: stat.size,
          topDir,
        });
      }
    }
  };

  walk(dataDir, "");
  results.sort((a, b) => a.relPosixPath.localeCompare(b.relPosixPath));
  return results;
}

function buildCounts(db: LotteryDatabase): BackupInventoryCounts {
  return {
    users: (db.users || []).filter((u) => u.role !== "agent" && u.role !== "sub_agent").length,
    agents: (db.agents || []).filter((a) => (a.tier || "agent") === "agent").length,
    subAgents: (db.agents || []).filter((a) => a.tier === "sub_agent").length,
    agentApplications: (db.agentApplications || []).length,
    categories: (db.categories || []).length,
    lotteries: (db.lotteries || []).length,
    tickets: (db.tickets || []).length,
    payments: (db.payments || []).length,
    withdrawals: (db.withdrawals || []).length,
    shopItems: (db.shopItems || []).length,
    shopCoupons: (db.shopCoupons || []).length,
    shopOrders: (db.shopOrders || []).length,
    blogPosts: (db.blogPosts || []).length,
    blogComments: (db.blogComments || []).length,
    paymentGateways: (db.paymentGateways || []).length,
    banners: (db.banners || []).length,
    microTasks: (db.microTasks || []).length,
    microTaskSubmissions: (db.microTaskSubmissions || []).length,
    videoPromotions: (db.videoPromotions || []).length,
    liveSupportChats: (db.liveSupport?.chats || []).length,
    auditLogs: (db.auditLogs || []).length,
    smtpLogs: (db.smtpLogs || []).length,
    smsLogs: (db.smsLogs || []).length,
  };
}

export function normalizeRequestedModuleIds(rawModules?: string[] | null): BackupModuleId[] {
  if (!rawModules || rawModules.length === 0) {
    return [...ALL_BACKUP_MODULE_IDS];
  }
  const unique = new Set<BackupModuleId>();
  for (const id of rawModules) {
    const clean = String(id || "").trim() as BackupModuleId;
    if (clean === ("all" as unknown as BackupModuleId)) {
      return [...ALL_BACKUP_MODULE_IDS];
    }
    if (MODULE_SPEC_BY_ID.has(clean)) {
      unique.add(clean);
    }
  }
  if (unique.size === 0) {
    throw new Error("No valid backup export modules were selected.");
  }
  // Keep deterministic catalog order
  return ALL_BACKUP_MODULE_IDS.filter((id) => unique.has(id));
}

export function getFullBackupSummary(): FullBackupSummary {
  const dataDir = getDataDir();
  const db = getDbSnapshot();
  const files = collectDataFiles(dataDir);
  const mediaTotalBytes = files.reduce((acc, f) => acc + f.sizeBytes, 0);
  const estimatedJsonBytes = Buffer.byteLength(JSON.stringify(db, null, 2), "utf8");

  const filesByTopDir = new Map<string, { count: number; bytes: number }>();
  for (const f of files) {
    const prev = filesByTopDir.get(f.topDir) || { count: 0, bytes: 0 };
    prev.count += 1;
    prev.bytes += f.sizeBytes;
    filesByTopDir.set(f.topDir, prev);
  }

  const modules: BackupModuleSummary[] = BACKUP_MODULE_SPECS.map((spec) => {
    let mediaFilesCount = 0;
    let modBytes = 0;
    for (const dir of spec.mediaDirs) {
      const stats = filesByTopDir.get(dir);
      if (stats) {
        mediaFilesCount += stats.count;
        modBytes += stats.bytes;
      }
    }
    if (spec.includeInstalledLock) {
      const rootLock = files.find((f) => f.relPosixPath === ".installed.lock");
      if (rootLock) {
        mediaFilesCount += 1;
        modBytes += rootLock.sizeBytes;
      }
    }
    return {
      id: spec.id,
      label: spec.label,
      description: spec.description,
      fileName: spec.fileName,
      recordCount: spec.countRecords(db),
      mediaDirs: [...spec.mediaDirs],
      mediaFilesCount,
      mediaTotalBytes: modBytes,
    };
  });

  return {
    format: BACKUP_FORMAT_VERSION,
    siteName: db.settings?.siteName || "Lottery Winner",
    generatedAt: new Date().toISOString(),
    counts: buildCounts(db),
    modules,
    mediaFilesCount: files.length,
    mediaTotalBytes,
    estimatedJsonBytes,
  };
}

export function buildSingleModuleJsonExport(moduleIdRaw: string): {
  buffer: Buffer;
  fileName: string;
  module: BackupModuleSummary;
} {
  const cleanId = String(moduleIdRaw || "").trim() as BackupModuleId;
  const spec = MODULE_SPEC_BY_ID.get(cleanId);
  if (!spec) {
    throw new Error(`Unknown export module "${moduleIdRaw}".`);
  }

  const db = getDbSnapshot();
  const nowIso = new Date().toISOString();
  const siteSlug =
    (db.settings?.siteName || "lottery-winner")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "site";

  const payload = {
    format: MODULE_FORMAT_VERSION,
    moduleId: spec.id,
    label: spec.label,
    exportedAt: nowIso,
    siteName: db.settings?.siteName || "Lottery Winner",
    recordCount: spec.countRecords(db),
    data: spec.extractData(db),
  };

  const stamp = nowIso.replace(/[:.]/g, "-").slice(0, 19);
  const fileName = `${siteSlug}-${spec.id}-${stamp}.json`;
  const buffer = Buffer.from(JSON.stringify(payload, null, 2), "utf8");

  return {
    buffer,
    fileName,
    module: {
      id: spec.id,
      label: spec.label,
      description: spec.description,
      fileName: spec.fileName,
      recordCount: spec.countRecords(db),
      mediaDirs: [...spec.mediaDirs],
      mediaFilesCount: 0,
      mediaTotalBytes: 0,
    },
  };
}

export function buildSelectiveBackupArchiveBuffer(requestedModules?: string[] | null): {
  buffer: Buffer;
  fileName: string;
  manifest: BackupManifest;
} {
  const selectedIds = normalizeRequestedModuleIds(requestedModules);
  const isFullExport = selectedIds.length === ALL_BACKUP_MODULE_IDS.length;

  const dataDir = getDataDir();
  const db = getDbSnapshot();
  const allFiles = collectDataFiles(dataDir);
  const nowIso = new Date().toISOString();
  const siteSlug =
    (db.settings?.siteName || "lottery-winner")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "site";

  const allowedDirs = new Set<string>();
  let includeInstalledLock = false;
  for (const modId of selectedIds) {
    const spec = MODULE_SPEC_BY_ID.get(modId)!;
    for (const d of spec.mediaDirs) allowedDirs.add(d);
    if (spec.includeInstalledLock) includeInstalledLock = true;
  }

  const includedFiles = isFullExport
    ? allFiles
    : allFiles.filter(
        (f) =>
          allowedDirs.has(f.topDir) ||
          (includeInstalledLock && f.relPosixPath === ".installed.lock")
      );

  const includedDirs = Array.from(
    new Set(
      includedFiles
        .map((f) => (f.relPosixPath.includes("/") ? f.relPosixPath.split("/")[0] : "."))
        .filter(Boolean)
    )
  );

  const manifest: BackupManifest = {
    format: BACKUP_FORMAT_VERSION,
    mode: isFullExport ? "full" : "selective",
    createdAt: nowIso,
    siteName: db.settings?.siteName || "Lottery Winner",
    selectedModules: selectedIds,
    counts: buildCounts(db),
    mediaFilesCount: includedFiles.length,
    mediaTotalBytes: includedFiles.reduce((acc, f) => acc + f.sizeBytes, 0),
    includedDirectories: includedDirs,
  };

  const zip = new AdmZip();
  zip.addFile("backup-manifest.json", Buffer.from(JSON.stringify(manifest, null, 2), "utf8"));

  if (isFullExport) {
    zip.addFile("database/lottery_db.json", Buffer.from(JSON.stringify(db, null, 2), "utf8"));
  }

  // Always write each selected module cleanly into its own separate file under modules/
  for (const modId of selectedIds) {
    const spec = MODULE_SPEC_BY_ID.get(modId)!;
    const modEnvelope = {
      format: MODULE_FORMAT_VERSION,
      moduleId: spec.id,
      label: spec.label,
      exportedAt: nowIso,
      siteName: db.settings?.siteName || "Lottery Winner",
      recordCount: spec.countRecords(db),
      data: spec.extractData(db),
    };
    zip.addFile(`modules/${spec.fileName}`, Buffer.from(JSON.stringify(modEnvelope, null, 2), "utf8"));
  }

  for (const file of includedFiles) {
    const content = fs.readFileSync(file.absPath);
    zip.addFile(`files/${file.relPosixPath}`, content);
  }

  const stamp = nowIso.replace(/[:.]/g, "-").slice(0, 19);
  const labelSuffix = isFullExport
    ? "full-backup"
    : selectedIds.length === 1
    ? `${selectedIds[0]}-backup`
    : `custom-${selectedIds.length}-modules`;
  const fileName = `${siteSlug}-${labelSuffix}-${stamp}.zip`;
  const buffer = zip.toBuffer();

  return { buffer, fileName, manifest };
}

export function buildFullBackupArchiveBuffer(): {
  buffer: Buffer;
  fileName: string;
  manifest: BackupManifest;
} {
  return buildSelectiveBackupArchiveBuffer(null);
}

export function buildFullDatabaseJsonExport(): {
  buffer: Buffer;
  fileName: string;
  counts: BackupInventoryCounts;
} {
  const db = getDbSnapshot();
  const nowIso = new Date().toISOString();
  const siteSlug =
    (db.settings?.siteName || "lottery-winner")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "site";
  const stamp = nowIso.replace(/[:.]/g, "-").slice(0, 19);
  const fileName = `${siteSlug}-database-full-${stamp}.json`;
  const buffer = Buffer.from(JSON.stringify(db, null, 2), "utf8");
  return {
    buffer,
    fileName,
    counts: buildCounts(db),
  };
}

function validateSafeRelativeArchivePath(rawRelPath: string): string {
  const normalized = String(rawRelPath || "")
    .replace(/\\/g, "/")
    .trim();
  if (!normalized || normalized.includes("\0")) {
    throw new Error("Invalid file path in backup archive.");
  }
  if (normalized.startsWith("/") || /^[a-zA-Z]:/.test(normalized)) {
    throw new Error(`Unsafe absolute path detected in backup archive: ${normalized}`);
  }
  const segments = normalized.split("/").filter((s) => s.length > 0 && s !== ".");
  if (segments.length === 0) {
    throw new Error("Empty file path in backup archive.");
  }
  for (const seg of segments) {
    if (seg === "..") {
      throw new Error(`Unsafe path traversal segment detected in backup archive: ${normalized}`);
    }
  }
  return segments.join("/");
}

function assertValidDatabaseStructure(parsed: unknown): LotteryDatabase {
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Backup database JSON is not a valid object.");
  }
  const candidate = parsed as Partial<LotteryDatabase>;
  if (!Array.isArray(candidate.users)) {
    throw new Error("Backup database is missing the users collection.");
  }
  if (!Array.isArray(candidate.lotteries)) {
    throw new Error("Backup database is missing the lotteries collection.");
  }
  if (!candidate.settings || typeof candidate.settings !== "object") {
    throw new Error("Backup database is missing platform site settings.");
  }
  if (!Array.isArray(candidate.paymentGateways)) {
    throw new Error("Backup database is missing payment gateways configuration.");
  }
  const hasAdmin = candidate.users.some((u) => u && u.role === "admin" && u.status !== "blocked");
  if (!hasAdmin) {
    throw new Error("Backup database does not contain an active administrator account.");
  }
  return candidate as LotteryDatabase;
}

export async function restoreFullBackupArchive(
  rawBuffer: Buffer,
  actor: { id: string; username: string; ipAddress?: string }
): Promise<{
  mode: "zip_full" | "zip_selective" | "json_database" | "json_module";
  restoredModules: BackupModuleId[];
  restoredFilesCount: number;
  safetyBackupFile: string | null;
  counts: BackupInventoryCounts;
  siteName: string;
}> {
  if (!Buffer.isBuffer(rawBuffer) || rawBuffer.length < 2) {
    throw new Error("Uploaded backup file is empty.");
  }

  const dataDir = getDataDir();
  const isZipMagic = rawBuffer[0] === 0x50 && rawBuffer[1] === 0x4b;

  let nextDb: LotteryDatabase;
  let mode: "zip_full" | "zip_selective" | "json_database" | "json_module" = "json_database";
  let restoredModules: BackupModuleId[] = [...ALL_BACKUP_MODULE_IDS];
  const pendingFilesToWrite: Array<{ targetPath: string; relPosixPath: string; data: Buffer }> = [];
  const dirsToRefresh = new Set<ManagedAssetDir>();

  if (!isZipMagic) {
    const text = rawBuffer.toString("utf8").replace(/^\uFEFF/, "").trim();
    if (!text.startsWith("{")) {
      throw new Error(
        "Unsupported backup file format. Please upload a .zip Backup or valid .json backup file."
      );
    }
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(text);
    } catch {
      throw new Error("Uploaded JSON backup file is corrupted or invalid JSON.");
    }

    const obj = parsedJson as {
      format?: string;
      moduleId?: string;
      data?: Record<string, unknown>;
    };
    if (obj && obj.format === MODULE_FORMAT_VERSION && typeof obj.moduleId === "string" && obj.data) {
      const modId = obj.moduleId.trim() as BackupModuleId;
      const spec = MODULE_SPEC_BY_ID.get(modId);
      if (!spec) {
        throw new Error(`Unsupported backup module "${obj.moduleId}".`);
      }
      mode = "json_module";
      restoredModules = [modId];
      nextDb = structuredClone(getDbSnapshot());
      spec.mergeIntoDb(nextDb, obj.data);
    } else {
      mode = "json_database";
      nextDb = assertValidDatabaseStructure(parsedJson);
    }
  } else {
    let zip: AdmZip;
    try {
      zip = new AdmZip(rawBuffer);
    } catch {
      throw new Error("Uploaded ZIP archive is corrupted or unreadable.");
    }

    const entries = zip.getEntries();
    if (entries.length === 0) {
      throw new Error("Uploaded backup ZIP archive is empty.");
    }
    if (entries.length > MAX_ZIP_ENTRIES) {
      throw new Error(`Backup archive exceeds maximum entry limit (${MAX_ZIP_ENTRIES} files).`);
    }

    let totalUncompressed = 0;
    let dbJsonEntryData: Buffer | null = null;
    const moduleEntries: Array<{ fileName: string; data: Buffer }> = [];

    for (const entry of entries) {
      if (entry.isDirectory) continue;
      const unixMode = (Number(entry.header?.attr || 0) >>> 16) & 0o170000;
      if (unixMode === 0o120000) {
        throw new Error("Unsafe symlink entry detected in backup archive.");
      }
      const entryName = String(entry.entryName || "").replace(/\\/g, "/");
      if (!entryName || entryName.startsWith("__MACOSX/") || entryName.endsWith("/.DS_Store")) {
        continue;
      }

      const safeEntryPath = validateSafeRelativeArchivePath(entryName);
      const declaredSize = Number(entry.header?.size || 0);
      if (declaredSize < 0 || totalUncompressed + declaredSize > MAX_ZIP_UNCOMPRESSED_BYTES) {
        throw new Error("Backup archive uncompressed content exceeds 250 MB safety limit.");
      }
      const data = entry.getData();
      totalUncompressed += data.length;
      if (totalUncompressed > MAX_ZIP_UNCOMPRESSED_BYTES) {
        throw new Error("Backup archive uncompressed content exceeds 250 MB safety limit.");
      }

      if (safeEntryPath === "database/lottery_db.json" || safeEntryPath === "lottery_db.json") {
        dbJsonEntryData = data;
        continue;
      }

      if (safeEntryPath === "backup-manifest.json") {
        continue;
      }

      if (safeEntryPath.startsWith("modules/") && safeEntryPath.endsWith(".json")) {
        moduleEntries.push({
          fileName: path.posix.basename(safeEntryPath),
          data,
        });
        continue;
      }

      if (safeEntryPath.startsWith("files/")) {
        const innerRel = validateSafeRelativeArchivePath(safeEntryPath.slice("files/".length));
        const baseName = path.posix.basename(innerRel);
        if (!innerRel.includes("/") && isExcludedRootDbFile(baseName)) {
          continue;
        }
        const resolved = path.resolve(dataDir, innerRel);
        if (!resolved.startsWith(dataDir + path.sep)) {
          throw new Error(`Unsafe backup extraction path blocked: ${innerRel}`);
        }
        pendingFilesToWrite.push({
          targetPath: resolved,
          relPosixPath: innerRel,
          data,
        });
      }
    }

    if (dbJsonEntryData) {
      mode = "zip_full";
      restoredModules = [...ALL_BACKUP_MODULE_IDS];
      for (const dirName of MANAGED_ASSET_DIRS) dirsToRefresh.add(dirName);

      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(dbJsonEntryData.toString("utf8").replace(/^\uFEFF/, ""));
      } catch {
        throw new Error("database/lottery_db.json inside backup ZIP is invalid JSON.");
      }
      nextDb = assertValidDatabaseStructure(parsedJson);
    } else if (moduleEntries.length > 0) {
      mode = "zip_selective";
      nextDb = structuredClone(getDbSnapshot());
      const appliedIds: BackupModuleId[] = [];

      for (const modEntry of moduleEntries) {
        let parsedMod: {
          moduleId?: string;
          data?: Record<string, unknown>;
        };
        try {
          parsedMod = JSON.parse(modEntry.data.toString("utf8").replace(/^\uFEFF/, ""));
        } catch {
          throw new Error(`Invalid module JSON in backup ZIP: ${modEntry.fileName}`);
        }
        const guessedId = (parsedMod.moduleId ||
          modEntry.fileName.replace(/\.json$/i, "")) as BackupModuleId;
        const spec = MODULE_SPEC_BY_ID.get(guessedId);
        if (!spec || !parsedMod.data || typeof parsedMod.data !== "object") {
          throw new Error(`Unrecognized module data in backup ZIP: ${modEntry.fileName}`);
        }
        spec.mergeIntoDb(nextDb, parsedMod.data);
        appliedIds.push(spec.id);
        for (const d of spec.mediaDirs) dirsToRefresh.add(d);
      }

      restoredModules = appliedIds;
    } else {
      throw new Error(
        "Backup ZIP is missing database/lottery_db.json or modules/*.json. Please upload a valid backup archive."
      );
    }
  }

  if (!Array.isArray(nextDb.auditLogs)) {
    nextDb.auditLogs = [];
  }
  pushAuditLog(
    nextDb,
    { id: actor.id, username: actor.username },
    "ADMIN_FULL_BACKUP_RESTORED",
    "system_backup",
    null,
    {
      mode,
      restoredModules,
      restoredFilesCount: pendingFilesToWrite.length,
    },
    actor.ipAddress || "127.0.0.1"
  );

  if (mode === "zip_full" || mode === "zip_selective") {
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    for (const dirName of dirsToRefresh) {
      const dirPath = path.join(dataDir, dirName);
      if (fs.existsSync(dirPath)) {
        fs.rmSync(dirPath, { recursive: true, force: true });
      }
      fs.mkdirSync(dirPath, { recursive: true });
    }
    for (const fileItem of pendingFilesToWrite) {
      const parentDir = path.dirname(fileItem.targetPath);
      if (!fs.existsSync(parentDir)) {
        fs.mkdirSync(parentDir, { recursive: true });
      }
      fs.writeFileSync(fileItem.targetPath, fileItem.data);
    }
  }

  const { safetyBackupFile, restoredDb } = await replaceFullDatabaseSnapshot(nextDb);

  return {
    mode,
    restoredModules,
    restoredFilesCount: pendingFilesToWrite.length,
    safetyBackupFile,
    counts: buildCounts(restoredDb),
    siteName: restoredDb.settings?.siteName || "Lottery Winner",
  };
}
