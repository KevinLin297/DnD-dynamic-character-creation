import { createClient } from 'redis';
import { MemoryStore } from 'express-rate-limit';

let redis;
function connection() {
  if (!redis) {
    redis = createClient({
      url: process.env.REDIS_URL,
      disableOfflineQueue: true,
      commandOptions: { timeout: 300 },
      socket: { connectTimeout: 1000 },
    });
    redis.on('error', () => {}); // The limiter retains a per-process fallback.
    redis.connect().catch(() => {});
  }
  return redis.isReady ? redis : null;
}

// The limiter counts every request, including unsuccessful ones. Atomic increment
// and expiry keep every replica on the same window without a separate reset job.
export class QuotaStore {
  constructor(scope, client = connection) {
    this.prefix = 'dnd:limit:' + scope + ':';
    this.client = client;
    this.local = new MemoryStore();
  }

  init(options) {
    this.windowMs = options.windowMs;
    this.local.init(options);
  }

  async increment(key) {
    const local = await this.local.increment(key);
    try {
      const client = this.client();
      if (!client) return local;
      const [totalHits, ttl] = await client.eval(`
        local n = redis.call('INCR', KEYS[1])
        if n == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
        return {n,redis.call('PTTL',KEYS[1])}
      `, { keys: [this.prefix + key], arguments: [String(this.windowMs)] });
      return { totalHits: Math.max(totalHits, local.totalHits), resetTime: new Date(Date.now() + ttl) };
    } catch {
      return local;
    }
  }

  async resetKey(key) {
    await this.local.resetKey(key);
    await this.client()?.del(this.prefix + key);
  }

  async decrement(key) {
    await this.local.decrement(key);
    await this.client()?.eval("if redis.call('EXISTS',KEYS[1]) == 1 then redis.call('DECR',KEYS[1]) end",
      { keys: [this.prefix + key] });
  }

  shutdown() { this.local.shutdown(); }
}

export const quotaStore = scope => process.env.REDIS_URL && process.env.NODE_ENV !== 'test'
  ? new QuotaStore(scope) : undefined;
