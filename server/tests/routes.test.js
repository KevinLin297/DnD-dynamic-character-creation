import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('API route families', () => {
  it('registers independent CRUD, location, generation, and image routes', () => {
    const routes = readFileSync(new URL('../routes.js', import.meta.url), 'utf8');
    for (const path of ['/players', '/npcs']) expect(routes).toContain(`registerInfoRoutes('${path}'`);
    for (const fragment of [
      "router.get(path, validate(contracts.none), handlers.list)",
      "router.post(path, validate(create), handlers.save)",
      "router.get(`${path}/:infoId`, validate(contracts.infoId), handlers.get)",
      "router.put(`${path}/:infoId`, validate(update), handlers.save)",
      "router.delete(`${path}/:infoId`, validate(contracts.infoId), handlers.remove)",
      "router.get(`${path}/:infoId/locations`, validate(contracts.infoId), handlers.locations)",
      "router.post(`${path}/:infoId/actions`, validate(contracts.playAction), handlers.action)",
      "router.post(`${path}/generation/background`, validate(background), handlers.background)",
      "router.post(`${path}/generation/stats`, validate(contracts.stats), handlers.stats)",
      "router.post(`${path}/images`, upload.single('image'), validate(contracts.image), validateImage, submit_image)",
    ]) {
      expect(routes).toContain(fragment);
    }
    expect(routes).not.toContain('/generation/appearance');
    expect(routes).toContain("router.get('/copy/items/:itemId', validate(contracts.itemCopy), get_copy_item)");
    expect(routes).toContain("router.get('/copy/locations/:ownerKind/:locationId', validate(contracts.locationCopy), get_copy_location)");
  });
});
