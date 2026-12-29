import { expect, it, vi } from 'vitest';
import { QuotaStore } from '../services/quotaStore.js';

it('shares counters across replicas, separates scopes and retains a local limit during outages',async () => {
  const counts = new Map();
  const client = { eval: vi.fn(async (_, {keys:[key]}) => {
    counts.set(key,(counts.get(key) ?? 0)+1);
    return [counts.get(key),60000];
  }) };
  const stores = ['account','account','upload'].map(scope => new QuotaStore(scope, () => client));
  for (const store of stores) store.init({windowMs:60000});
  try {
    for (const [i,n] of [[0,1],[1,2],[2,1]]) expect((await stores[i].increment('abc')).totalHits).toBe(n);
    expect((await stores[1].increment('other')).totalHits).toBe(1);
    client.eval.mockRejectedValueOnce(new Error('offline'));
    expect((await stores[0].increment('abc')).totalHits).toBe(2);
  } finally {
    for (const store of stores) store.shutdown();
  }
});
