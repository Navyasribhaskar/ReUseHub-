import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AppNotification,
  DeliveryMode,
  DeliveryStatus,
  DietaryType,
  DistributionMethod,
  DonorType,
  FoodDonationStatus,
  ImpactMetrics,
  ItemRequestStatus,
  ListingStatus,
  ListingType,
  OrgVerificationStatus,
  ReportStatus,
  ReportTargetType,
  UserRole,
} from '../shared/types.ts';
import { backfillMissingSeedItems, seedDatabaseIfEmpty } from './seed.ts';

export const platformEvents = new EventEmitter();
platformEvents.setMaxListeners(200);

export function emitPlatformEvent(topic: string): void {
  platformEvents.emit('update', { topic, at: new Date().toISOString() });
}

// Internal stored record types (include private fields & password hashes)
export interface UserRecord {
  id: string;
  email: string;
  emailNormalized: string;
  passwordHash: string;
  passwordSalt: string;
  fullName: string;
  phone: string;
  city: string;
  location: string;
  bio: string;
  primaryRole: UserRole;
  roles: UserRole[];
  isSuspended: boolean;
  suspendedReason: string;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
}

export interface SessionRecord {
  tokenHash: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
}

export interface PasswordResetRecord {
  id: string;
  tokenHash: string;
  userId: string;
  expiresAt: string;
  usedAt: string | null;
  createdAt: string;
}

export interface RolePermissionRecord {
  role: UserRole;
  label: string;
  permissions: string[];
}

export interface OrganizationRecord {
  id: string;
  ownerUserId: string;
  name: string;
  category: string;
  registrationInfo: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  serviceArea: string;
  description: string;
  verificationDocs: string[];
  status: OrgVerificationStatus;
  verificationNotes: string;
  reviewedByUserId: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
}

export interface ListingRecord {
  id: string;
  ownerUserId: string;
  title: string;
  description: string;
  category: string;
  condition: string;
  quantity: number;
  city: string;
  pickupArea: string;
  listingType: ListingType;
  price: number;
  images: string[];
  status: ListingStatus;
  moderationNote: string;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
}

export interface ItemRequestRecord {
  id: string;
  listingId: string;
  requesterUserId: string;
  ownerUserId: string;
  message: string;
  quantityRequested: number;
  handoverMethod: 'pickup' | 'delivery';
  status: ItemRequestStatus;
  collectionNotes: string;
  collectedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FoodDonationRecord {
  id: string;
  donorUserId: string;
  donorType: DonorType;
  foodName: string;
  description: string;
  quantityText: string;
  estimatedServings: number;
  category: string;
  dietaryType: DietaryType;
  prepDate: string;
  prepTime: string;
  collectionDeadline: string;
  storageInfo: string;
  packagingDetails: string;
  allergens: string;
  city: string;
  pickupLocation: string;
  recipientPreference: string;
  safetyConfirmed: boolean;
  distributionMethod: DistributionMethod;
  status: FoodDonationStatus;
  reservedByUserId: string | null;
  reservedByOrgId: string | null;
  reservedAt: string | null;
  pickedUpAt: string | null;
  receivedAt: string | null;
  distributedAt: string | null;
  handoverNotes: string;
  images: string[];
  moderationNote: string;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
}

export interface DeliveryTaskRecord {
  id: string;
  creatorUserId: string;
  linkedType: 'item_request' | 'food_donation';
  linkedId: string;
  title: string;
  notes: string;
  mode: DeliveryMode;
  fee: number;
  currency: string;
  pickupArea: string;
  pickupCity: string;
  dropoffArea: string;
  dropoffCity: string;
  status: DeliveryStatus;
  assignedDriverUserId: string | null;
  assignedAt: string | null;
  pickedUpAt: string | null;
  deliveredAt: string | null;
  cancelledAt: string | null;
  failureReason: string;
  createdAt: string;
  updatedAt: string;
}

export interface DeliveryAssignmentRecord {
  id: string;
  taskId: string;
  driverUserId: string;
  status: 'active' | 'picked_up' | 'completed' | 'cancelled';
  claimedAt: string;
  pickedUpAt: string | null;
  completedAt: string | null;
  notes: string;
}

export interface DistributionRecordEntity {
  id: string;
  sourceType: 'food_donation' | 'item_request';
  sourceId: string;
  organizationId: string | null;
  distributedByUserId: string;
  method: DistributionMethod;
  mealsDistributed: number;
  itemsTransferred: number;
  estimatedWasteKg: number;
  recipientGroup: string;
  notes: string;
  recordedAt: string;
}

export interface DonationHistoryRecord {
  id: string;
  entityType: string;
  entityId: string;
  actorUserId: string;
  action: string;
  details: string;
  createdAt: string;
}

export interface ReportEntity {
  id: string;
  reporterUserId: string;
  targetType: ReportTargetType;
  targetId: string;
  reason: string;
  details: string;
  status: ReportStatus;
  adminNotes: string;
  reviewedByUserId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DatabaseSchema {
  schemaVersion: number;
  migratedAt: string;
  roles: RolePermissionRecord[];
  users: UserRecord[];
  sessions: SessionRecord[];
  passwordResets: PasswordResetRecord[];
  organizations: OrganizationRecord[];
  listings: ListingRecord[];
  itemRequests: ItemRequestRecord[];
  foodDonations: FoodDonationRecord[];
  deliveryTasks: DeliveryTaskRecord[];
  deliveryAssignments: DeliveryAssignmentRecord[];
  distributionRecords: DistributionRecordEntity[];
  donationHistory: DonationHistoryRecord[];
  notifications: AppNotification[];
  reports: ReportEntity[];
}

const DEFAULT_ROLES: RolePermissionRecord[] = [
  { role: 'general', label: 'General User', permissions: ['browse', 'request_item', 'report', 'reserve_direct_food'] },
  { role: 'donor', label: 'Donor', permissions: ['browse', 'create_listing', 'create_food_donation', 'create_delivery'] },
  { role: 'recipient', label: 'Recipient', permissions: ['browse', 'request_item', 'reserve_direct_food'] },
  { role: 'ngo', label: 'NGO / Shelter', permissions: ['browse', 'register_org', 'accept_org_food', 'record_distribution'] },
  { role: 'food_business', label: 'Restaurant / Food Business', permissions: ['browse', 'create_food_donation', 'create_delivery'] },
  { role: 'volunteer', label: 'Volunteer / Delivery Partner', permissions: ['browse', 'claim_delivery', 'direct_handover'] },
  { role: 'admin', label: 'Administrator', permissions: ['all', 'verify_org', 'moderate_content', 'suspend_user', 'resolve_reports'] },
];

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'reusehub-db.json');

function createEmptyDb(): DatabaseSchema {
  return {
    schemaVersion: 1,
    migratedAt: new Date().toISOString(),
    roles: DEFAULT_ROLES,
    users: [],
    sessions: [],
    passwordResets: [],
    organizations: [],
    listings: [],
    itemRequests: [],
    foodDonations: [],
    deliveryTasks: [],
    deliveryAssignments: [],
    distributionRecords: [],
    donationHistory: [],
    notifications: [],
    reports: [],
  };
}

let state: DatabaseSchema | null = null;
let mutexChain: Promise<void> = Promise.resolve();

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function applyMigrations(db: DatabaseSchema): DatabaseSchema {
  if (!db.schemaVersion || db.schemaVersion < 1) {
    db.schemaVersion = 1;
    db.migratedAt = new Date().toISOString();
  }
  if (!Array.isArray(db.roles) || db.roles.length === 0) {
    db.roles = DEFAULT_ROLES;
  }
  return db;
}

export function loadDatabase(): DatabaseSchema {
  if (state) return state;
  ensureDataDir();
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as DatabaseSchema;
      state = applyMigrations(parsed);
      const seeded = seedDatabaseIfEmpty(state);
      const backfilled = backfillMissingSeedItems(state);
      if (seeded || backfilled) {
        persistDatabase(state);
      }
      return state;
    } catch (error) {
      console.error('Failed to read database file, starting with fresh schema:', error);
    }
  }
  state = createEmptyDb();
  seedDatabaseIfEmpty(state);
  backfillMissingSeedItems(state);
  persistDatabase(state);
  return state;
}

function persistDatabase(db: DatabaseSchema): void {
  ensureDataDir();
  const tmpFile = `${DB_FILE}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

export async function readDb<T>(fn: (db: DatabaseSchema) => T | Promise<T>): Promise<T> {
  const db = loadDatabase();
  const swept = sweepExpiredFoodDonations(db);
  if (swept) {
    persistDatabase(db);
  }
  return fn(db);
}

// Serialized async transaction mutex prevents concurrent double-allocation / double-claims
export async function withTransaction<T>(fn: (db: DatabaseSchema) => T | Promise<T>): Promise<T> {
  let release!: () => void;
  const previous = mutexChain;
  mutexChain = new Promise<void>((resolve) => {
    release = resolve;
  });
  await previous;
  try {
    const db = loadDatabase();
    sweepExpiredFoodDonations(db);
    // Snapshot for rollback if transaction throws
    const backup = structuredClone(db);
    try {
      const result = await fn(db);
      persistDatabase(db);
      return result;
    } catch (err) {
      state = backup;
      throw err;
    }
  } finally {
    release();
  }
}

export function sweepExpiredFoodDonations(db: DatabaseSchema): boolean {
  const now = Date.now();
  let changed = false;
  for (const donation of db.foodDonations) {
    if (donation.archivedAt) continue;
    if (donation.status === 'available' || donation.status === 'reserved') {
      const deadlineMs = Date.parse(donation.collectionDeadline);
      if (Number.isFinite(deadlineMs) && deadlineMs < now && donation.status === 'available') {
        donation.status = 'expired';
        donation.updatedAt = new Date().toISOString();
        changed = true;
      }
    }
  }
  // Clean up expired sessions
  const beforeSessions = db.sessions.length;
  db.sessions = db.sessions.filter((s) => Date.parse(s.expiresAt) > now);
  if (db.sessions.length !== beforeSessions) {
    changed = true;
  }
  return changed;
}

export function createNotification(
  db: DatabaseSchema,
  params: {
    userId: string;
    type: string;
    title: string;
    message: string;
    linkView: string;
    linkId?: string;
  },
): AppNotification {
  const notif: AppNotification = {
    id: newId('ntf'),
    userId: params.userId,
    type: params.type,
    title: params.title,
    message: params.message,
    linkView: params.linkView,
    linkId: params.linkId ?? '',
    readAt: null,
    createdAt: new Date().toISOString(),
  };
  db.notifications.unshift(notif);
  // Keep notification log bounded per database
  if (db.notifications.length > 2000) {
    db.notifications.length = 2000;
  }
  return notif;
}

export function recordHistory(
  db: DatabaseSchema,
  params: {
    entityType: string;
    entityId: string;
    actorUserId: string;
    action: string;
    details: string;
  },
): DonationHistoryRecord {
  const entry: DonationHistoryRecord = {
    id: newId('hst'),
    entityType: params.entityType,
    entityId: params.entityId,
    actorUserId: params.actorUserId,
    action: params.action,
    details: params.details,
    createdAt: new Date().toISOString(),
  };
  db.donationHistory.unshift(entry);
  return entry;
}

export function computeImpactMetrics(db: DatabaseSchema): ImpactMetrics {
  // Deduplicate distribution records by sourceType:sourceId to prevent double counting
  const seenSources = new Set<string>();
  let itemsTransferred = 0;
  let completedFoodDonations = 0;
  let estimatedMealsDistributed = 0;
  let estimatedWasteDivertedKg = 0;

  const monthlyMap = new Map<string, { itemsTransferred: number; mealsDistributed: number; volunteerDeliveries: number }>();
  const ensureMonth = (iso: string) => {
    const month = (iso || new Date().toISOString()).slice(0, 7);
    if (!monthlyMap.has(month)) {
      monthlyMap.set(month, { itemsTransferred: 0, mealsDistributed: 0, volunteerDeliveries: 0 });
    }
    return monthlyMap.get(month)!;
  };

  for (const rec of db.distributionRecords) {
    const key = `${rec.sourceType}:${rec.sourceId}`;
    if (seenSources.has(key)) continue;
    seenSources.add(key);

    if (rec.sourceType === 'item_request') {
      itemsTransferred += rec.itemsTransferred;
      estimatedWasteDivertedKg += rec.estimatedWasteKg;
      ensureMonth(rec.recordedAt).itemsTransferred += rec.itemsTransferred;
    } else if (rec.sourceType === 'food_donation') {
      completedFoodDonations += 1;
      estimatedMealsDistributed += rec.mealsDistributed;
      estimatedWasteDivertedKg += rec.estimatedWasteKg;
      ensureMonth(rec.recordedAt).mealsDistributed += rec.mealsDistributed;
    }
  }

  let completedVolunteerDeliveries = 0;
  let completedPaidDeliveries = 0;
  let openDeliveries = 0;
  for (const task of db.deliveryTasks) {
    if (task.status === 'delivered') {
      if (task.mode === 'volunteer') {
        completedVolunteerDeliveries += 1;
        ensureMonth(task.deliveredAt || task.updatedAt).volunteerDeliveries += 1;
      } else {
        completedPaidDeliveries += 1;
      }
    } else if (task.status === 'open') {
      openDeliveries += 1;
    }
  }

  const activeDonorIds = new Set<string>();
  for (const l of db.listings) {
    if (!l.archivedAt) activeDonorIds.add(l.ownerUserId);
  }
  for (const f of db.foodDonations) {
    if (!f.archivedAt) activeDonorIds.add(f.donorUserId);
  }

  const verifiedOrganizations = db.organizations.filter((o) => !o.archivedAt && o.status === 'approved').length;
  const openListings = db.listings.filter((l) => !l.archivedAt && l.status === 'available').length;
  const availableFoodDonations = db.foodDonations.filter((f) => !f.archivedAt && f.status === 'available').length;

  const monthlyActivity = Array.from(monthlyMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-6)
    .map(([month, data]) => ({
      month,
      itemsTransferred: data.itemsTransferred,
      mealsDistributed: data.mealsDistributed,
      volunteerDeliveries: data.volunteerDeliveries,
    }));

  return {
    itemsTransferred,
    completedFoodDonations,
    estimatedMealsDistributed,
    activeDonors: activeDonorIds.size,
    verifiedOrganizations,
    completedVolunteerDeliveries,
    completedPaidDeliveries,
    estimatedWasteDivertedKg: Math.round(estimatedWasteDivertedKg * 10) / 10,
    openListings,
    availableFoodDonations,
    openDeliveries,
    monthlyActivity,
    computedAt: new Date().toISOString(),
  };
}
