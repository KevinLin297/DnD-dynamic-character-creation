import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('API route families', () => {
  it('registers independent CRUD, location, generation, and image routes', () => {
    const routes = readFileSync(new URL('../routes.js', import.meta.url), 'utf8');
    for (const path of ['/players', '/npcs']) expect(routes).toContain(`registerInfoRoutes('${path}'`);
    for (const fragment of [
      "router.get(path, handlers.list)",
      "router.post(path, handlers.save)",
      "router.get(`${path}/:infoId`, handlers.get)",
      "router.put(`${path}/:infoId`, handlers.save)",
      "router.delete(`${path}/:infoId`, handlers.remove)",
      "router.get(`${path}/:infoId/locations`, handlers.locations)",
      "router.post(`${path}/generation/background`, handlers.background)",
      "router.post(`${path}/generation/stats`, handlers.stats)",
      "router.post(`${path}/generation/appearance`, handlers.appearance)",
      "router.post(`${path}/images`, upload.single('image'), submit_image)",
    ]) {
      expect(routes).toContain(fragment);
    }
  });
});
