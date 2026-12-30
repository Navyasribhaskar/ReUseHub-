import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  DELIVERY_TRANSITIONS,
  FOOD_CATEGORIES,
  FOOD_TRANSITIONS,
  ITEM_CATEGORIES,
  ITEM_CONDITIONS,
  type DeliveryMode,
  type DeliveryStatus,
  type DietaryType,
  type DistributionMethod,
  type DonorType,
  type FoodDonationStatus,
  type ListingType,
  type OrgVerificationStatus,
  type ReportStatus,
  type ReportTargetType,
  type UserRole,
} from './shared/types.ts';
import {
  computeImpactMetrics,
  createNotification,
  emitPlatformEvent,
  newId,
  platformEvents,
  readDb,
  recordHistory,
  withTransaction,
  type DeliveryTaskRecord,
  type FoodDonationRecord,
  type ItemRequestRecord,
  type ListingRecord,
  type OrganizationRecord,
  type UserRecord,
} from './server/db.ts';
import {
  createSession,
  generateOpaqueToken,
  hasRole,
  hashPassword,
  hashToken,
  isAdminEnvConfigured,
  optionalAuth,
  requireAdmin,
  requireAuth,
  sanitizeExternalUrl,
  sanitizeImageList,
  syncEnvAdminIfNeeded,
  toPublicUser,
  verifyPassword,
  type AuthenticatedRequest,
} from './server/auth.ts';

const PORT = Number(process.env.PORT) || 3000;
const app = express();

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '4mb' }));

// Security headers (preserve iframe embedding in AI Studio preview)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Configurable CORS for separate static frontend deployments (e.g. Netlify)
const allowedCorsOrigins = new Set(
  [
    ...(process.env.CORS_ORIGINS || '').split(','),
    process.env.APP_URL || '',
  ]
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean),
);

app.use('/api', (req, res, next) => {
  const origin = req.headers.origin;
  if (typeof origin === 'string' && allowedCorsOrigins.has(origin.replace(/\/+$/, ''))) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Accept');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
  }
  next();
});

// Lightweight in-memory sliding-window rate limiter
const rateBuckets = new Map<string, number[]>();
function rateLimit(maxHits: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = `${req.ip}:${req.baseUrl}${req.path}`;
    const now = Date.now();
    const hits = (rateBuckets.get(key) ?? []).filter((t) => now - t < windowMs);
    if (hits.length >= maxHits) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
      return;
    }
    hits.push(now);
    rateBuckets.set(key, hits);
    next();
  };
}

const ALLOWED_SIGNUP_ROLES: UserRole[] = [
  'general',
  'donor',
  'recipient',
  'ngo',
  'food_business',
  'volunteer',
];

function cleanStr(val: unknown, max = 500): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, max);
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 200;
}

function serializeListing(l: ListingRecord, usersById: Map<string, UserRecord>, viewer?: UserRecord) {
  const owner = usersById.get(l.ownerUserId);
  const canSeeContact = Boolean(viewer && (viewer.id === l.ownerUserId || hasRole(viewer, 'admin')));
  return {
    id: l.id,
    ownerUserId: l.ownerUserId,
    ownerName: owner?.fullName ?? 'Community Member',
    ownerPhone: canSeeContact ? owner?.phone ?? '' : undefined,
    title: l.title,
    description: l.description,
    category: l.category,
    condition: l.condition,
    quantity: l.quantity,
    city: l.city,
    pickupArea: l.pickupArea,
    listingType: l.listingType,
    price: l.price,
    images: l.images,
    status: l.status,
    moderationNote: l.moderationNote || undefined,
    createdAt: l.createdAt,
    updatedAt: l.updatedAt,
  };
}

function serializeItemRequest(
  r: ItemRequestRecord,
  listingsById: Map<string, ListingRecord>,
  usersById: Map<string, UserRecord>,
  viewer: UserRecord,
) {
  const listing = listingsById.get(r.listingId);
  const requester = usersById.get(r.requesterUserId);
  const owner = usersById.get(r.ownerUserId);
  const revealContact =
    hasRole(viewer, 'admin') ||
    r.status === 'accepted' ||
    r.status === 'completed';

  return {
    id: r.id,
    listingId: r.listingId,
    listingTitle: listing?.title ?? 'Removed item',
    listingType: listing?.listingType ?? 'free',
    listingPrice: listing?.price ?? 0,
    listingCity: listing?.city ?? '',
    listingPickupArea: listing?.pickupArea ?? '',
    requesterUserId: r.requesterUserId,
    requesterName: requester?.fullName ?? 'Community Member',
    requesterContact: revealContact && (viewer.id === r.ownerUserId || hasRole(viewer, 'admin'))
      ? requester?.phone || requester?.email || ''
      : undefined,
    ownerUserId: r.ownerUserId,
    ownerName: owner?.fullName ?? 'Community Donor',
    ownerContact: revealContact && (viewer.id === r.requesterUserId || hasRole(viewer, 'admin'))
      ? owner?.phone || owner?.email || ''
      : undefined,
    message: r.message,
    quantityRequested: r.quantityRequested,
    handoverMethod: r.handoverMethod,
    status: r.status,
    collectionNotes: r.collectionNotes,
    collectedAt: r.collectedAt,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

function serializeFoodDonation(
  f: FoodDonationRecord,
  usersById: Map<string, UserRecord>,
  orgsById: Map<string, OrganizationRecord>,
  viewer?: UserRecord,
) {
  const donor = usersById.get(f.donorUserId);
  const reserver = f.reservedByUserId ? usersById.get(f.reservedByUserId) : undefined;
  const org = f.reservedByOrgId ? orgsById.get(f.reservedByOrgId) : undefined;
  const isOwner = Boolean(viewer && viewer.id === f.donorUserId);
  const isReserver = Boolean(viewer && f.reservedByUserId === viewer.id);
  const isOrgMember = Boolean(viewer && org && org.ownerUserId === viewer.id);
  const isAdmin = Boolean(viewer && hasRole(viewer, 'admin'));
  const canSeeExactLocation = isOwner || isReserver || isOrgMember || isAdmin;

  return {
    id: f.id,
    donorUserId: f.donorUserId,
    donorName: donor?.fullName ?? 'Community Donor',
    donorContact: canSeeExactLocation ? donor?.phone || donor?.email || '' : undefined,
    donorType: f.donorType,
    foodName: f.foodName,
    description: f.description,
    quantityText: f.quantityText,
    estimatedServings: f.estimatedServings,
    category: f.category,
    dietaryType: f.dietaryType,
    prepDate: f.prepDate,
    prepTime: f.prepTime,
    collectionDeadline: f.collectionDeadline,
    storageInfo: f.storageInfo,
    packagingDetails: f.packagingDetails,
    allergens: f.allergens,
    city: f.city,
    pickupLocation: canSeeExactLocation ? f.pickupLocation : `${f.city} (exact address shared after reservation)`,
    recipientPreference: f.recipientPreference,
    safetyConfirmed: f.safetyConfirmed,
    distributionMethod: f.distributionMethod,
    status: f.status,
    reservedByUserId: f.reservedByUserId,
    reservedByName: reserver?.fullName,
    reservedByOrgId: f.reservedByOrgId,
    reservedByOrgName: org?.name,
    reservedAt: f.reservedAt,
    pickedUpAt: f.pickedUpAt,
    receivedAt: f.receivedAt,
    distributedAt: f.distributedAt,
    handoverNotes: f.handoverNotes,
    images: f.images,
    moderationNote: f.moderationNote || undefined,
    createdAt: f.createdAt,
    updatedAt: f.updatedAt,
  };
}

function serializeDelivery(t: DeliveryTaskRecord, usersById: Map<string, UserRecord>) {
  return {
    ...t,
    creatorName: usersById.get(t.creatorUserId)?.fullName ?? 'Community Member',
    assignedDriverName: t.assignedDriverUserId
      ? usersById.get(t.assignedDriverUserId)?.fullName ?? 'Volunteer'
      : undefined,
  };
}

// Automatic real-time broadcast whenever any mutating API call succeeds
app.use('/api', (req, res, next) => {
  if (req.method === 'POST' || req.method === 'PATCH' || req.method === 'DELETE') {
    res.on('finish', () => {
      if (res.statusCode < 200 || res.statusCode >= 300) return;
      const p = req.path || '';
      if (p.startsWith('/listings') || p.startsWith('/item-requests')) {
        emitPlatformEvent('listings');
        emitPlatformEvent('impact');
        emitPlatformEvent('notifications');
      } else if (p.startsWith('/food-donations')) {
        emitPlatformEvent('food_donations');
        emitPlatformEvent('impact');
        emitPlatformEvent('notifications');
      } else if (p.startsWith('/delivery-tasks')) {
        emitPlatformEvent('deliveries');
        emitPlatformEvent('impact');
        emitPlatformEvent('notifications');
      } else if (p.startsWith('/organizations')) {
        emitPlatformEvent('organizations');
        emitPlatformEvent('impact');
        emitPlatformEvent('notifications');
      } else if (p.startsWith('/reports')) {
        emitPlatformEvent('reports');
        emitPlatformEvent('admin');
        emitPlatformEvent('notifications');
      } else if (p.startsWith('/admin')) {
        emitPlatformEvent('admin');
        emitPlatformEvent('organizations');
        emitPlatformEvent('listings');
        emitPlatformEvent('food_donations');
        emitPlatformEvent('deliveries');
        emitPlatformEvent('impact');
        emitPlatformEvent('notifications');
      } else if (p.startsWith('/notifications')) {
        emitPlatformEvent('notifications');
      }
    });
  }
  next();
});

// ---------- HEALTH, REAL-TIME EVENTS & IMPACT ----------

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'ReUseHub' });
});

app.get('/api/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  res.write(`data: ${JSON.stringify({ topic: 'connected', at: new Date().toISOString() })}\n\n`);

  const onUpdate = (payload: { topic: string; at: string }) => {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };
  platformEvents.on('update', onUpdate);

  const heartbeat = setInterval(() => {
    res.write(': keepalive\n\n');
  }, 25_000);

  req.on('close', () => {
    clearInterval(heartbeat);
    platformEvents.off('update', onUpdate);
  });
});

app.get('/api/impact', async (_req, res) => {
  try {
    const data = await readDb((db) => ({
      metrics: computeImpactMetrics(db),
      partners: db.organizations
        .filter((o) => !o.archivedAt && o.status === 'approved')
        .map((o) => ({
          id: o.id,
          name: o.name,
          category: o.category,
          city: o.city,
          serviceArea: o.serviceArea,
          description: o.description,
        })),
    }));
    res.json(data);
  } catch (err) {
    console.error('Impact computation failed:', err);
    res.status(500).json({ error: 'Unable to load impact data.' });
  }
});

// ---------- AUTH & SETUP ----------

app.get('/api/auth/setup-status', async (_req, res) => {
  try {
    const envConfigured = isAdminEnvConfigured();
    const hasAdminInDb = await readDb((db) =>
      db.users.some((u) => !u.archivedAt && hasRole(u, 'admin')),
    );
    res.json({
      adminClaimRequired: !envConfigured && !hasAdminInDb,
      envAdminConfigured: envConfigured,
    });
  } catch (err) {
    console.error('Setup status error:', err);
    res.status(500).json({ error: 'Unable to check setup status.' });
  }
});

app.post('/api/auth/claim-admin', rateLimit(10, 60_000), async (req, res) => {
  try {
    if (isAdminEnvConfigured()) {
      res.status(403).json({ error: 'An administrator account is already configured via environment settings.' });
      return;
    }
    const email = cleanStr(req.body?.email, 200).toLowerCase();
    const fullName = cleanStr(req.body?.fullName, 120) || 'ReUseHub Administrator';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Administrator password must be at least 8 characters.' });
      return;
    }
    const { hash, salt } = await hashPassword(password);
    const adminUser = await withTransaction((db) => {
      const existingAdmin = db.users.find((u) => !u.archivedAt && hasRole(u, 'admin'));
      if (existingAdmin) {
        throw Object.assign(new Error('An administrator account has already been claimed.'), { status: 409 });
      }
      const existingEmail = db.users.find((u) => u.emailNormalized === email);
      const now = new Date().toISOString();
      if (existingEmail) {
        existingEmail.passwordHash = hash;
        existingEmail.passwordSalt = salt;
        existingEmail.fullName = fullName;
        existingEmail.primaryRole = 'admin';
        if (!existingEmail.roles.includes('admin')) existingEmail.roles.push('admin');
        existingEmail.isSuspended = false;
        existingEmail.archivedAt = null;
        existingEmail.updatedAt = now;
        return existingEmail;
      }
      const created: UserRecord = {
        id: newId('usr'),
        email,
        emailNormalized: email,
        passwordHash: hash,
        passwordSalt: salt,
        fullName,
        phone: cleanStr(req.body?.phone, 40),
        city: cleanStr(req.body?.city, 80),
        location: cleanStr(req.body?.location, 160),
        bio: 'Platform Administrator',
        primaryRole: 'admin',
        roles: ['admin'],
        isSuspended: false,
        suspendedReason: '',
        createdAt: now,
        updatedAt: now,
        archivedAt: null,
      };
      db.users.push(created);
      recordHistory(db, {
        entityType: 'user',
        entityId: created.id,
        actorUserId: created.id,
        action: 'admin_claimed',
        details: 'Initial administrator account claimed.',
      });
      return created;
    });
    const session = await createSession(adminUser.id);
    res.status(201).json({ token: session.token, expiresAt: session.expiresAt, user: toPublicUser(adminUser) });
  } catch (err: any) {
    if (err?.status === 409) {
      res.status(409).json({ error: err.message });
      return;
    }
    console.error('Claim admin error:', err);
    res.status(500).json({ error: 'Unable to claim administrator account.' });
  }
});

app.post('/api/auth/register', rateLimit(20, 60_000), async (req, res) => {
  try {
    const fullName = cleanStr(req.body?.fullName, 120);
    const email = cleanStr(req.body?.email, 200).toLowerCase();
    const phone = cleanStr(req.body?.phone, 40);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const city = cleanStr(req.body?.city, 100);
    const location = cleanStr(req.body?.location, 180);
    const requestedPrimary = cleanStr(req.body?.primaryRole, 40) as UserRole;

    if (fullName.length < 2) {
      res.status(400).json({ error: 'Please enter your full name.' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      return;
    }
    if (!city) {
      res.status(400).json({ error: 'Please provide your city.' });
      return;
    }
    if (!ALLOWED_SIGNUP_ROLES.includes(requestedPrimary)) {
      res.status(400).json({ error: 'Please select a valid account type.' });
      return;
    }

    const extraRolesRaw = Array.isArray(req.body?.roles) ? req.body.roles : [];
    const roleSet = new Set<UserRole>([requestedPrimary]);
    for (const r of extraRolesRaw) {
      if (ALLOWED_SIGNUP_ROLES.includes(r as UserRole)) {
        roleSet.add(r as UserRole);
      }
    }

    const { hash, salt } = await hashPassword(password);
    const user = await withTransaction((db) => {
      const exists = db.users.some((u) => u.emailNormalized === email && !u.archivedAt);
      if (exists) {
        throw Object.assign(new Error('An account with this email already exists.'), { status: 409 });
      }
      const now = new Date().toISOString();
      const created: UserRecord = {
        id: newId('usr'),
        email,
        emailNormalized: email,
        passwordHash: hash,
        passwordSalt: salt,
        fullName,
        phone,
        city,
        location,
        bio: '',
        primaryRole: requestedPrimary,
        roles: Array.from(roleSet),
        isSuspended: false,
        suspendedReason: '',
        createdAt: now,
        updatedAt: now,
        archivedAt: null,
      };
      db.users.push(created);
      createNotification(db, {
        userId: created.id,
        type: 'account_welcome',
        title: 'Welcome to ReUseHub',
        message: 'Your community account is ready. Share items, rescue surplus food, or volunteer for deliveries.',
        linkView: 'profile',
      });
      return created;
    });

    const session = await createSession(user.id);
    res.status(201).json({ token: session.token, expiresAt: session.expiresAt, user: toPublicUser(user) });
  } catch (err: any) {
    if (err?.status === 409) {
      res.status(409).json({ error: err.message });
      return;
    }
    console.error('Register error:', err);
    res.status(500).json({ error: 'Unable to create account.' });
  }
});

app.post('/api/auth/login', rateLimit(25, 60_000), async (req, res) => {
  try {
    const email = cleanStr(req.body?.email, 200).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!email || !password) {
      res.status(400).json({ error: 'Please enter both email and password.' });
      return;
    }

    const envAdmin = await syncEnvAdminIfNeeded(email, password);
    if (envAdmin) {
      const session = await createSession(envAdmin.id);
      res.json({ token: session.token, expiresAt: session.expiresAt, user: toPublicUser(envAdmin) });
      return;
    }

    const user = await readDb((db) => db.users.find((u) => u.emailNormalized === email && !u.archivedAt) ?? null);
    if (!user) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const valid = await verifyPassword(password, user.passwordHash, user.passwordSalt);
    if (!valid) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    if (user.isSuspended) {
      res.status(403).json({ error: 'This account has been suspended. Please contact an administrator.' });
      return;
    }
    const session = await createSession(user.id);
    res.json({ token: session.token, expiresAt: session.expiresAt, user: toPublicUser(user) });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Unable to sign in.' });
  }
});

app.post('/api/auth/logout', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    await withTransaction((db) => {
      db.sessions = db.sessions.filter((s) => s.tokenHash !== req.authTokenHash);
    });
    res.json({ ok: true });
  } catch (err) {
    console.error('Logout error:', err);
    res.status(500).json({ error: 'Unable to sign out cleanly.' });
  }
});

app.get('/api/auth/me', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const unreadCount = await readDb((db) =>
      db.notifications.filter((n) => n.userId === req.authUser!.id && !n.readAt).length,
    );
    res.json({ user: toPublicUser(req.authUser!), unreadNotifications: unreadCount });
  } catch (err) {
    console.error('Get me error:', err);
    res.status(500).json({ error: 'Unable to load account.' });
  }
});

app.patch('/api/auth/profile', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const updated = await withTransaction((db) => {
      const user = db.users.find((u) => u.id === req.authUser!.id && !u.archivedAt);
      if (!user) throw Object.assign(new Error('Account not found.'), { status: 404 });
      if (typeof req.body?.fullName === 'string') {
        const name = cleanStr(req.body.fullName, 120);
        if (name.length < 2) throw Object.assign(new Error('Full name must be at least 2 characters.'), { status: 400 });
        user.fullName = name;
      }
      if (typeof req.body?.phone === 'string') user.phone = cleanStr(req.body.phone, 40);
      if (typeof req.body?.city === 'string') user.city = cleanStr(req.body.city, 100);
      if (typeof req.body?.location === 'string') user.location = cleanStr(req.body.location, 180);
      if (typeof req.body?.bio === 'string') user.bio = cleanStr(req.body.bio, 500);
      if (Array.isArray(req.body?.roles)) {
        const nextRoles = new Set<UserRole>();
        if (hasRole(user, 'admin')) nextRoles.add('admin');
        for (const r of req.body.roles) {
          if (ALLOWED_SIGNUP_ROLES.includes(r as UserRole)) nextRoles.add(r as UserRole);
        }
        if (nextRoles.size === 0) nextRoles.add('general');
        user.roles = Array.from(nextRoles);
        if (!user.roles.includes(user.primaryRole)) {
          user.primaryRole = user.roles[0];
        }
      }
      user.updatedAt = new Date().toISOString();
      return user;
    });
    res.json({ user: toPublicUser(updated) });
  } catch (err: any) {
    res.status(err?.status || 500).json({ error: err?.message || 'Unable to update profile.' });
  }
});

app.post('/api/auth/request-reset', rateLimit(10, 60_000), async (req, res) => {
  try {
    const email = cleanStr(req.body?.email, 200).toLowerCase();
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    const result = await withTransaction((db) => {
      const user = db.users.find((u) => u.emailNormalized === email && !u.archivedAt);
      if (!user) return null;
      const rawToken = generateOpaqueToken(18);
      const now = Date.now();
      db.passwordResets.push({
        id: newId('rst'),
        tokenHash: hashToken(rawToken),
        userId: user.id,
        expiresAt: new Date(now + 30 * 60_000).toISOString(),
        usedAt: null,
        createdAt: new Date(now).toISOString(),
      });
      return rawToken;
    });
    res.json({
      message:
        'If an account matches that email, a one-time reset token has been generated. Note: external email delivery is not configured in this environment, so copy the token below if returned.',
      previewResetToken: result ?? undefined,
    });
  } catch (err) {
    console.error('Request reset error:', err);
    res.status(500).json({ error: 'Unable to initiate password reset.' });
  }
});

app.post('/api/auth/reset-password', rateLimit(10, 60_000), async (req, res) => {
  try {
    const token = cleanStr(req.body?.token, 200);
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (!token || newPassword.length < 8) {
      res.status(400).json({ error: 'Provide a valid reset token and a password of at least 8 characters.' });
      return;
    }
    const tokenHash = hashToken(token);
    const { hash, salt } = await hashPassword(newPassword);
    await withTransaction((db) => {
      const rec = db.passwordResets.find(
        (r) => r.tokenHash === tokenHash && !r.usedAt && Date.parse(r.expiresAt) > Date.now(),
      );
      if (!rec) {
        throw Object.assign(new Error('Reset token is invalid or has expired.'), { status: 400 });
      }
      const user = db.users.find((u) => u.id === rec.userId && !u.archivedAt);
      if (!user) throw Object.assign(new Error('Account not found.'), { status: 404 });
      user.passwordHash = hash;
      user.passwordSalt = salt;
      user.updatedAt = new Date().toISOString();
      rec.usedAt = new Date().toISOString();
      // Revoke existing sessions after password reset
      db.sessions = db.sessions.filter((s) => s.userId !== user.id);
      createNotification(db, {
        userId: user.id,
        type: 'security',
        title: 'Password reset completed',
        message: 'Your account password was changed and previous sessions were signed out.',
        linkView: 'profile',
      });
    });
    res.json({ ok: true, message: 'Password updated. Please sign in with your new password.' });
  } catch (err: any) {
    res.status(err?.status || 500).json({ error: err?.message || 'Unable to reset password.' });
  }
});

app.post('/api/auth/change-password', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (newPassword.length < 8) {
      res.status(400).json({ error: 'New password must be at least 8 characters.' });
      return;
    }
    const valid = await verifyPassword(currentPassword, req.authUser!.passwordHash, req.authUser!.passwordSalt);
    if (!valid) {
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }
    const { hash, salt } = await hashPassword(newPassword);
    await withTransaction((db) => {
      const user = db.users.find((u) => u.id === req.authUser!.id);
      if (!user) return;
      user.passwordHash = hash;
      user.passwordSalt = salt;
      user.updatedAt = new Date().toISOString();
      createNotification(db, {
        userId: user.id,
        type: 'security',
        title: 'Password updated',
        message: 'Your account password was updated successfully.',
        linkView: 'profile',
      });
    });
    res.json({ ok: true });
  } catch (err) {
    console.error('Change password error:', err);
    res.status(500).json({ error: 'Unable to change password.' });
  }
});

app.delete('/api/auth/account', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    await withTransaction((db) => {
      const user = db.users.find((u) => u.id === req.authUser!.id);
      if (!user) return;
      user.archivedAt = new Date().toISOString();
      db.sessions = db.sessions.filter((s) => s.userId !== user.id);
      for (const l of db.listings) {
        if (l.ownerUserId === user.id && l.status === 'available') {
          l.status = 'unavailable';
          l.archivedAt = new Date().toISOString();
        }
      }
    });
    res.json({ ok: true });
  } catch (err) {
    console.error('Archive account error:', err);
    res.status(500).json({ error: 'Unable to close account.' });
  }
});

// ---------- UNIFIED SEARCH ----------

app.get('/api/search', optionalAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const q = cleanStr(req.query.q, 120).toLowerCase();
    const city = cleanStr(req.query.city, 100).toLowerCase();
    const results = await readDb((db) => {
      const usersById = new Map(db.users.map((u) => [u.id, u]));
      const orgsById = new Map(db.organizations.map((o) => [o.id, o]));
      const match = (fields: string[]) =>
        !q || fields.some((f) => f.toLowerCase().includes(q));
      const matchCity = (c: string) => !city || c.toLowerCase().includes(city);

      const listings = db.listings
        .filter((l) => !l.archivedAt && l.status === 'available' && matchCity(l.city) && match([l.title, l.description, l.category, l.pickupArea, l.listingType]))
        .slice(0, 12)
        .map((l) => serializeListing(l, usersById, req.authUser));

      const foodDonations = db.foodDonations
        .filter((f) => !f.archivedAt && f.status === 'available' && matchCity(f.city) && match([f.foodName, f.description, f.category, f.dietaryType, f.donorType]))
        .slice(0, 12)
        .map((f) => serializeFoodDonation(f, usersById, orgsById, req.authUser));

      const deliveries = db.deliveryTasks
        .filter((d) => d.status === 'open' && (matchCity(d.pickupCity) || matchCity(d.dropoffCity)) && match([d.title, d.pickupArea, d.dropoffArea, d.mode]))
        .slice(0, 10)
        .map((d) => serializeDelivery(d, usersById));

      const organizations = db.organizations
        .filter((o) => !o.archivedAt && o.status === 'approved' && matchCity(o.city) && match([o.name, o.category, o.description, o.serviceArea]))
        .slice(0, 10)
        .map((o) => ({
          id: o.id,
          name: o.name,
          category: o.category,
          city: o.city,
          serviceArea: o.serviceArea,
          description: o.description,
        }));

      return { listings, foodDonations, deliveries, organizations };
    });
    res.json(results);
  } catch (err) {
    console.error('Search error:', err);
    res.status(500).json({ error: 'Search failed.' });
  }
});

// ---------- REUSE MARKETPLACE ----------

app.get('/api/listings', optionalAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const q = cleanStr(req.query.q, 120).toLowerCase();
    const category = cleanStr(req.query.category, 80);
    const city = cleanStr(req.query.city, 100).toLowerCase();
    const condition = cleanStr(req.query.condition, 40);
    const listingType = cleanStr(req.query.type, 20);
    const maxPrice = req.query.maxPrice !== undefined && req.query.maxPrice !== '' ? Number(req.query.maxPrice) : null;
    const status = cleanStr(req.query.status, 30);
    const mine = req.query.mine === 'true';
    const sort = cleanStr(req.query.sort, 30) || 'newest';

    const items = await readDb((db) => {
      const usersById = new Map(db.users.map((u) => [u.id, u]));
      let filtered = db.listings.filter((l) => !l.archivedAt);
      if (mine) {
        if (!req.authUser) return [];
        filtered = filtered.filter((l) => l.ownerUserId === req.authUser!.id);
      } else if (status && status !== 'all') {
        filtered = filtered.filter((l) => l.status === status);
      } else if (!status) {
        filtered = filtered.filter((l) => l.status !== 'unavailable');
      }
      if (q) {
        filtered = filtered.filter((l) =>
          [l.title, l.description, l.category, l.pickupArea, l.city].some((f) => f.toLowerCase().includes(q)),
        );
      }
      if (category && category !== 'all') filtered = filtered.filter((l) => l.category === category);
      if (city) filtered = filtered.filter((l) => l.city.toLowerCase().includes(city) || l.pickupArea.toLowerCase().includes(city));
      if (condition && condition !== 'all') filtered = filtered.filter((l) => l.condition === condition);
      if (listingType === 'free' || listingType === 'exchange') filtered = filtered.filter((l) => l.listingType === listingType);
      if (maxPrice !== null && Number.isFinite(maxPrice) && maxPrice >= 0) {
        filtered = filtered.filter((l) => l.price <= maxPrice);
      }
      filtered.sort((a, b) => {
        if (sort === 'price_asc') return a.price - b.price;
        if (sort === 'price_desc') return b.price - a.price;
        if (sort === 'oldest') return a.createdAt.localeCompare(b.createdAt);
        return b.createdAt.localeCompare(a.createdAt);
      });
      return filtered.map((l) => serializeListing(l, usersById, req.authUser));
    });
    res.json({ listings: items });
  } catch (err) {
    console.error('List listings error:', err);
    res.status(500).json({ error: 'Unable to load marketplace listings.' });
  }
});

app.get('/api/listings/:id', optionalAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const data = await readDb((db) => {
      const usersById = new Map(db.users.map((u) => [u.id, u]));
      const listing = db.listings.find((l) => l.id === req.params.id && !l.archivedAt);
      if (!listing) return null;
      return serializeListing(listing, usersById, req.authUser);
    });
    if (!data) {
      res.status(404).json({ error: 'Listing not found.' });
      return;
    }
    res.json({ listing: data });
  } catch (err) {
    res.status(500).json({ error: 'Unable to load listing.' });
  }
});

app.post('/api/listings', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const title = cleanStr(req.body?.title, 120);
    const description = cleanStr(req.body?.description, 1500);
    const category = cleanStr(req.body?.category, 80);
    const condition = cleanStr(req.body?.condition, 40);
    const quantity = Math.max(1, Math.min(1000, Math.floor(Number(req.body?.quantity) || 1)));
    const city = cleanStr(req.body?.city, 100);
    const pickupArea = cleanStr(req.body?.pickupArea, 140);
    const listingType = req.body?.listingType === 'exchange' ? 'exchange' : 'free';
    const rawPrice = Number(req.body?.price ?? 0);
    const price = listingType === 'free' ? 0 : Math.round(Math.max(0, rawPrice) * 100) / 100;
    const images = sanitizeImageList(req.body?.images);

    if (title.length < 3) {
      res.status(400).json({ error: 'Item title must be at least 3 characters.' });
      return;
    }
    if (description.length < 10) {
      res.status(400).json({ error: 'Please provide a brief description (at least 10 characters).' });
      return;
    }
    if (!(ITEM_CATEGORIES as readonly string[]).includes(category)) {
      res.status(400).json({ error: 'Please choose a valid category.' });
      return;
    }
    if (!(ITEM_CONDITIONS as readonly string[]).includes(condition)) {
      res.status(400).json({ error: 'Please choose a valid item condition.' });
      return;
    }
    if (!city || !pickupArea) {
      res.status(400).json({ error: 'City and pickup area are required.' });
      return;
    }
    if (listingType === 'exchange' && (!Number.isFinite(rawPrice) || price <= 0)) {
      res.status(400).json({ error: 'Affordable second-hand listings must specify a positive price.' });
      return;
    }

    const listing = await withTransaction((db) => {
      const now = new Date().toISOString();
      const created: ListingRecord = {
        id: newId('lst'),
        ownerUserId: req.authUser!.id,
        title,
        description,
        category,
        condition,
        quantity,
        city,
        pickupArea,
        listingType: listingType as ListingType,
        price,
        images,
        status: 'available',
        moderationNote: '',
        createdAt: now,
        updatedAt: now,
        archivedAt: null,
      };
      db.listings.unshift(created);
      recordHistory(db, {
        entityType: 'listing',
        entityId: created.id,
        actorUserId: req.authUser!.id,
        action: 'created',
        details: `${created.listingType === 'free' ? 'Free donation' : `Exchange (₹${created.price})`}: ${created.title}`,
      });
      return created;
    });

    res.status(201).json({
      listing: serializeListing(listing, new Map([[req.authUser!.id, req.authUser!]]), req.authUser),
    });
  } catch (err) {
    console.error('Create listing error:', err);
    res.status(500).json({ error: 'Unable to create listing.' });
  }
});

app.patch('/api/listings/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const updated = await withTransaction((db) => {
      const listing = db.listings.find((l) => l.id === req.params.id && !l.archivedAt);
      if (!listing) throw Object.assign(new Error('Listing not found.'), { status: 404 });
      if (listing.ownerUserId !== req.authUser!.id && !hasRole(req.authUser!, 'admin')) {
        throw Object.assign(new Error('You can only edit your own listings.'), { status: 403 });
      }
      if (typeof req.body?.title === 'string') {
        const title = cleanStr(req.body.title, 120);
        if (title.length < 3) throw Object.assign(new Error('Title must be at least 3 characters.'), { status: 400 });
        listing.title = title;
      }
      if (typeof req.body?.description === 'string') listing.description = cleanStr(req.body.description, 1500);
      if (typeof req.body?.category === 'string' && (ITEM_CATEGORIES as readonly string[]).includes(req.body.category)) {
        listing.category = req.body.category;
      }
      if (typeof req.body?.condition === 'string' && (ITEM_CONDITIONS as readonly string[]).includes(req.body.condition)) {
        listing.condition = req.body.condition;
      }
      if (req.body?.quantity !== undefined) {
        listing.quantity = Math.max(1, Math.min(1000, Math.floor(Number(req.body.quantity) || 1)));
      }
      if (typeof req.body?.city === 'string') listing.city = cleanStr(req.body.city, 100);
      if (typeof req.body?.pickupArea === 'string') listing.pickupArea = cleanStr(req.body.pickupArea, 140);
      if (req.body?.listingType === 'free' || req.body?.listingType === 'exchange') {
        listing.listingType = req.body.listingType;
      }
      if (listing.listingType === 'free') {
        listing.price = 0;
      } else if (req.body?.price !== undefined) {
        const p = Number(req.body.price);
        if (!Number.isFinite(p) || p <= 0) {
          throw Object.assign(new Error('Exchange listings require a positive price.'), { status: 400 });
        }
        listing.price = Math.round(p * 100) / 100;
      }
      if (Array.isArray(req.body?.images)) {
        listing.images = sanitizeImageList(req.body.images);
      }
      if (
        typeof req.body?.status === 'string' &&
        ['available', 'unavailable'].includes(req.body.status) &&
        listing.status !== 'completed'
      ) {
        listing.status = req.body.status as 'available' | 'unavailable';
      }
      listing.updatedAt = new Date().toISOString();
      return listing;
    });
    res.json({ listing: serializeListing(updated, new Map([[req.authUser!.id, req.authUser!]]), req.authUser) });
  } catch (err: any) {
    res.status(err?.status || 500).json({ error: err?.message || 'Unable to update listing.' });
  }
});

app.delete('/api/listings/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    await withTransaction((db) => {
      const listing = db.listings.find((l) => l.id === req.params.id && !l.archivedAt);
      if (!listing) throw Object.assign(new Error('Listing not found.'), { status: 404 });
      if (listing.ownerUserId !== req.authUser!.id && !hasRole(req.authUser!, 'admin')) {
        throw Object.assign(new Error('You can only delete your own listings.'), { status: 403 });
      }
      listing.archivedAt = new Date().toISOString();
      listing.status = 'unavailable';
      listing.updatedAt = new Date().toISOString();
      for (const reqRec of db.itemRequests) {
        if (reqRec.listingId === listing.id && reqRec.status === 'pending') {
          reqRec.status = 'cancelled';
          reqRec.updatedAt = new Date().toISOString();
          createNotification(db, {
            userId: reqRec.requesterUserId,
            type: 'request_cancelled',
            title: 'Listing removed',
            message: `The listing "${listing.title}" is no longer available.`,
            linkView: 'marketplace',
          });
        }
      }
    });
    res.json({ ok: true });
  } catch (err: any) {
    res.status(err?.status || 500).json({ error: err?.message || 'Unable to delete listing.' });
  }
});

app.post('/api/listings/:id/request', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const message = cleanStr(req.body?.message, 600);
    const handoverMethod = req.body?.handoverMethod === 'delivery' ? 'delivery' : 'pickup';
    const quantityRequested = Math.max(1, Math.floor(Number(req.body?.quantityRequested) || 1));

    const created = await withTransaction((db) => {
      const listing = db.listings.find((l) => l.id === req.params.id && !l.archivedAt);
      if (!listing) throw Object.assign(new Error('Listing not found.'), { status: 404 });
      if (listing.ownerUserId === req.authUser!.id) {
        throw Object.assign(new Error('You cannot request your own listing.'), { status: 400 });
      }
      if (listing.status !== 'available') {
        throw Object.assign(new Error('This item is no longer available for requests.'), { status: 409 });
      }
      const duplicate = db.itemRequests.find(
        (r) =>
          r.listingId === listing.id &&
          r.requesterUserId === req.authUser!.id &&
          (r.status === 'pending' || r.status === 'accepted'),
      );
      if (duplicate) {
        throw Object.assign(new Error('You already have an active request for this item.'), { status: 409 });
      }
      const now = new Date().toISOString();
      const itemReq: ItemRequestRecord = {
        id: newId('req'),
        listingId: listing.id,
        requesterUserId: req.authUser!.id,
        ownerUserId: listing.ownerUserId,
        message,
        quantityRequested: Math.min(quantityRequested, listing.quantity),
        handoverMethod,
        status: 'pending',
        collectionNotes: '',
        collectedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      db.itemRequests.unshift(itemReq);
      createNotification(db, {
        userId: listing.ownerUserId,
        type: 'item_request_new',
        title: 'New request for your item',
        message: `${req.authUser!.fullName} requested "${listing.title}".`,
        linkView: 'marketplace',
        linkId: listing.id,
      });
      recordHistory(db, {
        entityType: 'item_request',
        entityId: itemReq.id,
        actorUserId: req.authUser!.id,
        action: 'requested',
        details: `Requested ${itemReq.quantityRequested}x "${listing.title}"`,
      });
      return itemReq;
    });
    res.status(201).json({ request: created });
  } catch (err: any) {
    res.status(err?.status || 500).json({ error: err?.message || 'Unable to submit request.' });
  }
});

app.get('/api/item-requests', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const scope = cleanStr(req.query.scope, 20) || 'all';
    const data = await readDb((db) => {
      const listingsById = new Map(db.listings.map((l) => [l.id, l]));
      const usersById = new Map(db.users.map((u) => [u.id, u]));
      let filtered = db.itemRequests.filter((r) => {
        if (hasRole(req.authUser!, 'admin') && scope === 'admin') return true;
        if (scope === 'incoming') return r.ownerUserId === req.authUser!.id;
        if (scope === 'outgoing') return r.requesterUserId === req.authUser!.id;
        return r.ownerUserId === req.authUser!.id || r.requesterUserId === req.authUser!.id;
      });
      filtered = filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return filtered.map((r) => serializeItemRequest(r, listingsById, usersById, req.authUser!));
    });
    res.json({ requests: data });
  } catch (err) {
    console.error('List item requests error:', err);
    res.status(500).json({ error: 'Unable to load requests.' });
  }
});

app.post('/api/item-requests/:id/action', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const action = cleanStr(req.body?.action, 20);
    const notes = cleanStr(req.body?.notes, 500);
    const result = await withTransaction((db) => {
      const itemReq = db.itemRequests.find((r) => r.id === req.params.id);
      if (!itemReq) throw Object.assign(new Error('Request not found.'), { status: 404 });
      const listing = db.listings.find((l) => l.id === itemReq.listingId);
      if (!listing) throw Object.assign(new Error('Associated listing not found.'), { status: 404 });

      const isOwner = itemReq.ownerUserId === req.authUser!.id;
      const isRequester = itemReq.requesterUserId === req.authUser!.id;
      const isAdmin = hasRole(req.authUser!, 'admin');
      const now = new Date().toISOString();

      if (action === 'accept') {
        if (!isOwner && !isAdmin) throw Object.assign(new Error('Only the item owner can accept requests.'), { status: 403 });
        if (itemReq.status !== 'pending') throw Object.assign(new Error('Only pending requests can be accepted.'), { status: 409 });
        if (listing.status !== 'available') throw Object.assign(new Error('This listing is already reserved or unavailable.'), { status: 409 });
        itemReq.status = 'accepted';
        itemReq.collectionNotes = notes;
        itemReq.updatedAt = now;
        listing.status = 'reserved';
        listing.updatedAt = now;

        // Auto-reject competing pending requests for the same listing
        for (const other of db.itemRequests) {
          if (other.id !== itemReq.id && other.listingId === listing.id && other.status === 'pending') {
            other.status = 'rejected';
            other.updatedAt = now;
            createNotification(db, {
              userId: other.requesterUserId,
              type: 'item_request_rejected',
              title: 'Item allocated to another request',
              message: `"${listing.title}" has been reserved by another community member.`,
              linkView: 'marketplace',
            });
          }
        }
        createNotification(db, {
          userId: itemReq.requesterUserId,
          type: 'item_request_accepted',
          title: 'Request accepted',
          message: `Your request for "${listing.title}" was accepted. Check your requests tab for handover details.`,
          linkView: 'marketplace',
          linkId: listing.id,
        });
      } else if (action === 'reject') {
        if (!isOwner && !isAdmin) throw Object.assign(new Error('Only the item owner can reject requests.'), { status: 403 });
        if (itemReq.status !== 'pending') throw Object.assign(new Error('Only pending requests can be rejected.'), { status: 409 });
        itemReq.status = 'rejected';
        itemReq.collectionNotes = notes;
        itemReq.updatedAt = now;
        createNotification(db, {
          userId: itemReq.requesterUserId,
          type: 'item_request_rejected',
          title: 'Request declined',
          message: `Your request for "${listing.title}" was declined by the owner.`,
          linkView: 'marketplace',
        });
      } else if (action === 'cancel') {
        if (!isRequester && !isOwner && !isAdmin) throw Object.assign(new Error('Not authorized to cancel this request.'), { status: 403 });
        if (!['pending', 'accepted'].includes(itemReq.status)) {
          throw Object.assign(new Error('This request cannot be cancelled anymore.'), { status: 409 });
        }
        const wasAccepted = itemReq.status === 'accepted';
        itemReq.status = 'cancelled';
        itemReq.collectionNotes = notes;
        itemReq.updatedAt = now;
        if (wasAccepted && listing.status === 'reserved') {
          listing.status = 'available';
          listing.updatedAt = now;
        }
        createNotification(db, {
          userId: isRequester ? itemReq.ownerUserId : itemReq.requesterUserId,
          type: 'item_request_cancelled',
          title: 'Item request cancelled',
          message: `The request for "${listing.title}" was cancelled.`,
          linkView: 'marketplace',
        });
      } else if (action === 'complete') {
        if (!isOwner && !isRequester && !isAdmin) throw Object.assign(new Error('Not authorized to confirm collection.'), { status: 403 });
        if (itemReq.status !== 'accepted') throw Object.assign(new Error('Only accepted requests can be marked as collected.'), { status: 409 });
        itemReq.status = 'completed';
        itemReq.collectedAt = now;
        itemReq.collectionNotes = notes || itemReq.collectionNotes;
        itemReq.updatedAt = now;
        listing.status = 'completed';
        listing.updatedAt = now;

        // Deduplicated distribution record for real impact metrics
        const existsRec = db.distributionRecords.some(
          (r) => r.sourceType === 'item_request' && r.sourceId === itemReq.id,
        );
        if (!existsRec) {
          db.distributionRecords.unshift({
            id: newId('dst'),
            sourceType: 'item_request',
            sourceId: itemReq.id,
            organizationId: null,
            distributedByUserId: req.authUser!.id,
            method: 'direct',
            mealsDistributed: 0,
            itemsTransferred: itemReq.quantityRequested,
            estimatedWasteKg: Math.round(itemReq.quantityRequested * 1.5 * 10) / 10, // conservative estimate per reusable item
            recipientGroup: 'Community Member',
            notes: `Handover confirmed for "${listing.title}"`,
            recordedAt: now,
          });
        }

        const otherUser = isOwner ? itemReq.requesterUserId : itemReq.ownerUserId;
        createNotification(db, {
          userId: otherUser,
          type: 'item_collected',
          title: 'Collection confirmed',
          message: `Handover of "${listing.title}" is complete. Thank you for keeping useful items in circulation!`,
          linkView: 'impact',
        });
      } else {
        throw Object.assign(new Error('Invalid action.'), { status: 400 });
      }

      recordHistory(db, {
        entityType: 'item_request',
        entityId: itemReq.id,
        actorUserId: req.authUser!.id,
        action,
        details: `${action} on "${listing.title}"`,
      });
      return itemReq;
    });
    res.json({ request: result });
  } catch (err: any) {
    res.status(err?.status || 500).json({ error: err?.message || 'Unable to process request action.' });
  }
});

// ---------- FOOD RESCUE ----------

app.get('/api/food-donations', optionalAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const q = cleanStr(req.query.q, 120).toLowerCase();
    const city = cleanStr(req.query.city, 100).toLowerCase();
    const dietary = cleanStr(req.query.dietary, 30);
    const category = cleanStr(req.query.category, 60);
    const method = cleanStr(req.query.method, 20);
    const status = cleanStr(req.query.status, 30);
    const mine = req.query.mine === 'true';

    const donations = await readDb((db) => {
      const usersById = new Map(db.users.map((u) => [u.id, u]));
      const orgsById = new Map(db.organizations.map((o) => [o.id, o]));
      let filtered = db.foodDonations.filter((f) => !f.archivedAt);
      if (mine) {
        if (!req.authUser) return [];
        const userOrgIds = new Set(db.organizations.filter((o) => o.ownerUserId === req.authUser!.id).map((o) => o.id));
        filtered = filtered.filter(
          (f) =>
            f.donorUserId === req.authUser!.id ||
            f.reservedByUserId === req.authUser!.id ||
            (f.reservedByOrgId ? userOrgIds.has(f.reservedByOrgId) : false),
        );
      } else if (status && status !== 'all') {
        filtered = filtered.filter((f) => f.status === status);
      }
      if (q) {
        filtered = filtered.filter((f) =>
          [f.foodName, f.description, f.category, f.pickupLocation, f.city, f.allergens].some((v) =>
            v.toLowerCase().includes(q),
          ),
        );
      }
      if (city) filtered = filtered.filter((f) => f.city.toLowerCase().includes(city) || f.pickupLocation.toLowerCase().includes(city));
      if (dietary && dietary !== 'all') filtered = filtered.filter((f) => f.dietaryType === dietary);
      if (category && category !== 'all') filtered = filtered.filter((f) => f.category === category);
      if (method === 'organization' || method === 'direct') filtered = filtered.filter((f) => f.distributionMethod === method);
      filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return filtered.map((f) => serializeFoodDonation(f, usersById, orgsById, req.authUser));
    });
    res.json({ donations });
  } catch (err) {
    console.error('List food donations error:', err);
    res.status(500).json({ error: 'Unable to load food donations.' });
  }
});

app.post('/api/food-donations', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const donorType = cleanStr(req.body?.donorType, 30) as DonorType;
    const foodName = cleanStr(req.body?.foodName, 120);
    const description = cleanStr(req.body?.description, 1500);
    const quantityText = cleanStr(req.body?.quantityText, 80);
    const estimatedServings = Math.max(1, Math.min(10000, Math.floor(Number(req.body?.estimatedServings) || 0)));
    const category = cleanStr(req.body?.category, 60);
    const dietaryType = cleanStr(req.body?.dietaryType, 30) as DietaryType;
    const prepDate = cleanStr(req.body?.prepDate, 20);
    const prepTime = cleanStr(req.body?.prepTime, 20);
    const collectionDeadline = cleanStr(req.body?.collectionDeadline, 40);
    const storageInfo = cleanStr(req.body?.storageInfo, 300);
    const packagingDetails = cleanStr(req.body?.packagingDetails, 300);
    const allergens = cleanStr(req.body?.allergens, 300) || 'None declared';
    const city = cleanStr(req.body?.city, 100);
    const pickupLocation = cleanStr(req.body?.pickupLocation, 240);
    const recipientPreference = cleanStr(req.body?.recipientPreference, 120);
    const distributionMethod: DistributionMethod =
      req.body?.distributionMethod === 'direct' ? 'direct' : 'organization';
    const safetyConfirmed = req.body?.safetyConfirmed === true;
    const images = sanitizeImageList(req.body?.images);

    if (!['household', 'restaurant', 'hotel', 'cafe', 'bakery', 'business'].includes(donorType)) {
      res.status(400).json({ error: 'Please choose a valid donor type.' });
      return;
    }
    if (foodName.length < 3) {
      res.status(400).json({ error: 'Food name must be at least 3 characters.' });
      return;
    }
    if (!quantityText || estimatedServings < 1) {
      res.status(400).json({ error: 'Please provide quantity and estimated servings (at least 1).' });
      return;
    }
    if (!(FOOD_CATEGORIES as readonly string[]).includes(category)) {
      res.status(400).json({ error: 'Please choose a valid food category.' });
      return;
    }
    if (!['vegetarian', 'non_vegetarian', 'vegan'].includes(dietaryType)) {
      res.status(400).json({ error: 'Please specify dietary type.' });
      return;
    }
    if (!prepDate || !prepTime || !collectionDeadline) {
      res.status(400).json({ error: 'Preparation date, preparation time, and collection deadline are required.' });
      return;
    }
    const deadlineMs = Date.parse(collectionDeadline);
    if (!Number.isFinite(deadlineMs) || deadlineMs <= Date.now()) {
      res.status(400).json({ error: 'Collection deadline must be a valid future date and time.' });
      return;
    }
    if (!city || !pickupLocation) {
      res.status(400).json({ error: 'City and pickup location are required.' });
      return;
    }
    if (!safetyConfirmed) {
      res.status(400).json({
        error: 'You must confirm the food safety declaration (fresh, untouched surplus; no expired, spoiled, or leftover plate food).',
      });
      return;
    }

    const created = await withTransaction((db) => {
      const now = new Date().toISOString();
      const record: FoodDonationRecord = {
        id: newId('fdn'),
        donorUserId: req.authUser!.id,
        donorType,
        foodName,
        description: description || `${quantityText} (${estimatedServings} estimated servings).`,
        quantityText,
        estimatedServings,
        category,
        dietaryType,
        prepDate,
        prepTime,
        collectionDeadline: new Date(deadlineMs).toISOString(),
        storageInfo,
        packagingDetails,
        allergens,
        city,
        pickupLocation,
        recipientPreference: recipientPreference || 'Any suitable recipient',
        safetyConfirmed: true,
        distributionMethod,
        status: 'available',
        reservedByUserId: null,
        reservedByOrgId: null,
        reservedAt: null,
        pickedUpAt: null,
        receivedAt: null,
        distributedAt: null,
        handoverNotes: '',
        images,
        moderationNote: '',
        createdAt: now,
        updatedAt: now,
        archivedAt: null,
      };
      db.foodDonations.unshift(record);
      recordHistory(db, {
        entityType: 'food_donation',
        entityId: record.id,
        actorUserId: req.authUser!.id,
        action: 'created',
        details: `Listed ${record.estimatedServings} servings of "${record.foodName}" (${record.donorType})`,
      });
      return record;
    });

    res.status(201).json({
      donation: serializeFoodDonation(created, new Map([[req.authUser!.id, req.authUser!]]), new Map(), req.authUser),
    });
  } catch (err) {
    console.error('Create food donation error:', err);
    res.status(500).json({ error: 'Unable to publish food donation.' });
  }
});

app.post('/api/food-donations/:id/reserve', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const organizationId = cleanStr(req.body?.organizationId, 80) || null;
    const notes = cleanStr(req.body?.notes, 500);

    const updated = await withTransaction((db) => {
      const donation = db.foodDonations.find((f) => f.id === req.params.id && !f.archivedAt);
      if (!donation) throw Object.assign(new Error('Food donation not found.'), { status: 404 });
      if (donation.donorUserId === req.authUser!.id) {
        throw Object.assign(new Error('You cannot reserve your own food donation.'), { status: 400 });
      }
      if (Date.parse(donation.collectionDeadline) <= Date.now()) {
        donation.status = 'expired';
        donation.updatedAt = new Date().toISOString();
        throw Object.assign(new Error('This food donation has passed its collection deadline and expired.'), { status: 409 });
      }
      if (donation.status !== 'available') {
        throw Object.assign(new Error('This food donation has already been reserved or is no longer available.'), { status: 409 });
      }

      let reservedOrg: OrganizationRecord | undefined;
      if (organizationId) {
        reservedOrg = db.organizations.find((o) => o.id === organizationId && !o.archivedAt);
        if (!reservedOrg) throw Object.assign(new Error('Organization not found.'), { status: 404 });
        if (reservedOrg.ownerUserId !== req.authUser!.id && !hasRole(req.authUser!, 'admin')) {
          throw Object.assign(new Error('You can only reserve on behalf of your own organization.'), { status: 403 });
        }
        if (reservedOrg.status !== 'approved') {
          throw Object.assign(new Error('Only administrator-approved organizations can reserve donations via the NGO portal.'), { status: 403 });
        }
      } else if (donation.distributionMethod === 'organization') {
        // Check if caller owns an approved org automatically
        const autoOrg = db.organizations.find(
          (o) => o.ownerUserId === req.authUser!.id && !o.archivedAt && o.status === 'approved',
        );
        if (!autoOrg) {
          throw Object.assign(
            new Error('This donation is earmarked for approved NGOs, shelters, or community kitchens. Register and get your organization approved first.'),
            { status: 403 },
          );
        }
        reservedOrg = autoOrg;
      }

      const now = new Date().toISOString();
      donation.status = 'reserved';
      donation.reservedByUserId = req.authUser!.id;
      donation.reservedByOrgId = reservedOrg?.id ?? null;
      donation.reservedAt = now;
      donation.handoverNotes = notes;
      donation.updatedAt = now;

      createNotification(db, {
        userId: donation.donorUserId,
        type: 'food_reserved',
        title: 'Food donation reserved',
        message: reservedOrg
          ? `${reservedOrg.name} reserved "${donation.foodName}".`
          : `${req.authUser!.fullName} reserved "${donation.foodName}" for direct community handover.`,
        linkView: 'food-rescue',
        linkId: donation.id,
      });
      recordHistory(db, {
        entityType: 'food_donation',
        entityId: donation.id,
        actorUserId: req.authUser!.id,
        action: 'reserved',
        details: reservedOrg ? `Reserved by organization ${reservedOrg.name}` : 'Reserved for direct community handover',
      });
      return donation;
    });

    const payload = await readDb((db) =>
      serializeFoodDonation(
        updated,
        new Map(db.users.map((u) => [u.id, u])),
        new Map(db.organizations.map((o) => [o.id, o])),
        req.authUser,
      ),
    );
    res.json({ donation: payload });
  } catch (err: any) {
    res.status(err?.status || 500).json({ error: err?.message || 'Unable to reserve food donation.' });
  }
});

app.post('/api/food-donations/:id/status', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const nextStatus = cleanStr(req.body?.status, 30) as FoodDonationStatus;
    const notes = cleanStr(req.body?.notes, 500);
    const recipientGroup = cleanStr(req.body?.recipientGroup, 120);

    const updated = await withTransaction((db) => {
      const donation = db.foodDonations.find((f) => f.id === req.params.id && !f.archivedAt);
      if (!donation) throw Object.assign(new Error('Food donation not found.'), { status: 404 });

      const org = donation.reservedByOrgId
        ? db.organizations.find((o) => o.id === donation.reservedByOrgId)
        : undefined;
      const isDonor = donation.donorUserId === req.authUser!.id;
      const isReserver = donation.reservedByUserId === req.authUser!.id || org?.ownerUserId === req.authUser!.id;
      const isAdmin = hasRole(req.authUser!, 'admin');

      if (!isDonor && !isReserver && !isAdmin) {
        throw Object.assign(new Error('You are not authorized to update this food donation.'), { status: 403 });
      }
      if (!FOOD_TRANSITIONS[donation.status]?.includes(nextStatus)) {
        throw Object.assign(
          new Error(`Invalid status transition from "${donation.status}" to "${nextStatus}".`),
          { status: 409 },
        );
      }

      const now = new Date().toISOString();
      donation.status = nextStatus;
      if (notes) donation.handoverNotes = notes;
      donation.updatedAt = now;

      if (nextStatus === 'picked_up') {
        donation.pickedUpAt = now;
        donation.receivedAt = now;
        createNotification(db, {
          userId: donation.donorUserId,
          type: 'food_picked_up',
          title: 'Surplus food picked up',
          message: `"${donation.foodName}" has been confirmed as picked up.`,
          linkView: 'food-rescue',
          linkId: donation.id,
        });
      } else if (nextStatus === 'distributed') {
        donation.distributedAt = now;
        if (!donation.pickedUpAt) donation.pickedUpAt = now;
        if (!donation.receivedAt) donation.receivedAt = now;

        const alreadyRecorded = db.distributionRecords.some(
          (r) => r.sourceType === 'food_donation' && r.sourceId === donation.id,
        );
        if (!alreadyRecorded) {
          db.distributionRecords.unshift({
            id: newId('dst'),
            sourceType: 'food_donation',
            sourceId: donation.id,
            organizationId: donation.reservedByOrgId,
            distributedByUserId: req.authUser!.id,
            method: donation.reservedByOrgId ? 'organization' : 'direct',
            mealsDistributed: donation.estimatedServings,
            itemsTransferred: 0,
            estimatedWasteKg: Math.round(donation.estimatedServings * 0.45 * 10) / 10, // conservative ~0.45kg/meal estimate
            recipientGroup: recipientGroup || (org ? org.name : 'Direct Community Handover'),
            notes: notes || `Distribution completed for "${donation.foodName}"`,
            recordedAt: now,
          });
        }
        createNotification(db, {
          userId: donation.donorUserId,
          type: 'food_distributed',
          title: 'Food distribution recorded',
          message: `An estimated ${donation.estimatedServings} meals from "${donation.foodName}" were distributed.`,
          linkView: 'impact',
          linkId: donation.id,
        });
      } else if (nextStatus === 'cancelled') {
        if (donation.reservedByUserId && !isReserver) {
          createNotification(db, {
            userId: donation.reservedByUserId,
            type: 'food_cancelled',
            title: 'Food donation cancelled',
            message: `The donor cancelled "${donation.foodName}".`,
            linkView: 'food-rescue',
          });
        }
        if (isReserver && !isDonor) {
          createNotification(db, {
            userId: donation.donorUserId,
            type: 'food_cancelled',
            title: 'Reservation cancelled',
            message: `The reservation for "${donation.foodName}" was cancelled.`,
            linkView: 'food-rescue',
          });
        }
      } else if (nextStatus === 'available') {
        donation.reservedByUserId = null;
        donation.reservedByOrgId = null;
        donation.reservedAt = null;
      }

      recordHistory(db, {
        entityType: 'food_donation',
        entityId: donation.id,
        actorUserId: req.authUser!.id,
        action: nextStatus,
        details: notes || `Status updated to ${nextStatus}`,
      });
      return donation;
    });

    const payload = await readDb((db) =>
      serializeFoodDonation(
        updated,
        new Map(db.users.map((u) => [u.id, u])),
        new Map(db.organizations.map((o) => [o.id, o])),
        req.authUser,
      ),
    );
    res.json({ donation: payload });
  } catch (err: any) {
    res.status(err?.status || 500).json({ error: err?.message || 'Unable to update food donation status.' });
  }
});

app.delete('/api/food-donations/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    await withTransaction((db) => {
      const donation = db.foodDonations.find((f) => f.id === req.params.id && !f.archivedAt);
      if (!donation) throw Object.assign(new Error('Food donation not found.'), { status: 404 });
      if (donation.donorUserId !== req.authUser!.id && !hasRole(req.authUser!, 'admin')) {
        throw Object.assign(new Error('You can only remove your own food donations.'), { status: 403 });
      }
      donation.archivedAt = new Date().toISOString();
      donation.status = 'cancelled';
      donation.updatedAt = new Date().toISOString();
    });
    res.json({ ok: true });
  } catch (err: any) {
    res.status(err?.status || 500).json({ error: err?.message || 'Unable to delete food donation.' });
  }
});

// ---------- ORGANIZATIONS / NGO PORTAL ----------

app.get('/api/organizations', optionalAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const city = cleanStr(req.query.city, 100).toLowerCase();
    const orgs = await readDb((db) =>
      db.organizations
        .filter((o) => !o.archivedAt && o.status === 'approved' && (!city || o.city.toLowerCase().includes(city)))
        .map((o) => ({
          id: o.id,
          name: o.name,
          category: o.category,
          city: o.city,
          serviceArea: o.serviceArea,
          description: o.description,
          status: o.status,
          createdAt: o.createdAt,
        })),
    );
    res.json({ organizations: orgs });
  } catch (err) {
    res.status(500).json({ error: 'Unable to load organizations.' });
  }
});

app.get('/api/organizations/mine', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const data = await readDb((db) => {
      const mine = db.organizations.filter((o) => !o.archivedAt && o.ownerUserId === req.authUser!.id);
      const mineIds = new Set(mine.map((o) => o.id));
      const distributionRecords = db.distributionRecords
        .filter((r) => r.organizationId && mineIds.has(r.organizationId))
        .map((r) => ({
          ...r,
          organizationName: mine.find((m) => m.id === r.organizationId)?.name,
        }));
      return { organizations: mine, distributionRecords };
    });
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: 'Unable to load your organization details.' });
  }
});

app.post('/api/organizations', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const name = cleanStr(req.body?.name, 140);
    const category = cleanStr(req.body?.category, 60);
    const registrationInfo = cleanStr(req.body?.registrationInfo, 160);
    const contactPerson = cleanStr(req.body?.contactPerson, 120);
    const phone = cleanStr(req.body?.phone, 40);
    const email = cleanStr(req.body?.email, 200).toLowerCase();
    const address = cleanStr(req.body?.address, 240);
    const city = cleanStr(req.body?.city, 100);
    const serviceArea = cleanStr(req.body?.serviceArea, 180);
    const description = cleanStr(req.body?.description, 1000);
    const verificationDocs = Array.isArray(req.body?.verificationDocs)
      ? req.body.verificationDocs.slice(0, 5).map((d: unknown) => sanitizeExternalUrl(d)).filter(Boolean)
      : [];

    if (name.length < 2 || !category || !contactPerson || !phone || !isValidEmail(email) || !address || !city) {
      res.status(400).json({ error: 'Please fill out all required organization registration fields.' });
      return;
    }

    const created = await withTransaction((db) => {
      const now = new Date().toISOString();
      const org: OrganizationRecord = {
        id: newId('org'),
        ownerUserId: req.authUser!.id,
        name,
        category,
        registrationInfo,
        contactPerson,
        phone,
        email,
        address,
        city,
        serviceArea: serviceArea || city,
        description,
        verificationDocs,
        status: 'pending',
        verificationNotes: '',
        reviewedByUserId: null,
        reviewedAt: null,
        createdAt: now,
        updatedAt: now,
        archivedAt: null,
      };
      db.organizations.unshift(org);
      const user = db.users.find((u) => u.id === req.authUser!.id);
      if (user && !user.roles.includes('ngo')) {
        user.roles.push('ngo');
      }
      // Notify admins of new verification request
      for (const admin of db.users.filter((u) => !u.archivedAt && hasRole(u, 'admin'))) {
        createNotification(db, {
          userId: admin.id,
          type: 'org_verification_pending',
          title: 'New organization pending review',
          message: `"${org.name}" (${org.city}) applied for verification.`,
          linkView: 'admin',
          linkId: org.id,
        });
      }
      createNotification(db, {
        userId: req.authUser!.id,
        type: 'org_registered',
        title: 'Organization registration submitted',
        message: `"${org.name}" is now pending administrator verification.`,
        linkView: 'organizations',
        linkId: org.id,
      });
      recordHistory(db, {
        entityType: 'organization',
        entityId: org.id,
        actorUserId: req.authUser!.id,
        action: 'registered',
        details: `Registered "${org.name}" (${org.category}) — status pending`,
      });
      return org;
    });
    res.status(201).json({ organization: created });
  } catch (err) {
    console.error('Register organization error:', err);
    res.status(500).json({ error: 'Unable to register organization.' });
  }
});

app.patch('/api/organizations/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const updated = await withTransaction((db) => {
      const org = db.organizations.find((o) => o.id === req.params.id && !o.archivedAt);
      if (!org) throw Object.assign(new Error('Organization not found.'), { status: 404 });
      if (org.ownerUserId !== req.authUser!.id && !hasRole(req.authUser!, 'admin')) {
        throw Object.assign(new Error('Not authorized to edit this organization.'), { status: 403 });
      }
      if (typeof req.body?.contactPerson === 'string') org.contactPerson = cleanStr(req.body.contactPerson, 120);
      if (typeof req.body?.phone === 'string') org.phone = cleanStr(req.body.phone, 40);
      if (typeof req.body?.address === 'string') org.address = cleanStr(req.body.address, 240);
      if (typeof req.body?.city === 'string') org.city = cleanStr(req.body.city, 100);
      if (typeof req.body?.serviceArea === 'string') org.serviceArea = cleanStr(req.body.serviceArea, 180);
      if (typeof req.body?.description === 'string') org.description = cleanStr(req.body.description, 1000);
      if (typeof req.body?.registrationInfo === 'string') org.registrationInfo = cleanStr(req.body.registrationInfo, 160);
      org.updatedAt = new Date().toISOString();
      return org;
    });
    res.json({ organization: updated });
  } catch (err: any) {
    res.status(err?.status || 500).json({ error: err?.message || 'Unable to update organization.' });
  }
});

// ---------- DELIVERY & VOLUNTEERING ----------

app.get('/api/delivery-tasks', optionalAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const mode = cleanStr(req.query.mode, 20);
    const status = cleanStr(req.query.status, 20);
    const city = cleanStr(req.query.city, 100).toLowerCase();
    const mine = req.query.mine === 'true';

    const tasks = await readDb((db) => {
      const usersById = new Map(db.users.map((u) => [u.id, u]));
      let filtered = db.deliveryTasks.slice();
      if (mine) {
        if (!req.authUser) return [];
        filtered = filtered.filter(
          (t) => t.creatorUserId === req.authUser!.id || t.assignedDriverUserId === req.authUser!.id,
        );
      } else if (status && status !== 'all') {
        filtered = filtered.filter((t) => t.status === status);
      }
      if (mode === 'volunteer' || mode === 'paid') filtered = filtered.filter((t) => t.mode === mode);
      if (city) {
        filtered = filtered.filter(
          (t) => t.pickupCity.toLowerCase().includes(city) || t.dropoffCity.toLowerCase().includes(city),
        );
      }
      filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return filtered.map((t) => serializeDelivery(t, usersById));
    });
    res.json({ tasks });
  } catch (err) {
    res.status(500).json({ error: 'Unable to load delivery tasks.' });
  }
});

app.post('/api/delivery-tasks', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const linkedType = req.body?.linkedType === 'item_request' ? 'item_request' : 'food_donation';
    const linkedId = cleanStr(req.body?.linkedId, 80);
    const title = cleanStr(req.body?.title, 140);
    const notes = cleanStr(req.body?.notes, 600);
    const mode: DeliveryMode = req.body?.mode === 'paid' ? 'paid' : 'volunteer';
    const rawFee = Number(req.body?.fee ?? 0);
    const fee = mode === 'volunteer' ? 0 : Math.round(rawFee * 100) / 100;
    const pickupArea = cleanStr(req.body?.pickupArea, 160);
    const pickupCity = cleanStr(req.body?.pickupCity, 100);
    const dropoffArea = cleanStr(req.body?.dropoffArea, 160);
    const dropoffCity = cleanStr(req.body?.dropoffCity, 100);

    if (mode === 'paid' && (!Number.isFinite(rawFee) || fee <= 0)) {
      res.status(400).json({ error: 'Paid delivery tasks must have a positive delivery fee.' });
      return;
    }
    if (mode === 'volunteer' && rawFee !== 0) {
      res.status(400).json({ error: 'Volunteer delivery tasks must have zero delivery charges.' });
      return;
    }
    if (!title || !pickupArea || !pickupCity || !dropoffArea || !dropoffCity) {
      res.status(400).json({ error: 'Title, pickup location, and drop-off location are required.' });
      return;
    }
    if (!linkedId) {
      res.status(400).json({ error: 'Delivery task must be linked to a food donation or item request.' });
      return;
    }

    const created = await withTransaction((db) => {
      if (linkedType === 'food_donation') {
        const exists = db.foodDonations.some((f) => f.id === linkedId && !f.archivedAt);
        if (!exists) throw Object.assign(new Error('Linked food donation not found.'), { status: 404 });
      } else {
        const exists = db.itemRequests.some((r) => r.id === linkedId);
        if (!exists) throw Object.assign(new Error('Linked item request not found.'), { status: 404 });
      }
      const now = new Date().toISOString();
      const task: DeliveryTaskRecord = {
        id: newId('dlv'),
        creatorUserId: req.authUser!.id,
        linkedType,
        linkedId,
        title,
        notes,
        mode,
        fee,
        currency: 'INR',
        pickupArea,
        pickupCity,
        dropoffArea,
        dropoffCity,
        status: 'open',
        assignedDriverUserId: null,
        assignedAt: null,
        pickedUpAt: null,
        deliveredAt: null,
        cancelledAt: null,
        failureReason: '',
        createdAt: now,
        updatedAt: now,
      };
      db.deliveryTasks.unshift(task);
      recordHistory(db, {
        entityType: 'delivery_task',
        entityId: task.id,
        actorUserId: req.authUser!.id,
        action: 'created',
        details: `${mode === 'volunteer' ? 'Volunteer' : `Paid (₹${fee})`} delivery task created`,
      });
      return task;
    });

    res.status(201).json({ task: serializeDelivery(created, new Map([[req.authUser!.id, req.authUser!]])) });
  } catch (err: any) {
    res.status(err?.status || 500).json({ error: err?.message || 'Unable to create delivery task.' });
  }
});

app.post('/api/delivery-tasks/:id/claim', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const updated = await withTransaction((db) => {
      const task = db.deliveryTasks.find((t) => t.id === req.params.id);
      if (!task) throw Object.assign(new Error('Delivery task not found.'), { status: 404 });
      if (task.status !== 'open' || task.assignedDriverUserId) {
        throw Object.assign(new Error('This delivery task has already been claimed or closed.'), { status: 409 });
      }
      const activeExists = db.deliveryAssignments.some(
        (a) => a.taskId === task.id && (a.status === 'active' || a.status === 'picked_up'),
      );
      if (activeExists) {
        throw Object.assign(new Error('Only one active assignment is allowed per task.'), { status: 409 });
      }

      const now = new Date().toISOString();
      task.status = 'assigned';
      task.assignedDriverUserId = req.authUser!.id;
      task.assignedAt = now;
      task.updatedAt = now;
      db.deliveryAssignments.unshift({
        id: newId('asg'),
        taskId: task.id,
        driverUserId: req.authUser!.id,
        status: 'active',
        claimedAt: now,
        pickedUpAt: null,
        completedAt: null,
        notes: cleanStr(req.body?.notes, 300),
      });

      const user = db.users.find((u) => u.id === req.authUser!.id);
      if (user && !user.roles.includes('volunteer')) user.roles.push('volunteer');

      createNotification(db, {
        userId: task.creatorUserId,
        type: 'delivery_assigned',
        title: 'Delivery task claimed',
        message: `${req.authUser!.fullName} claimed "${task.title}".`,
        linkView: 'deliveries',
        linkId: task.id,
      });
      recordHistory(db, {
        entityType: 'delivery_task',
        entityId: task.id,
        actorUserId: req.authUser!.id,
        action: 'assigned',
        details: `Claimed by ${req.authUser!.fullName}`,
      });
      return task;
    });

    const payload = await readDb((db) =>
      serializeDelivery(updated, new Map(db.users.map((u) => [u.id, u]))),
    );
    res.json({ task: payload });
  } catch (err: any) {
    res.status(err?.status || 500).json({ error: err?.message || 'Unable to claim delivery task.' });
  }
});

app.post('/api/delivery-tasks/:id/status', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const nextStatus = cleanStr(req.body?.status, 30) as DeliveryStatus;
    const reason = cleanStr(req.body?.reason, 400);

    const updated = await withTransaction((db) => {
      const task = db.deliveryTasks.find((t) => t.id === req.params.id);
      if (!task) throw Object.assign(new Error('Delivery task not found.'), { status: 404 });

      const isCreator = task.creatorUserId === req.authUser!.id;
      const isDriver = task.assignedDriverUserId === req.authUser!.id;
      const isAdmin = hasRole(req.authUser!, 'admin');

      if (!isCreator && !isDriver && !isAdmin) {
        throw Object.assign(new Error('Not authorized to update this delivery task.'), { status: 403 });
      }
      if (!DELIVERY_TRANSITIONS[task.status]?.includes(nextStatus)) {
        throw Object.assign(
          new Error(`Cannot transition delivery from "${task.status}" to "${nextStatus}".`),
          { status: 409 },
        );
      }

      const now = new Date().toISOString();
      const activeAsg = db.deliveryAssignments.find(
        (a) => a.taskId === task.id && (a.status === 'active' || a.status === 'picked_up'),
      );

      if (nextStatus === 'picked_up') {
        if (!isDriver && !isAdmin) throw Object.assign(new Error('Only the assigned delivery partner can confirm pickup.'), { status: 403 });
        task.status = 'picked_up';
        task.pickedUpAt = now;
        if (activeAsg) {
          activeAsg.status = 'picked_up';
          activeAsg.pickedUpAt = now;
        }
        createNotification(db, {
          userId: task.creatorUserId,
          type: 'delivery_picked_up',
          title: 'Delivery picked up',
          message: `${req.authUser!.fullName} picked up "${task.title}".`,
          linkView: 'deliveries',
          linkId: task.id,
        });
      } else if (nextStatus === 'delivered') {
        if (!isDriver && !isCreator && !isAdmin) throw Object.assign(new Error('Not authorized to confirm delivery.'), { status: 403 });
        task.status = 'delivered';
        task.deliveredAt = now;
        if (activeAsg) {
          activeAsg.status = 'completed';
          activeAsg.completedAt = now;
        }
        createNotification(db, {
          userId: task.creatorUserId,
          type: 'delivery_completed',
          title: 'Delivery completed',
          message: `"${task.title}" has been marked delivered.`,
          linkView: 'impact',
          linkId: task.id,
        });
        if (task.assignedDriverUserId && task.assignedDriverUserId !== req.authUser!.id) {
          createNotification(db, {
            userId: task.assignedDriverUserId,
            type: 'delivery_completed',
            title: 'Delivery confirmed',
            message: `Completion confirmed for "${task.title}". Thank you!`,
            linkView: 'deliveries',
          });
        }
      } else if (nextStatus === 'open') {
        // Release assignment back to open pool
        task.status = 'open';
        task.assignedDriverUserId = null;
        task.assignedAt = null;
        task.failureReason = reason;
        if (activeAsg) activeAsg.status = 'cancelled';
        createNotification(db, {
          userId: task.creatorUserId,
          type: 'delivery_released',
          title: 'Delivery task reopened',
          message: `"${task.title}" was returned to open delivery tasks.${reason ? ` Reason: ${reason}` : ''}`,
          linkView: 'deliveries',
        });
      } else if (nextStatus === 'cancelled') {
        task.status = 'cancelled';
        task.cancelledAt = now;
        task.failureReason = reason;
        if (activeAsg) activeAsg.status = 'cancelled';
        const notifyTarget = isCreator ? task.assignedDriverUserId : task.creatorUserId;
        if (notifyTarget) {
          createNotification(db, {
            userId: notifyTarget,
            type: 'delivery_cancelled',
            title: 'Delivery task cancelled',
            message: `"${task.title}" was cancelled.${reason ? ` Reason: ${reason}` : ''}`,
            linkView: 'deliveries',
          });
        }
      }
      task.updatedAt = now;

      recordHistory(db, {
        entityType: 'delivery_task',
        entityId: task.id,
        actorUserId: req.authUser!.id,
        action: nextStatus,
        details: reason || `Delivery status updated to ${nextStatus}`,
      });
      return task;
    });

    const payload = await readDb((db) =>
      serializeDelivery(updated, new Map(db.users.map((u) => [u.id, u]))),
    );
    res.json({ task: payload });
  } catch (err: any) {
    res.status(err?.status || 500).json({ error: err?.message || 'Unable to update delivery status.' });
  }
});

// ---------- NOTIFICATIONS ----------

app.get('/api/notifications', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const notifications = await readDb((db) =>
      db.notifications.filter((n) => n.userId === req.authUser!.id).slice(0, 100),
    );
    res.json({
      notifications,
      unreadCount: notifications.filter((n) => !n.readAt).length,
    });
  } catch (err) {
    res.status(500).json({ error: 'Unable to load notifications.' });
  }
});

app.post('/api/notifications/:id/read', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    await withTransaction((db) => {
      const n = db.notifications.find((item) => item.id === req.params.id && item.userId === req.authUser!.id);
      if (n && !n.readAt) n.readAt = new Date().toISOString();
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Unable to update notification.' });
  }
});

app.post('/api/notifications/read-all', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    await withTransaction((db) => {
      const now = new Date().toISOString();
      for (const n of db.notifications) {
        if (n.userId === req.authUser!.id && !n.readAt) n.readAt = now;
      }
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Unable to mark notifications read.' });
  }
});

// ---------- REPORTS & USER HISTORY ----------

app.post('/api/reports', requireAuth, rateLimit(15, 60_000), async (req: AuthenticatedRequest, res) => {
  try {
    const targetType = cleanStr(req.body?.targetType, 30) as ReportTargetType;
    const targetId = cleanStr(req.body?.targetId, 80);
    const reason = cleanStr(req.body?.reason, 120);
    const details = cleanStr(req.body?.details, 800);
    if (!['listing', 'food_donation', 'user', 'organization', 'delivery_task'].includes(targetType)) {
      res.status(400).json({ error: 'Invalid report target type.' });
      return;
    }
    if (!targetId || reason.length < 3) {
      res.status(400).json({ error: 'Please specify what you are reporting and why.' });
      return;
    }
    const created = await withTransaction((db) => {
      const now = new Date().toISOString();
      const report = {
        id: newId('rpt'),
        reporterUserId: req.authUser!.id,
        targetType,
        targetId,
        reason,
        details,
        status: 'open' as ReportStatus,
        adminNotes: '',
        reviewedByUserId: null,
        createdAt: now,
        updatedAt: now,
      };
      db.reports.unshift(report);
      for (const admin of db.users.filter((u) => !u.archivedAt && hasRole(u, 'admin'))) {
        createNotification(db, {
          userId: admin.id,
          type: 'report_new',
          title: 'New community report',
          message: `Report submitted on ${targetType}: ${reason}`,
          linkView: 'admin',
          linkId: report.id,
        });
      }
      return report;
    });
    res.status(201).json({ report: created });
  } catch (err) {
    res.status(500).json({ error: 'Unable to submit report.' });
  }
});

app.get('/api/history', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const entries = await readDb((db) =>
      db.donationHistory
        .filter((h) => h.actorUserId === req.authUser!.id)
        .slice(0, 60)
        .map((h) => ({ ...h, actorName: req.authUser!.fullName })),
    );
    res.json({ history: entries });
  } catch (err) {
    res.status(500).json({ error: 'Unable to load activity history.' });
  }
});

// ---------- ADMINISTRATOR PORTAL (STRICT SERVER-SIDE RBAC) ----------

app.get('/api/admin/overview', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const overview = await readDb((db) => {
      const usersById = new Map(db.users.map((u) => [u.id, u]));
      return {
        metrics: computeImpactMetrics(db),
        counts: {
          totalUsers: db.users.filter((u) => !u.archivedAt).length,
          suspendedUsers: db.users.filter((u) => !u.archivedAt && u.isSuspended).length,
          pendingOrganizations: db.organizations.filter((o) => !o.archivedAt && o.status === 'pending').length,
          openReports: db.reports.filter((r) => r.status === 'open').length,
          totalListings: db.listings.filter((l) => !l.archivedAt).length,
          totalFoodDonations: db.foodDonations.filter((f) => !f.archivedAt).length,
          totalDeliveries: db.deliveryTasks.length,
        },
        users: db.users.filter((u) => !u.archivedAt).map((u) => toPublicUser(u)),
        organizations: db.organizations.filter((o) => !o.archivedAt),
        reports: db.reports.map((r) => ({
          ...r,
          reporterName: usersById.get(r.reporterUserId)?.fullName ?? 'Member',
        })),
        listings: db.listings.filter((l) => !l.archivedAt).map((l) => serializeListing(l, usersById)),
        foodDonations: db.foodDonations.filter((f) => !f.archivedAt).map((f) =>
          serializeFoodDonation(f, usersById, new Map(db.organizations.map((o) => [o.id, o]))),
        ),
        deliveries: db.deliveryTasks.map((t) => serializeDelivery(t, usersById)),
        activity: db.donationHistory.slice(0, 80).map((h) => ({
          ...h,
          actorName: usersById.get(h.actorUserId)?.fullName ?? 'Member',
        })),
      };
    });
    res.json(overview);
  } catch (err) {
    console.error('Admin overview error:', err);
    res.status(500).json({ error: 'Unable to load admin dashboard.' });
  }
});

app.post('/api/admin/users/:id/suspend', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
  try {
    const suspend = req.body?.suspend === true;
    const reason = cleanStr(req.body?.reason, 300);
    const updated = await withTransaction((db) => {
      const target = db.users.find((u) => u.id === req.params.id && !u.archivedAt);
      if (!target) throw Object.assign(new Error('User not found.'), { status: 404 });
      if (target.id === req.authUser!.id) {
        throw Object.assign(new Error('You cannot suspend your own administrator account.'), { status: 400 });
      }
      target.isSuspended = suspend;
      target.suspendedReason = suspend ? reason : '';
      target.updatedAt = new Date().toISOString();
      if (suspend) {
        db.sessions = db.sessions.filter((s) => s.userId !== target.id);
      }
      recordHistory(db, {
        entityType: 'user',
        entityId: target.id,
        actorUserId: req.authUser!.id,
        action: suspend ? 'suspended' : 'unsuspended',
        details: reason || (suspend ? 'Account suspended by admin' : 'Account restored by admin'),
      });
      return target;
    });
    res.json({ user: toPublicUser(updated) });
  } catch (err: any) {
    res.status(err?.status || 500).json({ error: err?.message || 'Unable to update user status.' });
  }
});

app.post('/api/admin/organizations/:id/review', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
  try {
    const status = req.body?.status as OrgVerificationStatus;
    const verificationNotes = cleanStr(req.body?.verificationNotes, 600);
    if (!['approved', 'rejected', 'pending'].includes(status)) {
      res.status(400).json({ error: 'Invalid verification decision.' });
      return;
    }
    const updated = await withTransaction((db) => {
      const org = db.organizations.find((o) => o.id === req.params.id && !o.archivedAt);
      if (!org) throw Object.assign(new Error('Organization not found.'), { status: 404 });
      const now = new Date().toISOString();
      org.status = status;
      org.verificationNotes = verificationNotes;
      org.reviewedByUserId = req.authUser!.id;
      org.reviewedAt = now;
      org.updatedAt = now;
      createNotification(db, {
        userId: org.ownerUserId,
        type: `org_${status}`,
        title:
          status === 'approved'
            ? 'Organization verified'
            : status === 'rejected'
              ? 'Organization review update'
              : 'Organization reset to pending',
        message: `"${org.name}" is now marked ${status}.${verificationNotes ? ` Note: ${verificationNotes}` : ''}`,
        linkView: 'organizations',
        linkId: org.id,
      });
      recordHistory(db, {
        entityType: 'organization',
        entityId: org.id,
        actorUserId: req.authUser!.id,
        action: `review_${status}`,
        details: verificationNotes || `Status set to ${status}`,
      });
      return org;
    });
    res.json({ organization: updated });
  } catch (err: any) {
    res.status(err?.status || 500).json({ error: err?.message || 'Unable to review organization.' });
  }
});

app.post('/api/admin/reports/:id/resolve', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
  try {
    const status = req.body?.status as ReportStatus;
    const adminNotes = cleanStr(req.body?.adminNotes, 600);
    if (!['open', 'reviewed', 'resolved', 'dismissed'].includes(status)) {
      res.status(400).json({ error: 'Invalid report status.' });
      return;
    }
    const updated = await withTransaction((db) => {
      const report = db.reports.find((r) => r.id === req.params.id);
      if (!report) throw Object.assign(new Error('Report not found.'), { status: 404 });
      report.status = status;
      report.adminNotes = adminNotes;
      report.reviewedByUserId = req.authUser!.id;
      report.updatedAt = new Date().toISOString();
      recordHistory(db, {
        entityType: 'report',
        entityId: report.id,
        actorUserId: req.authUser!.id,
        action: `report_${status}`,
        details: adminNotes || `Marked ${status}`,
      });
      return report;
    });
    res.json({ report: updated });
  } catch (err: any) {
    res.status(err?.status || 500).json({ error: err?.message || 'Unable to update report.' });
  }
});

app.post('/api/admin/listings/:id/moderate', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
  try {
    const action = cleanStr(req.body?.action, 20);
    const note = cleanStr(req.body?.note, 400);
    await withTransaction((db) => {
      const listing = db.listings.find((l) => l.id === req.params.id && !l.archivedAt);
      if (!listing) throw Object.assign(new Error('Listing not found.'), { status: 404 });
      listing.moderationNote = note;
      listing.updatedAt = new Date().toISOString();
      if (action === 'hide') {
        listing.status = 'unavailable';
      } else if (action === 'restore') {
        listing.status = 'available';
      } else if (action === 'remove') {
        listing.status = 'unavailable';
        listing.archivedAt = new Date().toISOString();
      } else {
        throw Object.assign(new Error('Invalid moderation action.'), { status: 400 });
      }
      createNotification(db, {
        userId: listing.ownerUserId,
        type: 'moderation',
        title: 'Listing moderation notice',
        message: `Your listing "${listing.title}" was updated (${action}).${note ? ` Note: ${note}` : ''}`,
        linkView: 'marketplace',
      });
    });
    res.json({ ok: true });
  } catch (err: any) {
    res.status(err?.status || 500).json({ error: err?.message || 'Unable to moderate listing.' });
  }
});

app.post('/api/admin/food-donations/:id/moderate', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
  try {
    const action = cleanStr(req.body?.action, 20);
    const note = cleanStr(req.body?.note, 400);
    await withTransaction((db) => {
      const donation = db.foodDonations.find((f) => f.id === req.params.id && !f.archivedAt);
      if (!donation) throw Object.assign(new Error('Food donation not found.'), { status: 404 });
      donation.moderationNote = note;
      donation.updatedAt = new Date().toISOString();
      if (action === 'cancel') {
        donation.status = 'cancelled';
      } else if (action === 'remove') {
        donation.status = 'cancelled';
        donation.archivedAt = new Date().toISOString();
      } else {
        throw Object.assign(new Error('Invalid moderation action.'), { status: 400 });
      }
      createNotification(db, {
        userId: donation.donorUserId,
        type: 'moderation',
        title: 'Food donation moderation notice',
        message: `Your food donation "${donation.foodName}" was updated (${action}).${note ? ` Note: ${note}` : ''}`,
        linkView: 'food-rescue',
      });
    });
    res.json({ ok: true });
  } catch (err: any) {
    res.status(err?.status || 500).json({ error: err?.message || 'Unable to moderate food donation.' });
  }
});

// Unknown API route 404 handler
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Global error handler
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Unhandled server error:', err);
  res.status(500).json({ error: 'An unexpected server error occurred.' });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ReUseHub server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ReUseHub server:', err);
  process.exit(1);
});
