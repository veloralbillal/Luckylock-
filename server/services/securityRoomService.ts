import crypto from "crypto";
import { normalizeIpAddress } from "../security";
import type {
  BlockedIpRecord,
  LotteryDatabase,
  SecurityEventRecord,
  SecurityPolicyConfig,
  SecurityRoomState,
  User,
} from "../types";

export const DEFAULT_SECURITY_POLICY: SecurityPolicyConfig = {
  oneClickRegistrationEnabled: true,
  requirePrivacyConsent: true,
  requireRegisterCaptcha: false,
  requireLoginCaptcha: false,
  maxAccountsPerIp: 5,
  autoSuspendMultiAccount: false,
  autoBlockIpOnMultiAccount: false,
  enforceDeviceFingerprint: false,
  blockDisposableEmails: true,
  maxFailedLogins: 5,
  lockoutMinutes: 15,
  registrationCooldownSeconds: 0,
};

export function createDefaultSecurityRoom(): SecurityRoomState {
  return {
    policy: { ...DEFAULT_SECURITY_POLICY },
    blockedIps: [],
    events: [],
    updatedAt: new Date().toISOString(),
  };
}

// ---------- Math Captcha Store (5 min TTL, one-time use) ----------
interface CaptchaEntry {
  id: string;
  question: string;
  answer: number;
  expiresAt: number;
}

const captchaStore = new Map<string, CaptchaEntry>();
const CAPTCHA_TTL_MS = 5 * 60 * 1000;

function pruneExpiredCaptchas(): void {
  const now = Date.now();
  for (const [id, entry] of captchaStore.entries()) {
    if (entry.expiresAt <= now) {
      captchaStore.delete(id);
    }
  }
}

export function issueMathCaptcha(): {
  captchaId: string;
  question: string;
  expiresInSec: number;
} {
  pruneExpiredCaptchas();
  // Cap memory footprint
  if (captchaStore.size > 4000) {
    const oldestKey = captchaStore.keys().next().value;
    if (oldestKey) captchaStore.delete(oldestKey);
  }

  const ops = ["+", "-", "×"] as const;
  const op = ops[crypto.randomInt(0, ops.length)];
  let a = 0;
  let b = 0;
  let answer = 0;

  if (op === "+") {
    a = crypto.randomInt(4, 25);
    b = crypto.randomInt(3, 19);
    answer = a + b;
  } else if (op === "-") {
    a = crypto.randomInt(12, 35);
    b = crypto.randomInt(2, a - 1);
    answer = a - b;
  } else {
    a = crypto.randomInt(2, 9);
    b = crypto.randomInt(2, 9);
    answer = a * b;
  }

  const captchaId = `cap_${crypto.randomBytes(10).toString("hex")}`;
  const question = `${a} ${op} ${b} = ?`;
  captchaStore.set(captchaId, {
    id: captchaId,
    question,
    answer,
    expiresAt: Date.now() + CAPTCHA_TTL_MS,
  });

  return {
    captchaId,
    question,
    expiresInSec: Math.round(CAPTCHA_TTL_MS / 1000),
  };
}

export function verifyMathCaptcha(
  captchaId: unknown,
  captchaAnswer: unknown
): { ok: boolean; error?: string } {
  pruneExpiredCaptchas();
  const id = typeof captchaId === "string" ? captchaId.trim() : "";
  if (!id) {
    return { ok: false, error: "Please solve the math security question first." };
  }
  const entry = captchaStore.get(id);
  if (!entry) {
    return { ok: false, error: "Math question expired. Please solve the new math question." };
  }
  // One-time use to stop replay attacks
  captchaStore.delete(id);

  const raw = String(captchaAnswer ?? "").trim();
  if (!raw || !/^-?\d+$/.test(raw)) {
    return { ok: false, error: "Please enter a valid number for the math security question." };
  }
  const parsed = Number.parseInt(raw, 10);
  if (parsed !== entry.answer) {
    return { ok: false, error: "Incorrect math answer. Please solve the new question and try again." };
  }
  return { ok: true };
}

// ---------- IP Normalization & Blocklist Helpers ----------
export function normalizeClientIp(rawIp: string | undefined | null): string {
  return normalizeIpAddress(rawIp);
}

export function findActiveIpBlock(
  security: SecurityRoomState | undefined,
  rawIp: string
): BlockedIpRecord | null {
  if (!security || !Array.isArray(security.blockedIps)) return null;
  const ip = normalizeClientIp(rawIp);
  const now = Date.now();
  for (const record of security.blockedIps) {
    if (normalizeClientIp(record.ip) !== ip) continue;
    if (record.expiresAt) {
      const exp = Date.parse(record.expiresAt);
      if (Number.isFinite(exp) && exp <= now) continue;
    }
    return record;
  }
  return null;
}

export function pushSecurityEvent(
  db: LotteryDatabase,
  event: Omit<SecurityEventRecord, "id" | "createdAt">
): SecurityEventRecord {
  if (!db.security) {
    db.security = createDefaultSecurityRoom();
  }
  const entry: SecurityEventRecord = {
    id: `sec_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`,
    ...event,
    ip: normalizeClientIp(event.ip),
    createdAt: new Date().toISOString(),
  };
  db.security.events.unshift(entry);
  if (db.security.events.length > 400) {
    db.security.events = db.security.events.slice(0, 400);
  }
  db.security.updatedAt = entry.createdAt;
  return entry;
}

// ---------- Brute Force Login & Secret (PIN/OTP) Trackers ----------
interface LoginFailureTracker {
  count: number;
  windowStart: number;
  lockedUntil: number;
  lockoutStreak: number;
}

const failedLoginMap = new Map<string, LoginFailureTracker>();
const MAX_FAILURE_MAP_KEYS = 10_000;

function pruneFailureMap(map: Map<string, LoginFailureTracker>, maxWindowMs = 60 * 60 * 1000): void {
  const now = Date.now();
  for (const [k, v] of map.entries()) {
    if (v.lockedUntil <= now && now - v.windowStart > maxWindowMs) {
      map.delete(k);
    }
  }
  if (map.size > MAX_FAILURE_MAP_KEYS) {
    const overflow = map.size - MAX_FAILURE_MAP_KEYS;
    let removed = 0;
    for (const k of map.keys()) {
      map.delete(k);
      removed += 1;
      if (removed >= overflow) break;
    }
  }
}

function buildLoginKeys(rawIp: string, identifier?: string): { ipKey: string; acctKey: string | null } {
  const ip = normalizeClientIp(rawIp);
  const cleanId = typeof identifier === "string" ? identifier.trim().toLowerCase().slice(0, 140) : "";
  return {
    ipKey: `ip:${ip}`,
    acctKey: cleanId ? `acct:${cleanId}` : null,
  };
}

export function checkLoginLockout(
  rawIp: string,
  identifier?: string
): { locked: boolean; retryMinutes?: number; scope?: "ip" | "account" } {
  const now = Date.now();
  const { ipKey, acctKey } = buildLoginKeys(rawIp, identifier);
  const checks: Array<{ key: string; scope: "ip" | "account" }> = [{ key: ipKey, scope: "ip" }];
  if (acctKey) checks.push({ key: acctKey, scope: "account" });

  let maxLockedUntil = 0;
  let lockScope: "ip" | "account" | undefined;

  for (const item of checks) {
    const entry = failedLoginMap.get(item.key);
    if (!entry) continue;
    if (entry.lockedUntil > now) {
      if (entry.lockedUntil > maxLockedUntil) {
        maxLockedUntil = entry.lockedUntil;
        lockScope = item.scope;
      }
    } else if (now - entry.windowStart > 60 * 60 * 1000) {
      failedLoginMap.delete(item.key);
    }
  }

  if (maxLockedUntil > now) {
    const retryMinutes = Math.max(1, Math.ceil((maxLockedUntil - now) / 60_000));
    return { locked: true, retryMinutes, scope: lockScope };
  }
  return { locked: false };
}

function bumpFailureKey(
  map: Map<string, LoginFailureTracker>,
  key: string,
  maxAttempts: number,
  baseLockoutMs: number
): { triggeredLockout: boolean; attempts: number; lockoutMinutes: number } {
  const now = Date.now();
  const existing = map.get(key);
  const maxTrackMs = Math.max(baseLockoutMs, 60 * 60 * 1000);

  if (!existing || (existing.lockedUntil <= now && now - existing.windowStart > maxTrackMs)) {
    map.set(key, { count: 1, windowStart: now, lockedUntil: 0, lockoutStreak: 0 });
    return {
      triggeredLockout: false,
      attempts: 1,
      lockoutMinutes: Math.ceil(baseLockoutMs / 60_000),
    };
  }

  // If previous window expired after a prior lockout, reset count while keeping lockoutStreak for progressive backoff
  if (existing.lockedUntil <= now && existing.count >= maxAttempts) {
    existing.count = 1;
    existing.windowStart = now;
    existing.lockedUntil = 0;
    return {
      triggeredLockout: false,
      attempts: 1,
      lockoutMinutes: Math.ceil(baseLockoutMs / 60_000),
    };
  }

  existing.count += 1;
  if (existing.count >= maxAttempts) {
    existing.lockoutStreak += 1;
    const multiplier = Math.min(4, Math.pow(2, existing.lockoutStreak - 1));
    const effectiveLockoutMs = Math.min(60 * 60 * 1000, baseLockoutMs * multiplier);
    existing.lockedUntil = now + effectiveLockoutMs;
    return {
      triggeredLockout: true,
      attempts: existing.count,
      lockoutMinutes: Math.max(1, Math.ceil(effectiveLockoutMs / 60_000)),
    };
  }

  return {
    triggeredLockout: false,
    attempts: existing.count,
    lockoutMinutes: Math.ceil(baseLockoutMs / 60_000),
  };
}

export function recordFailedLogin(
  rawIp: string,
  policy: SecurityPolicyConfig,
  identifier?: string
): { triggeredLockout: boolean; attempts: number; lockoutMinutes: number; scope: "ip" | "account" } {
  if (failedLoginMap.size > MAX_FAILURE_MAP_KEYS) {
    pruneFailureMap(failedLoginMap);
  }
  const baseLockoutMs = Math.max(5, policy.lockoutMinutes || 15) * 60 * 1000;
  const maxAttempts = Math.max(3, policy.maxFailedLogins || 5);
  const { ipKey, acctKey } = buildLoginKeys(rawIp, identifier);

  const ipRes = bumpFailureKey(failedLoginMap, ipKey, maxAttempts, baseLockoutMs);
  const acctRes = acctKey
    ? bumpFailureKey(failedLoginMap, acctKey, maxAttempts, baseLockoutMs)
    : null;

  if (acctRes?.triggeredLockout && (!ipRes.triggeredLockout || acctRes.lockoutMinutes >= ipRes.lockoutMinutes)) {
    return { ...acctRes, scope: "account" };
  }
  return { ...ipRes, scope: "ip" };
}

export function clearFailedLogins(rawIp: string, identifier?: string): void {
  const { ipKey, acctKey } = buildLoginKeys(rawIp, identifier);
  failedLoginMap.delete(ipKey);
  if (acctKey) {
    failedLoginMap.delete(acctKey);
  }
}

// ---------- PIN / OTP / Password-Check Brute Force Tracker ----------
const failedSecretMap = new Map<string, LoginFailureTracker>();

export function checkSecretBruteForceLockout(
  scope: string,
  key: string
): { locked: boolean; retryMinutes?: number; retrySeconds?: number } {
  const composite = `${scope}:${key}`;
  const entry = failedSecretMap.get(composite);
  if (!entry) return { locked: false };
  const now = Date.now();
  if (entry.lockedUntil > now) {
    const retrySeconds = Math.max(1, Math.ceil((entry.lockedUntil - now) / 1000));
    const retryMinutes = Math.max(1, Math.ceil((entry.lockedUntil - now) / 60_000));
    return { locked: true, retryMinutes, retrySeconds };
  }
  if (now - entry.windowStart > 60 * 60 * 1000) {
    failedSecretMap.delete(composite);
  }
  return { locked: false };
}

export function recordFailedSecretAttempt(
  scope: string,
  key: string,
  maxAttempts = 5,
  lockoutMs = 15 * 60 * 1000
): { triggeredLockout: boolean; attempts: number; remainingAttempts: number; lockoutMinutes: number } {
  if (failedSecretMap.size > MAX_FAILURE_MAP_KEYS) {
    pruneFailureMap(failedSecretMap);
  }
  const composite = `${scope}:${key}`;
  const res = bumpFailureKey(failedSecretMap, composite, Math.max(3, maxAttempts), lockoutMs);
  const remainingAttempts = res.triggeredLockout ? 0 : Math.max(0, maxAttempts - res.attempts);
  return {
    ...res,
    remainingAttempts,
  };
}

export function clearSecretAttempts(scope: string, key: string): void {
  failedSecretMap.delete(`${scope}:${key}`);
}

export function getActiveBruteForceLockoutCount(): { loginLocks: number; secretLocks: number } {
  const now = Date.now();
  let loginLocks = 0;
  for (const v of failedLoginMap.values()) {
    if (v.lockedUntil > now) loginLocks += 1;
  }
  let secretLocks = 0;
  for (const v of failedSecretMap.values()) {
    if (v.lockedUntil > now) secretLocks += 1;
  }
  return { loginLocks, secretLocks };
}

// ---------- Disposable Email Blocker ----------
const DISPOSABLE_EMAIL_DOMAINS = new Set([
  "mailinator.com",
  "tempmail.com",
  "temp-mail.org",
  "guerrillamail.com",
  "10minutemail.com",
  "yopmail.com",
  "trashmail.com",
  "sharklasers.com",
  "getnada.com",
  "dispostable.com",
  "maildrop.cc",
  "mohmal.com",
  "fakeinbox.com",
  "throwawaymail.com",
  "emailondeck.com",
  "mintemail.com",
  "mytemp.email",
  "burnermail.io",
]);

export function isDisposableEmail(email: string): boolean {
  const domain = email.split("@")[1]?.trim().toLowerCase() || "";
  return Boolean(domain && DISPOSABLE_EMAIL_DOMAINS.has(domain));
}

// ---------- 1-Click Credential Generator ----------
export function generateOneClickCredentials(existingUsers: User[]): {
  username: string;
  password: string;
  email: string;
} {
  const taken = new Set(existingUsers.map((u) => u.username.toLowerCase()));
  let username = "";
  for (let i = 0; i < 40; i++) {
    const digits = crypto.randomInt(100000, 999999);
    const candidate = `lw_${digits}`;
    if (!taken.has(candidate)) {
      username = candidate;
      break;
    }
  }
  if (!username) {
    username = `lw_${Date.now().toString().slice(-7)}`;
  }

  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnpqrstuvwxyz";
  const nums = "23456789";
  const syms = "@#$%&*!";
  const pick = (pool: string) => pool[crypto.randomInt(0, pool.length)];

  const rawChars = [
    pick(upper),
    pick(upper),
    pick(lower),
    pick(lower),
    pick(lower),
    pick(nums),
    pick(nums),
    pick(nums),
    pick(syms),
    pick(upper),
  ];
  // Fisher-Yates shuffle with crypto.randomInt
  for (let i = rawChars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = rawChars[i];
    rawChars[i] = rawChars[j];
    rawChars[j] = tmp;
  }
  const password = `Lw${rawChars.join("")}`;
  const email = `${username}@oneclick.lotterywinner.app`;
  return { username, password, email };
}

// ---------- Anti-Multi-Account Guard ----------
export interface MultiAccountCheckOutcome {
  allowed: boolean;
  httpStatus?: number;
  message?: string;
  suspendedUsers?: string[];
  autoBlockedIp?: boolean;
}

function userHasIp(user: User, normalizedIp: string): boolean {
  if (!normalizedIp || normalizedIp === "unknown") return false;
  if (user.registeredIp && normalizeClientIp(user.registeredIp) === normalizedIp) return true;
  if (user.lastLoginIp && normalizeClientIp(user.lastLoginIp) === normalizedIp) return true;
  if (
    Array.isArray(user.loginHistory) &&
    user.loginHistory.some((h) => h.ip && normalizeClientIp(h.ip) === normalizedIp)
  ) {
    return true;
  }
  return false;
}

function userMatchesDevice(user: User, deviceFp: string, deviceToken: string): boolean {
  if (deviceFp && user.deviceFingerprint && user.deviceFingerprint === deviceFp) return true;
  if (deviceToken && user.deviceToken && user.deviceToken === deviceToken) return true;
  return false;
}

export function enforceRegistrationSecurity(
  db: LotteryDatabase,
  rawIp: string,
  rawDeviceFingerprint: string,
  rawDeviceToken = ""
): MultiAccountCheckOutcome {
  if (!db.security) {
    db.security = createDefaultSecurityRoom();
  }
  const policy = db.security.policy;
  const ip = normalizeClientIp(rawIp);
  const deviceFp = rawDeviceFingerprint.trim().slice(0, 128);
  const deviceToken = rawDeviceToken.trim().slice(0, 128);
  const now = new Date().toISOString();

  // 1. Check IP Blocklist
  const blocked = findActiveIpBlock(db.security, ip);
  if (blocked) {
    blocked.hitCount = (blocked.hitCount || 0) + 1;
    blocked.lastHitAt = now;
    pushSecurityEvent(db, {
      type: "BLOCKED_IP_ATTEMPT",
      severity: "warning",
      ip,
      deviceFingerprint: deviceFp || null,
      message: `Blocked IP (${ip}) attempted account registration. Block reason: ${blocked.reason}`,
    });
    return {
      allowed: false,
      httpStatus: 403,
      message: `Access denied. Your IP address (${ip}) is blocked by Security Room (${blocked.reason}).`,
    };
  }

  // 2. Check existing regular player accounts on this IP or Device
  const regularUsers = db.users.filter((u) => u.role === "user");
  const ipMatches = regularUsers.filter((u) => userHasIp(u, ip));
  const deviceMatches =
    policy.enforceDeviceFingerprint && (deviceFp || deviceToken)
      ? regularUsers.filter((u) => userMatchesDevice(u, deviceFp, deviceToken))
      : [];

  const maxPerIp = Math.max(1, Number(policy.maxAccountsPerIp) || 1);
  const ipViolation = ipMatches.length >= maxPerIp;
  const deviceViolation = policy.enforceDeviceFingerprint && deviceMatches.length >= maxPerIp;

  if (ipViolation || deviceViolation) {
    const matchedMap = new Map<string, User>();
    for (const u of ipMatches) matchedMap.set(u.id, u);
    for (const u of deviceMatches) matchedMap.set(u.id, u);
    const linkedUsers = Array.from(matchedMap.values());
    const affectedUsernames = linkedUsers.map((u) => u.username);

    if (policy.autoSuspendMultiAccount) {
      const reason = ipViolation
        ? `Auto-suspended: 2nd account registration attempt from IP ${ip}`
        : `Auto-suspended: Multi-account attempt from same device fingerprint`;

      for (const u of linkedUsers) {
        u.status = "blocked";
        u.suspendedReason = reason;
        u.suspendedAt = now;
        u.updatedAt = now;
        db.notifications.unshift({
          id: `notif_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
          userId: u.id,
          title: "Account Suspended — Security Violation",
          message:
            "Multiple account creation from the same IP or device is strictly prohibited. Your account has been automatically suspended.",
          type: "warning",
          isRead: false,
          createdAt: now,
        });
      }

      let autoBlockedIp = false;
      if (policy.autoBlockIpOnMultiAccount && !findActiveIpBlock(db.security, ip)) {
        db.security.blockedIps.unshift({
          id: `ipblk_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
          ip,
          reason: `Auto-blocked: Multi-account violation (${affectedUsernames.join(", ")})`,
          blockedBy: "Security Room Auto-Shield",
          blockedAt: now,
          expiresAt: null,
          hitCount: 1,
          lastHitAt: now,
        });
        autoBlockedIp = true;
      }

      pushSecurityEvent(db, {
        type: "MULTI_ACCOUNT_AUTO_SUSPEND",
        severity: "critical",
        ip,
        deviceFingerprint: deviceFp || null,
        affectedUsernames,
        message: `2nd account attempt blocked from IP ${ip}. Auto-suspended linked account(s): ${affectedUsernames.join(", ")}${autoBlockedIp ? " + IP auto-blocked" : ""}.`,
      });

      return {
        allowed: false,
        httpStatus: 403,
        message:
          "Security Alert: Only 1 account is allowed per IP/device. Attempting to create a 2nd account has automatically suspended your linked account(s).",
        suspendedUsers: affectedUsernames,
        autoBlockedIp,
      };
    }

    pushSecurityEvent(db, {
      type: deviceViolation && !ipViolation ? "DEVICE_CLONE_DETECTED" : "MULTI_ACCOUNT_BLOCKED",
      severity: "warning",
      ip,
      deviceFingerprint: deviceFp || null,
      affectedUsernames,
      message: `Blocked duplicate registration attempt from IP ${ip} (linked to: ${affectedUsernames.join(", ")}).`,
    });

    return {
      allowed: false,
      httpStatus: 403,
      message: `Registration blocked: Only ${maxPerIp} account${maxPerIp === 1 ? "" : "s"} allowed per IP address / device.`,
    };
  }

  // 3. Registration cooldown guard (when maxAccountsPerIp > 1)
  const cooldownSec = Math.max(0, Number(policy.registrationCooldownSeconds) || 0);
  if (cooldownSec > 0 && ipMatches.length > 0) {
    const latestMs = Math.max(...ipMatches.map((u) => Date.parse(u.createdAt) || 0));
    const elapsedSec = (Date.now() - latestMs) / 1000;
    if (elapsedSec < cooldownSec) {
      const waitSec = Math.ceil(cooldownSec - elapsedSec);
      return {
        allowed: false,
        httpStatus: 429,
        message: `Please wait ${waitSec} seconds before registering another account from this network.`,
      };
    }
  }

  return { allowed: true };
}

export function enforceLoginMultiAccountSecurity(
  db: LotteryDatabase,
  targetUser: User,
  rawIp: string,
  rawDeviceFingerprint: string,
  rawDeviceToken = ""
): MultiAccountCheckOutcome {
  if (targetUser.role !== "user") {
    return { allowed: true };
  }
  if (!db.security) {
    db.security = createDefaultSecurityRoom();
  }
  const policy = db.security.policy;
  if (!policy.autoSuspendMultiAccount) {
    return { allowed: true };
  }

  const ip = normalizeClientIp(rawIp);
  const deviceFp = rawDeviceFingerprint.trim().slice(0, 128);
  const deviceToken = rawDeviceToken.trim().slice(0, 128);
  const maxPerIp = Math.max(1, Number(policy.maxAccountsPerIp) || 1);

  const restoredAtMs = targetUser.restoredAt ? Date.parse(targetUser.restoredAt) || 0 : 0;
  const otherRegularUsers = db.users.filter((u) => {
    if (u.role !== "user" || u.id === targetUser.id) return false;
    if (restoredAtMs > 0 && u.status === "blocked") {
      const otherUpdatedMs = Date.parse(u.suspendedAt || u.updatedAt || u.createdAt) || 0;
      if (otherUpdatedMs <= restoredAtMs) return false;
    }
    return true;
  });
  const deviceMatches =
    policy.enforceDeviceFingerprint && (deviceFp || deviceToken)
      ? otherRegularUsers.filter((u) => userMatchesDevice(u, deviceFp, deviceToken))
      : [];
  const ipMatches = otherRegularUsers.filter(
    (u) =>
      (u.registeredIp && normalizeClientIp(u.registeredIp) === ip) ||
      (u.lastLoginIp && normalizeClientIp(u.lastLoginIp) === ip)
  );

  const deviceViolation = policy.enforceDeviceFingerprint && deviceMatches.length >= 1;
  const ipViolation = ipMatches.length >= maxPerIp;

  if (!deviceViolation && !ipViolation) {
    return { allowed: true };
  }

  const matchedMap = new Map<string, User>();
  matchedMap.set(targetUser.id, targetUser);
  for (const u of ipMatches) matchedMap.set(u.id, u);
  for (const u of deviceMatches) matchedMap.set(u.id, u);
  const linkedUsers = Array.from(matchedMap.values());
  const affectedUsernames = linkedUsers.map((u) => u.username);
  const now = new Date().toISOString();
  const reason = deviceViolation
    ? `Auto-suspended: Multiple player accounts accessed from the same device (${affectedUsernames.join(", ")})`
    : `Auto-suspended: Multiple player accounts accessed from IP ${ip} (${affectedUsernames.join(", ")})`;

  for (const u of linkedUsers) {
    u.status = "blocked";
    u.suspendedReason = reason;
    u.suspendedAt = now;
    u.updatedAt = now;
    db.notifications.unshift({
      id: `notif_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
      userId: u.id,
      title: "Account Suspended — Multi-Account Policy",
      message:
        "Using multiple player accounts on the same device or IP is strictly prohibited. Your account has been automatically suspended.",
      type: "warning",
      isRead: false,
      createdAt: now,
    });
  }

  let autoBlockedIp = false;
  if (policy.autoBlockIpOnMultiAccount && !findActiveIpBlock(db.security, ip)) {
    db.security.blockedIps.unshift({
      id: `ipblk_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
      ip,
      reason: `Auto-blocked: Multi-account login (${affectedUsernames.join(", ")})`,
      blockedBy: "Security Room Auto-Shield",
      blockedAt: now,
      expiresAt: null,
      hitCount: 1,
      lastHitAt: now,
    });
    autoBlockedIp = true;
  }

  pushSecurityEvent(db, {
    type: "MULTI_ACCOUNT_AUTO_SUSPEND",
    severity: "critical",
    ip,
    deviceFingerprint: deviceFp || null,
    username: targetUser.username,
    affectedUsernames,
    message: `Multi-account sign-in detected from IP ${ip} for @${targetUser.username}. Auto-suspended linked account(s): ${affectedUsernames.join(", ")}${autoBlockedIp ? " + IP auto-blocked" : ""}.`,
  });

  return {
    allowed: false,
    httpStatus: 403,
    message:
      "Security Alert: Multiple accounts detected on the same IP/device. Your linked account(s) have been automatically suspended.",
    suspendedUsers: affectedUsernames,
    autoBlockedIp,
  };
}
