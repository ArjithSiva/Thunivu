import { PartnerRequestModel } from '../models/partner.js';

export interface PartnerRequestRecord {
  fromUserId: string;
  toUserId: string;
  sharedSubject: string;
  createdAt: string;
}

export interface PartnerStore {
  readonly mode: 'live' | 'mock';
  upsertRequest(fromUserId: string, toUserId: string, sharedSubject: string): Promise<void>;
  /** Returns ONLY mutual partner userIds where BOTH A->B and B->A exist. */
  listMutualPartnerIds(userId: string): Promise<Array<{ partnerId: string; sharedSubject: string }>>;
  removeMutual(userId: string, partnerId: string): Promise<void>;
  deleteAllForUser(userId: string): Promise<void>;
}

export class InMemoryPartnerStore implements PartnerStore {
  readonly mode = 'mock' as const;
  private readonly requests = new Map<string, PartnerRequestRecord>();

  private key(from: string, to: string): string {
    return `${from}::${to}`;
  }

  async upsertRequest(fromUserId: string, toUserId: string, sharedSubject: string): Promise<void> {
    if (fromUserId === toUserId) return;
    this.requests.set(this.key(fromUserId, toUserId), {
      fromUserId,
      toUserId,
      sharedSubject,
      createdAt: new Date().toISOString(),
    });
  }

  async listMutualPartnerIds(
    userId: string,
  ): Promise<Array<{ partnerId: string; sharedSubject: string }>> {
    const outgoing = new Map<string, string>();
    for (const req of this.requests.values()) {
      if (req.fromUserId === userId) {
        outgoing.set(req.toUserId, req.sharedSubject);
      }
    }

    const mutual: Array<{ partnerId: string; sharedSubject: string }> = [];
    for (const req of this.requests.values()) {
      if (req.toUserId === userId && outgoing.has(req.fromUserId)) {
        mutual.push({
          partnerId: req.fromUserId,
          sharedSubject: outgoing.get(req.fromUserId) ?? req.sharedSubject,
        });
      }
    }
    return mutual;
  }

  async removeMutual(userId: string, partnerId: string): Promise<void> {
    this.requests.delete(this.key(userId, partnerId));
    this.requests.delete(this.key(partnerId, userId));
  }

  async deleteAllForUser(userId: string): Promise<void> {
    for (const [k, req] of this.requests.entries()) {
      if (req.fromUserId === userId || req.toUserId === userId) {
        this.requests.delete(k);
      }
    }
  }
}

export class MongoPartnerStore implements PartnerStore {
  readonly mode = 'live' as const;

  async upsertRequest(fromUserId: string, toUserId: string, sharedSubject: string): Promise<void> {
    if (fromUserId === toUserId) return;
    await PartnerRequestModel.findOneAndUpdate(
      { fromUserId, toUserId },
      {
        $set: {
          sharedSubject,
          createdAtIso: new Date().toISOString(),
        },
      },
      { upsert: true },
    );
  }

  async listMutualPartnerIds(
    userId: string,
  ): Promise<Array<{ partnerId: string; sharedSubject: string }>> {
    const [outgoing, incoming] = await Promise.all([
      PartnerRequestModel.find({ fromUserId: userId }).lean(),
      PartnerRequestModel.find({ toUserId: userId }).lean(),
    ]);
    const outgoingMap = new Map(outgoing.map((r) => [String(r.toUserId), String(r.sharedSubject)]));
    const mutual: Array<{ partnerId: string; sharedSubject: string }> = [];
    for (const inc of incoming) {
      const pid = String(inc.fromUserId);
      if (outgoingMap.has(pid)) {
        mutual.push({
          partnerId: pid,
          sharedSubject: outgoingMap.get(pid) ?? String(inc.sharedSubject),
        });
      }
    }
    return mutual;
  }

  async removeMutual(userId: string, partnerId: string): Promise<void> {
    await PartnerRequestModel.deleteMany({
      $or: [
        { fromUserId: userId, toUserId: partnerId },
        { fromUserId: partnerId, toUserId: userId },
      ],
    });
  }

  async deleteAllForUser(userId: string): Promise<void> {
    await PartnerRequestModel.deleteMany({
      $or: [{ fromUserId: userId }, { toUserId: userId }],
    });
  }
}
