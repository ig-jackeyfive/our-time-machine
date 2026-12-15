import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

export function openDatabase(dir: string) {
  mkdirSync(join(dir, 'media'), { recursive: true })
  mkdirSync(join(dir, 'avatars'), { recursive: true })
  const db = new DatabaseSync(join(dir, 'archive.sqlite'))
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA foreign_keys=ON;
    PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, openid TEXT UNIQUE NOT NULL, name TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS rooms(id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS members(user_id TEXT PRIMARY KEY REFERENCES users(id), room_id TEXT NOT NULL REFERENCES rooms(id));
    CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS invites(hash TEXT PRIMARY KEY, room_id TEXT NOT NULL REFERENCES rooms(id), expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS posts(seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT UNIQUE NOT NULL, room_id TEXT NOT NULL REFERENCES rooms(id), user_id TEXT NOT NULL REFERENCES users(id), content TEXT NOT NULL, happened_on TEXT NOT NULL, created_at TEXT NOT NULL, deleted_at TEXT, client_id TEXT NOT NULL, UNIQUE(user_id, client_id));
    CREATE TABLE IF NOT EXISTS media(id TEXT PRIMARY KEY, room_id TEXT NOT NULL REFERENCES rooms(id), user_id TEXT NOT NULL REFERENCES users(id), post_id TEXT REFERENCES posts(id), position INTEGER NOT NULL DEFAULT 0, width INTEGER NOT NULL, height INTEGER NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS comments(seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT UNIQUE NOT NULL, post_id TEXT NOT NULL REFERENCES posts(id), user_id TEXT NOT NULL REFERENCES users(id), content TEXT NOT NULL, created_at TEXT NOT NULL, client_id TEXT NOT NULL, UNIQUE(user_id, client_id));
    CREATE TABLE IF NOT EXISTS likes(post_id TEXT NOT NULL REFERENCES posts(id), user_id TEXT NOT NULL REFERENCES users(id), PRIMARY KEY(post_id,user_id));
    CREATE INDEX IF NOT EXISTS posts_room_seq ON posts(room_id, seq DESC);
    CREATE INDEX IF NOT EXISTS media_post ON media(post_id, position);
    CREATE INDEX IF NOT EXISTS comments_post ON comments(post_id, seq);
  `)
  // Older uploads remain JPEG derivatives; never relabel them as preserved originals.
  db.exec('BEGIN IMMEDIATE')
  try {
    const columns = new Set(db.prepare('PRAGMA table_info(media)').all().map(column => column.name))
    if (!columns.has('original_preserved')) db.exec('ALTER TABLE media ADD COLUMN original_preserved INTEGER NOT NULL DEFAULT 0')
    if (!columns.has('mime_type')) db.exec("ALTER TABLE media ADD COLUMN mime_type TEXT NOT NULL DEFAULT 'image/jpeg'")
    if (!columns.has('original_ext')) db.exec("ALTER TABLE media ADD COLUMN original_ext TEXT NOT NULL DEFAULT 'jpg'")
    if (!columns.has('byte_size')) db.exec('ALTER TABLE media ADD COLUMN byte_size INTEGER')
    if (!columns.has('removed_at')) db.exec('ALTER TABLE media ADD COLUMN removed_at TEXT')
    const userColumns = new Set(db.prepare('PRAGMA table_info(users)').all().map(column => column.name))
    if (!userColumns.has('avatar_id')) db.exec('ALTER TABLE users ADD COLUMN avatar_id TEXT')
    const postColumns = new Set(db.prepare('PRAGMA table_info(posts)').all().map(column => column.name))
    if (!postColumns.has('location_name')) db.exec('ALTER TABLE posts ADD COLUMN location_name TEXT')
    if (!postColumns.has('location_address')) db.exec('ALTER TABLE posts ADD COLUMN location_address TEXT')
    db.exec('PRAGMA user_version=5; COMMIT')
  } catch (error) { db.exec('ROLLBACK'); db.close(); throw error }
  return db
}
