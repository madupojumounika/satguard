import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import mongoose, { Schema, type Document } from 'mongoose';

export interface UserRecord {
  id: string;
  fullName: string;
  email: string;
  passwordHash: string;
  role: string;
  onboardingCompleted: boolean;
  missionFocus?: string;
  organization?: string;
  resetTokenHash?: string | null;
  resetTokenExpiresAt?: number | null;
  favoriteNoradIds?: number[];
  createdAt: string;
  updatedAt: string;
}

export interface PublicUser {
  id: string;
  fullName: string;
  email: string;
  role: string;
  onboardingCompleted: boolean;
  missionFocus?: string;
  organization?: string;
  favoriteNoradIds: number[];
  createdAt: string;
}

export function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    onboardingCompleted: user.onboardingCompleted,
    missionFocus: user.missionFocus,
    organization: user.organization,
    favoriteNoradIds: Array.isArray(user.favoriteNoradIds) ? user.favoriteNoradIds : [],
    createdAt: user.createdAt,
  };
}

export interface IUserStore {
  findByEmail(email: string): Promise<UserRecord | null>;
  findById(id: string): Promise<UserRecord | null>;
  findByResetTokenHash(tokenHash: string): Promise<UserRecord | null>;
  create(input: { fullName: string; email: string; passwordHash: string }): Promise<UserRecord>;
  updateById(id: string, patch: Partial<UserRecord>): Promise<UserRecord | null>;
}

interface UserDocument extends Document {
  fullName: string;
  email: string;
  passwordHash: string;
  role: string;
  onboardingCompleted: boolean;
  missionFocus?: string;
  organization?: string;
  resetTokenHash?: string | null;
  resetTokenExpiresAt?: number | null;
  favoriteNoradIds?: number[];
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<UserDocument>(
  {
    fullName: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, default: 'operator' },
    onboardingCompleted: { type: Boolean, default: false },
    missionFocus: { type: String },
    organization: { type: String },
    resetTokenHash: { type: String, default: null },
    resetTokenExpiresAt: { type: Number, default: null },
    favoriteNoradIds: { type: [Number], default: [] },
  },
  { timestamps: true }
);

const UserModel =
  (mongoose.models.User as mongoose.Model<UserDocument> | undefined) ??
  mongoose.model<UserDocument>('User', userSchema);

function mapMongoDoc(doc: UserDocument): UserRecord {
  return {
    id: String(doc._id),
    fullName: doc.fullName,
    email: doc.email,
    passwordHash: doc.passwordHash,
    role: doc.role,
    onboardingCompleted: doc.onboardingCompleted,
    missionFocus: doc.missionFocus,
    organization: doc.organization,
    resetTokenHash: doc.resetTokenHash,
    resetTokenExpiresAt: doc.resetTokenExpiresAt,
    favoriteNoradIds: Array.isArray(doc.favoriteNoradIds) ? doc.favoriteNoradIds : [],
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export class MongoUserStore implements IUserStore {
  async findByEmail(email: string): Promise<UserRecord | null> {
    const doc = await UserModel.findOne({ email: email.toLowerCase().trim() });
    return doc ? mapMongoDoc(doc) : null;
  }

  async findById(id: string): Promise<UserRecord | null> {
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    const doc = await UserModel.findById(id);
    return doc ? mapMongoDoc(doc) : null;
  }

  async findByResetTokenHash(tokenHash: string): Promise<UserRecord | null> {
    const doc = await UserModel.findOne({ resetTokenHash: tokenHash });
    return doc ? mapMongoDoc(doc) : null;
  }

  async create(input: {
    fullName: string;
    email: string;
    passwordHash: string;
  }): Promise<UserRecord> {
    const doc = await UserModel.create({
      fullName: input.fullName.trim(),
      email: input.email.toLowerCase().trim(),
      passwordHash: input.passwordHash,
    });
    return mapMongoDoc(doc);
  }

  async updateById(id: string, patch: Partial<UserRecord>): Promise<UserRecord | null> {
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    const doc = await UserModel.findByIdAndUpdate(id, { $set: patch }, { new: true });
    return doc ? mapMongoDoc(doc) : null;
  }
}

export class FileUserStore implements IUserStore {
  private readonly filePath: string;

  constructor(filePath = path.resolve(process.cwd(), '.data', 'users.json')) {
    this.filePath = filePath;
  }

  private async readAll(): Promise<UserRecord[]> {
    try {
      const raw = await fs.readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as UserRecord[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private async writeAll(users: UserRecord[]): Promise<void> {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    await fs.writeFile(this.filePath, JSON.stringify(users, null, 2), 'utf8');
  }

  async findByEmail(email: string): Promise<UserRecord | null> {
    const normalized = email.toLowerCase().trim();
    const users = await this.readAll();
    return users.find((u) => u.email === normalized) ?? null;
  }

  async findById(id: string): Promise<UserRecord | null> {
    const users = await this.readAll();
    return users.find((u) => u.id === id) ?? null;
  }

  async findByResetTokenHash(tokenHash: string): Promise<UserRecord | null> {
    const users = await this.readAll();
    return users.find((u) => u.resetTokenHash === tokenHash) ?? null;
  }

  async create(input: {
    fullName: string;
    email: string;
    passwordHash: string;
  }): Promise<UserRecord> {
    const users = await this.readAll();
    const normalized = input.email.toLowerCase().trim();
    if (users.some((u) => u.email === normalized)) {
      throw new Error('DUPLICATE_EMAIL');
    }
    const now = new Date().toISOString();
    const record: UserRecord = {
      id: crypto.randomUUID(),
      fullName: input.fullName.trim(),
      email: normalized,
      passwordHash: input.passwordHash,
      role: 'operator',
      onboardingCompleted: false,
      resetTokenHash: null,
      resetTokenExpiresAt: null,
      favoriteNoradIds: [],
      createdAt: now,
      updatedAt: now,
    };
    users.push(record);
    await this.writeAll(users);
    return record;
  }

  async updateById(id: string, patch: Partial<UserRecord>): Promise<UserRecord | null> {
    const users = await this.readAll();
    const index = users.findIndex((u) => u.id === id);
    if (index === -1) return null;
    const updated: UserRecord = {
      ...users[index],
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    users[index] = updated;
    await this.writeAll(users);
    return updated;
  }
}
