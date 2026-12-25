import { sqliteTable, integer, text, index, primaryKey } from 'drizzle-orm/sqlite-core'

export const rooms = sqliteTable(
  'rooms',
  {
    id: text().primaryKey(),
    kind: text().notNull(),
    title: text().notNull(),
    admin: text().notNull(),
    invite: text().notNull(),
    config: text().notNull(),
    created: integer().notNull(),
    expires: integer().notNull(),
    closed: integer().notNull().default(0),
  },
  (t) => [index('rooms_expires').on(t.expires)],
)

export const items = sqliteTable(
  'items',
  {
    room: text()
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    id: text().notNull(),
    actor: text().notNull(),
    data: text().notNull(),
    bytes: integer().notNull().default(0),
    blob: text(),
    posted: integer().notNull(),
  },
  (t) => [primaryKey({ columns: [t.room, t.id] }), index('items_actor').on(t.room, t.actor)],
)

export const feedback = sqliteTable(
  'feedback',
  {
    id: text().primaryKey(),
    tool: text().notNull(),
    category: text().notNull(),
    message: text().notNull(),
    created: integer().notNull(),
  },
  (t) => [index('feedback_created').on(t.created)],
)

export const limits = sqliteTable(
  'limits',
  {
    id: text().primaryKey(),
    units: integer().notNull(),
    until: integer().notNull(),
  },
  (t) => [index('limits_until').on(t.until)],
)
