import { db } from './db';
import { getProfile, toggleSaved, updateProfile } from './store';
import { createBackup, parseBackup, restoreBackup } from './backup';

beforeEach(async () => {
  await Promise.all([db.kv.clear(), db.items.clear(), db.saved.clear()]);
});

describe('lokale Daten', () => {
  it('Profil hat Standardwerte und lässt sich ändern', async () => {
    expect((await getProfile()).seasonId).toBeNull();
    await updateProfile({ seasonId: 'warm-autumn', source: 'manual' });
    expect((await getProfile()).seasonId).toBe('warm-autumn');
  });

  it('Merken schaltet um', async () => {
    expect(await toggleSaved({ id: 'look:x', kind: 'look' })).toBe(true);
    expect(await toggleSaved({ id: 'look:x', kind: 'look' })).toBe(false);
  });

  it('Backup: exportieren, prüfen und wiederherstellen', async () => {
    await updateProfile({ seasonId: 'cool-winter', gender: 'men' });
    await db.items.put({ id: 'a', type: 'jeans', category: 'bottom', hex: '#2B3450', colorName: 'Navy', createdAt: 1 });
    await toggleSaved({ id: 'product:p1', kind: 'product' });
    const backup = JSON.parse(JSON.stringify(await createBackup()));
    await Promise.all([db.kv.clear(), db.items.clear(), db.saved.clear()]);
    const n = await restoreBackup(parseBackup(backup));
    expect(n).toBe(1);
    expect((await getProfile()).seasonId).toBe('cool-winter');
    expect(await db.saved.count()).toBe(1);
  });

  it('ungültige Backups werden abgelehnt', () => {
    expect(() => parseBackup({ app: 'anders' })).toThrow();
    expect(() => parseBackup({ app: 'farbtyp', version: 1, exportedAt: 'x', profile: {}, items: [], saved: [] })).toThrow();
  });
});
