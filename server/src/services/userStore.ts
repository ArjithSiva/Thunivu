import crypto from 'node:crypto';
import type { Consents, PublicUser, UserProfile, UserRole } from '@thunivu/shared';
import { UserModel } from '../models/user.js';

export interface StoredUser {
  id: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  emailVerified: boolean;
  verifyTokenHash: string | null;
  resetTokenHash: string | null;
  resetTokenExpiresAt: Date | null;
  profile: UserProfile;
  pseudonym: string;
  avatar: string;
  consents: Consents;
  baselineConfidence: number | null;
  onboardingComplete: boolean;
  createdAt: string;
}

export function toPublicUser(user: StoredUser): PublicUser {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    emailVerified: user.emailVerified,
    profile: user.profile,
    pseudonym: user.pseudonym,
    avatar: user.avatar,
    consents: user.consents,
    baselineConfidence: user.baselineConfidence,
    canJoinPeerRooms:
      user.consents.isAdultConfirmed && user.consents.audioProcessing && user.consents.analytics,
    onboardingComplete: user.onboardingComplete,
    createdAt: user.createdAt,
  };
}

export interface CreateUserInput {
  email: string;
  passwordHash: string;
  role: UserRole;
  verifyTokenHash: string | null;
  profile: UserProfile;
  pseudonym: string;
  avatar: string;
  consents: Consents;
}

export interface UpdateUserInput {
  profile?: Partial<UserProfile>;
  pseudonym?: string;
  avatar?: string;
  consents?: Partial<Consents>;
  baselineConfidence?: number | null;
  onboardingComplete?: boolean;
  emailVerified?: boolean;
  verifyTokenHash?: string | null;
  resetTokenHash?: string | null;
  resetTokenExpiresAt?: Date | null;
  passwordHash?: string;
}

export interface UserStore {
  readonly mode: 'live' | 'mock';
  findById(id: string): Promise<StoredUser | null>;
  findByEmail(email: string): Promise<StoredUser | null>;
  findByVerifyTokenHash(hash: string): Promise<StoredUser | null>;
  findByResetTokenHash(hash: string): Promise<StoredUser | null>;
  findByPseudonym(pseudonym: string): Promise<StoredUser | null>;
  isPseudonymTaken(pseudonym: string, excludeUserId?: string): Promise<boolean>;
  create(input: CreateUserInput): Promise<StoredUser>;
  updateById(id: string, patch: UpdateUserInput): Promise<StoredUser | null>;
  deleteById(id: string): Promise<boolean>;
}

export class InMemoryUserStore implements UserStore {
  readonly mode = 'mock' as const;
  private users = new Map<string, StoredUser>();

  async findById(id: string): Promise<StoredUser | null> {
    return this.users.get(id) ?? null;
  }

  async findByEmail(email: string): Promise<StoredUser | null> {
    const normalized = email.trim().toLowerCase();
    for (const user of this.users.values()) {
      if (user.email === normalized) return user;
    }
    return null;
  }

  async findByVerifyTokenHash(hash: string): Promise<StoredUser | null> {
    for (const user of this.users.values()) {
      if (user.verifyTokenHash === hash) return user;
    }
    return null;
  }

  async findByResetTokenHash(hash: string): Promise<StoredUser | null> {
    for (const user of this.users.values()) {
      if (user.resetTokenHash === hash) return user;
    }
    return null;
  }

  async findByPseudonym(pseudonym: string): Promise<StoredUser | null> {
    const normalized = pseudonym.trim().toLowerCase();
    for (const user of this.users.values()) {
      if (user.pseudonym.toLowerCase() === normalized) return user;
    }
    return null;
  }

  async isPseudonymTaken(pseudonym: string, excludeUserId?: string): Promise<boolean> {
    const normalized = pseudonym.trim().toLowerCase();
    for (const user of this.users.values()) {
      if (user.id !== excludeUserId && user.pseudonym.toLowerCase() === normalized) {
        return true;
      }
    }
    return false;
  }

  async create(input: CreateUserInput): Promise<StoredUser> {
    const id = crypto.randomUUID();
    const record: StoredUser = {
      id,
      email: input.email.trim().toLowerCase(),
      passwordHash: input.passwordHash,
      role: input.role,
      emailVerified: false,
      verifyTokenHash: input.verifyTokenHash,
      resetTokenHash: null,
      resetTokenExpiresAt: null,
      profile: input.profile,
      pseudonym: input.pseudonym,
      avatar: input.avatar,
      consents: input.consents,
      baselineConfidence: null,
      onboardingComplete: false,
      createdAt: new Date().toISOString(),
    };
    this.users.set(id, record);
    return record;
  }

  async updateById(id: string, patch: UpdateUserInput): Promise<StoredUser | null> {
    const existing = this.users.get(id);
    if (!existing) return null;

    const updated: StoredUser = {
      ...existing,
      ...(patch.passwordHash !== undefined ? { passwordHash: patch.passwordHash } : {}),
      ...(patch.emailVerified !== undefined ? { emailVerified: patch.emailVerified } : {}),
      ...(patch.verifyTokenHash !== undefined ? { verifyTokenHash: patch.verifyTokenHash } : {}),
      ...(patch.resetTokenHash !== undefined ? { resetTokenHash: patch.resetTokenHash } : {}),
      ...(patch.resetTokenExpiresAt !== undefined
        ? { resetTokenExpiresAt: patch.resetTokenExpiresAt }
        : {}),
      ...(patch.pseudonym !== undefined ? { pseudonym: patch.pseudonym } : {}),
      ...(patch.avatar !== undefined ? { avatar: patch.avatar } : {}),
      ...(patch.baselineConfidence !== undefined
        ? { baselineConfidence: patch.baselineConfidence }
        : {}),
      ...(patch.onboardingComplete !== undefined
        ? { onboardingComplete: patch.onboardingComplete }
        : {}),
      profile: patch.profile ? { ...existing.profile, ...patch.profile } : existing.profile,
      consents: patch.consents
        ? {
            ...existing.consents,
            ...patch.consents,
            updatedAt: new Date().toISOString(),
          }
        : existing.consents,
    };

    this.users.set(id, updated);
    return updated;
  }

  async deleteById(id: string): Promise<boolean> {
    return this.users.delete(id);
  }
}

function mapMongoDoc(doc: Record<string, unknown>): StoredUser {
  const profile = (doc.profile ?? {}) as Partial<UserProfile>;
  const consents = (doc.consents ?? {}) as Partial<Consents> & { updatedAt?: Date | string | null };
  const createdAtRaw = doc.createdAt;
  const createdAt =
    createdAtRaw instanceof Date ? createdAtRaw.toISOString() : new Date().toISOString();

  return {
    id: String(doc._id),
    email: String(doc.email),
    passwordHash: String(doc.passwordHash),
    role: (doc.role as UserRole) ?? 'student',
    emailVerified: Boolean(doc.emailVerified),
    verifyTokenHash: doc.verifyTokenHash ? String(doc.verifyTokenHash) : null,
    resetTokenHash: doc.resetTokenHash ? String(doc.resetTokenHash) : null,
    resetTokenExpiresAt: doc.resetTokenExpiresAt instanceof Date ? doc.resetTokenExpiresAt : null,
    profile: {
      name: String(profile.name ?? ''),
      college: String(profile.college ?? ''),
      department: String(profile.department ?? ''),
      semester: Number(profile.semester ?? 1),
      schoolMedium: (profile.schoolMedium as UserProfile['schoolMedium']) ?? 'tamil',
      displayMode: (profile.displayMode as UserProfile['displayMode']) ?? 'pseudonym',
      enrolledSubjects: Array.isArray(profile.enrolledSubjects) ? profile.enrolledSubjects : [],
    },
    pseudonym: String(doc.pseudonym),
    avatar: String(doc.avatar ?? 'circuit'),
    consents: {
      isAdultConfirmed: Boolean(consents.isAdultConfirmed),
      audioProcessing: Boolean(consents.audioProcessing),
      analytics: Boolean(consents.analytics),
      transparencyAcknowledged: Boolean(consents.transparencyAcknowledged),
      updatedAt:
        typeof consents.updatedAt === 'object' && consents.updatedAt !== null && 'toISOString' in consents.updatedAt
          ? (consents.updatedAt as Date).toISOString()
          : typeof consents.updatedAt === 'string'
            ? consents.updatedAt
            : null,
    },
    baselineConfidence:
      typeof doc.baselineConfidence === 'number' ? doc.baselineConfidence : null,
    onboardingComplete: Boolean(doc.onboardingComplete),
    createdAt,
  };
}

export class MongoUserStore implements UserStore {
  readonly mode = 'live' as const;

  async findById(id: string): Promise<StoredUser | null> {
    const doc = await UserModel.findById(id).lean();
    return doc ? mapMongoDoc(doc as Record<string, unknown>) : null;
  }

  async findByEmail(email: string): Promise<StoredUser | null> {
    const doc = await UserModel.findOne({ email: email.trim().toLowerCase() }).lean();
    return doc ? mapMongoDoc(doc as Record<string, unknown>) : null;
  }

  async findByVerifyTokenHash(hash: string): Promise<StoredUser | null> {
    const doc = await UserModel.findOne({ verifyTokenHash: hash }).lean();
    return doc ? mapMongoDoc(doc as Record<string, unknown>) : null;
  }

  async findByResetTokenHash(hash: string): Promise<StoredUser | null> {
    const doc = await UserModel.findOne({ resetTokenHash: hash }).lean();
    return doc ? mapMongoDoc(doc as Record<string, unknown>) : null;
  }

  async findByPseudonym(pseudonym: string): Promise<StoredUser | null> {
    const doc = await UserModel.findOne({
      pseudonym: { $regex: `^${pseudonym.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
    }).lean();
    return doc ? mapMongoDoc(doc as Record<string, unknown>) : null;
  }

  async isPseudonymTaken(pseudonym: string, excludeUserId?: string): Promise<boolean> {
    const filter: Record<string, unknown> = {
      pseudonym: { $regex: `^${pseudonym.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
    };
    if (excludeUserId) {
      filter._id = { $ne: excludeUserId };
    }
    const count = await UserModel.countDocuments(filter);
    return count > 0;
  }

  async create(input: CreateUserInput): Promise<StoredUser> {
    const doc = await UserModel.create({
      email: input.email.trim().toLowerCase(),
      passwordHash: input.passwordHash,
      role: input.role,
      emailVerified: false,
      verifyTokenHash: input.verifyTokenHash,
      profile: input.profile,
      pseudonym: input.pseudonym,
      avatar: input.avatar,
      consents: {
        ...input.consents,
        updatedAt: new Date(),
      },
      onboardingComplete: false,
    });
    return mapMongoDoc(doc.toObject() as unknown as Record<string, unknown>);
  }

  async updateById(id: string, patch: UpdateUserInput): Promise<StoredUser | null> {
    const setOps: Record<string, unknown> = {};
    if (patch.passwordHash !== undefined) setOps.passwordHash = patch.passwordHash;
    if (patch.emailVerified !== undefined) setOps.emailVerified = patch.emailVerified;
    if (patch.verifyTokenHash !== undefined) setOps.verifyTokenHash = patch.verifyTokenHash;
    if (patch.resetTokenHash !== undefined) setOps.resetTokenHash = patch.resetTokenHash;
    if (patch.resetTokenExpiresAt !== undefined) setOps.resetTokenExpiresAt = patch.resetTokenExpiresAt;
    if (patch.pseudonym !== undefined) setOps.pseudonym = patch.pseudonym;
    if (patch.avatar !== undefined) setOps.avatar = patch.avatar;
    if (patch.baselineConfidence !== undefined) setOps.baselineConfidence = patch.baselineConfidence;
    if (patch.onboardingComplete !== undefined) setOps.onboardingComplete = patch.onboardingComplete;
    if (patch.profile) {
      for (const [key, value] of Object.entries(patch.profile)) {
        if (value !== undefined) setOps[`profile.${key}`] = value;
      }
    }
    if (patch.consents) {
      for (const [key, value] of Object.entries(patch.consents)) {
        if (value !== undefined) setOps[`consents.${key}`] = value;
      }
      setOps['consents.updatedAt'] = new Date();
    }

    const doc = await UserModel.findByIdAndUpdate(id, { $set: setOps }, { new: true }).lean();
    return doc ? mapMongoDoc(doc as Record<string, unknown>) : null;
  }

  async deleteById(id: string): Promise<boolean> {
    const res = await UserModel.deleteOne({ _id: id });
    return res.deletedCount > 0;
  }
}
