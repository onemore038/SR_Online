import Redis from "ioredis";
import type { ServerRoomState } from "@/server/state";

// CLAUDE.md「永続化・途中離脱・再接続」参照。
// REDIS_URL が設定されていれば Redis（本番/Upstash想定）、無ければインメモリ（ローカル開発用）で動く。

const ROOM_TTL_SECONDS = 6 * 60 * 60; // 6時間放置で自動失効

export interface RoomStore {
  get(code: string): Promise<ServerRoomState | null>;
  save(room: ServerRoomState): Promise<void>;
  delete(code: string): Promise<void>;
}

class MemoryRoomStore implements RoomStore {
  private rooms = new Map<string, ServerRoomState>();
  private timers = new Map<string, ReturnType<typeof setTimeout>>();

  async get(code: string): Promise<ServerRoomState | null> {
    return this.rooms.get(code) ?? null;
  }

  async save(room: ServerRoomState): Promise<void> {
    this.rooms.set(room.code, room);
    const existing = this.timers.get(room.code);
    if (existing) clearTimeout(existing);
    const timer = setTimeout(() => {
      this.rooms.delete(room.code);
      this.timers.delete(room.code);
    }, ROOM_TTL_SECONDS * 1000);
    timer.unref?.();
    this.timers.set(room.code, timer);
  }

  async delete(code: string): Promise<void> {
    this.rooms.delete(code);
    const existing = this.timers.get(code);
    if (existing) clearTimeout(existing);
    this.timers.delete(code);
  }
}

class RedisRoomStore implements RoomStore {
  constructor(private redis: Redis) {}

  private key(code: string) {
    return `shadow-raiders:room:${code}`;
  }

  async get(code: string): Promise<ServerRoomState | null> {
    const raw = await this.redis.get(this.key(code));
    return raw ? (JSON.parse(raw) as ServerRoomState) : null;
  }

  async save(room: ServerRoomState): Promise<void> {
    await this.redis.set(this.key(room.code), JSON.stringify(room), "EX", ROOM_TTL_SECONDS);
  }

  async delete(code: string): Promise<void> {
    await this.redis.del(this.key(code));
  }
}

function createRoomStore(): RoomStore {
  const url = process.env.REDIS_URL;
  if (url) {
    const redis = new Redis(url);
    console.log("[roomStore] using Redis at", url.replace(/:\/\/.*@/, "://***@"));
    return new RedisRoomStore(redis);
  }
  console.log("[roomStore] REDIS_URL not set — using in-memory room store (dev only, single-process)");
  return new MemoryRoomStore();
}

export const roomStore: RoomStore = createRoomStore();
