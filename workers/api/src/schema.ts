import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';

export type Estado = 'en_curso' | 'terminado';

// Esquema Drizzle para D1. Datos ficticios en todo momento.
export const miniatures = sqliteTable('miniatures', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  game: text('game').notNull(),
  status: text('status').notNull(),
  tone: text('tone').notNull(),
  color: text('color').notNull(),
  createdAt: integer('created_at').notNull(),
});
