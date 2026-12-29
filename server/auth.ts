import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import type { PublicUser, UserRole } from '../shared/types.ts';
import { readDb, withTransaction, newId, type UserRecord } from './db.ts';

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export interface AuthenticatedRequest extends Request {
  authUser?: UserRecord;
  authTokenHash?: string;
}

export async function hashPassword(password: string): Promise<{ hash: string; salt: string }> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return { hash: derived.toString('hex'), salt };
}

export async function verifyPassword(password: string, storedHash: string, storedSalt: string): Promise<boolean> {
  if (!password || !storedHash || !storedSalt) return false;
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, storedSalt, 64, { N: 16384, r: 8, p: 1 }, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  const storedBuf = Buffer.from(storedHash, 'hex');
  if (storedBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(storedBuf, derived);
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    phone: user.phone,
    city: user.city,
    location: user.location,
    bio: user.bio,
    primaryRole: user.primaryRole,
    roles: [...user.roles],
    isSuspended: user.isSuspended,
    suspendedReason: user.suspendedReason || undefined,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export function hasRole(user: UserRecord, role: UserRole): boolean {
  return user.roles.includes(role) || user.primaryRole === role;
}

export function isAdminEnvConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

export async function optionalAuth(req: AuthenticatedRequest, _res: Response, next: NextFunction): Promise<void> {
  try {
    const raw = extractBearerToken(req);
    if (!raw) {
      next();
      return;
    }
    const tokenHash = hashToken(raw);
    const found = await readDb((db) => {
      const session = db.sessions.find((s) => s.tokenHash === tokenHash && Date.parse(s.expiresAt) > Date.now());
      if (!session) return null;
      const user = db.users.find((u) => u.id === session.userId && !u.archivedAt);
      if (!user || user.isSuspended) return null;
      return user;
    });
    if (found) {
      req.authUser = found;
      req.authTokenHash = tokenHash;
    }
    next();
  } catch (err) {
    console.error('Optional auth lookup failed:', err);
    next();
  }
}

export async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  const raw = extractBearerToken(req);
  if (!raw) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  try {
    const tokenHash = hashToken(raw);
    const user = await readDb((db) => {
      const session = db.sessions.find((s) => s.tokenHash === tokenHash && Date.parse(s.expiresAt) > Date.now());
      if (!session) return null;
      return db.users.find((u) => u.id === session.userId && !u.archivedAt) ?? null;
    });
    if (!user) {
      res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
      return;
    }
    if (user.isSuspended) {
      res.status(403).json({ error: 'This account has been suspended. Please contact an administrator.' });
      return;
    }
    req.authUser = user;
    req.authTokenHash = tokenHash;
    next();
  } catch (err) {
    console.error('Auth verification error:', err);
    res.status(500).json({ error: 'Unable to verify session.' });
  }
}

export function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (!hasRole(req.authUser, 'admin')) {
    res.status(403).json({ error: 'Administrator privileges are required for this action.' });
    return;
  }
  next();
}

export async function createSession(userId: string): Promise<{ token: string; expiresAt: string }> {
  const token = generateOpaqueToken(32);
  const tokenHash = hashToken(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS).toISOString();
  await withTransaction((db) => {
    db.sessions.push({
      tokenHash,
      userId,
      createdAt: now.toISOString(),
      expiresAt,
    });
  });
  return { token, expiresAt };
}

export async function syncEnvAdminIfNeeded(emailInput: string, passwordInput: string): Promise<UserRecord | null> {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (!envPass) return null;
  const envEmail = (process.env.ADMIN_EMAIL?.trim() || 'admin@reusehub.org').toLowerCase();
  if (emailInput.trim().toLowerCase() !== envEmail) return null;

  const a = Buffer.from(passwordInput);
  const b = Buffer.from(envPass);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  const { hash, salt } = await hashPassword(envPass);
  return withTransaction((db) => {
    let existing = db.users.find((u) => u.emailNormalized === envEmail);
    const now = new Date().toISOString();
    if (existing) {
      existing.passwordHash = hash;
      existing.passwordSalt = salt;
      existing.primaryRole = 'admin';
      if (!existing.roles.includes('admin')) existing.roles.push('admin');
      existing.isSuspended = false;
      existing.archivedAt = null;
      existing.updatedAt = now;
      return existing;
    }
    const adminUser: UserRecord = {
      id: newId('usr'),
      email: envEmail,
      emailNormalized: envEmail,
      passwordHash: hash,
      passwordSalt: salt,
      fullName: 'ReUseHub Administrator',
      phone: '',
      city: '',
      location: '',
      bio: 'Platform Administrator',
      primaryRole: 'admin',
      roles: ['admin'],
      isSuspended: false,
      suspendedReason: '',
      createdAt: now,
      updatedAt: now,
      archivedAt: null,
    };
    db.users.push(adminUser);
    return adminUser;
  });
}

// Strict safe URL / image data URL validator (blocks javascript:, svg+xml, text/html, oversized blobs)
export function sanitizeImageList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const valid: string[] = [];
  for (const item of raw.slice(0, 4)) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('/src/assets/')) {
      valid.push(trimmed);
    } else if (/^https?:\/\//i.test(trimmed) && trimmed.length <= 2000) {
      valid.push(trimmed);
    } else if (/^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed) && trimmed.length <= 2_400_000) {
      valid.push(trimmed);
    }
  }
  return valid;
}

export function sanitizeExternalUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed) && trimmed.length <= 2000) return trimmed;
  return trimmed.slice(0, 300).replace(/[<>"'`]/g, '');
}
