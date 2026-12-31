import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { fileURLToPath, URL } from 'node:url';
import type { Env } from '../api/src/env';
import { readFileSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import { drizzle } from 'drizzle-orm/d1';
import { eq } from 'drizzle-orm';
import { miniatures } from '../api/src/schema';

// Prueba de integración LOCAL: D1 y R2 emulados por Wrangler/Miniflare,
// sin Docker y sin tocar DEV/PROD. Estado efímero (persist: false).
const configPath = fileURLToPath(new URL('../api/wrangler.jsonc', import.meta.url));
const migrationSql = readFileSync(
  fileURLToPath(new URL('../api/migrations/0000_init.sql', import.meta.url)),
  'utf8',
);

let proxy: Awaited<ReturnType<typeof getPlatformProxy<Env>>>;

beforeAll(async () => {
  proxy = await getPlatformProxy<Env>({ configPath, persist: false });
});

afterAll(async () => {
  await proxy?.dispose();
});

describe('D1 local (consulta con Drizzle)', () => {
  it('aplica la migración y consulta filas insertadas', async () => {
    const db = drizzle(proxy.env.DB);
    await proxy.env.DB.prepare(migrationSql).run();

    const now = Math.floor(Date.now() / 1000);
    await db.insert(miniatures).values({
      id: 'ficticia-1',
      name: 'Paladín del Lago',
      game: 'Bretonia',
      status: 'en_curso',
      tone: 'Azul lago',
      color: '#3877ac',
      createdAt: now,
    });

    const rows = await db.select().from(miniatures).all();
    expect(rows.length).toBeGreaterThanOrEqual(1);

    const byId = await db
      .select()
      .from(miniatures)
      .where(eq(miniatures.id, 'ficticia-1'))
      .get();
    expect(byId?.name).toBe('Paladín del Lago');
    expect(byId?.color).toBe('#3877ac');
  });
});

describe('R2 local (lectura y escritura)', () => {
  it('escribe un objeto y lo lee de vuelta con su metadato', async () => {
    const key = 'demo/foto-ficticia.txt';
    const content = 'contenido ficticio de prueba';
    await proxy.env.IMAGES.put(key, content, {
      httpMetadata: { contentType: 'text/plain' },
    });

    const object = await proxy.env.IMAGES.get(key);
    expect(object).not.toBeNull();
    expect(object?.httpMetadata?.contentType).toBe('text/plain');
    expect(await object?.text()).toBe(content);
  });
});
