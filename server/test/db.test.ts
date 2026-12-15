import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { openDatabase } from '../src/db.js'

test('v1 archives upgrade idempotently while preserving existing photos and posts', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'time-machine-migration-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const legacy = new DatabaseSync(join(dir, 'archive.sqlite'))
  legacy.exec(`
    CREATE TABLE users(id TEXT PRIMARY KEY, openid TEXT UNIQUE NOT NULL, name TEXT NOT NULL, created_at TEXT NOT NULL);
    INSERT INTO users VALUES('existing-user','existing-openid','原来的昵称','2026-11-09');
    CREATE TABLE posts(seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT UNIQUE NOT NULL,
      room_id TEXT NOT NULL, user_id TEXT NOT NULL, content TEXT NOT NULL,
      happened_on TEXT NOT NULL, created_at TEXT NOT NULL, deleted_at TEXT,
      client_id TEXT NOT NULL, UNIQUE(user_id, client_id));
    INSERT INTO posts(id,room_id,user_id,content,happened_on,created_at,client_id)
      VALUES('old-post','room','existing-user','旧动态','2026-11-09','2026-11-09','old-request');
    CREATE TABLE media(id TEXT PRIMARY KEY, room_id TEXT NOT NULL, user_id TEXT NOT NULL,
      post_id TEXT, position INTEGER NOT NULL DEFAULT 0, width INTEGER NOT NULL,
      height INTEGER NOT NULL, created_at TEXT NOT NULL);
    INSERT INTO media VALUES('old-photo','room','user',NULL,0,1200,800,'2026-11-09');
    PRAGMA user_version=1;
  `)
  legacy.close()
  for (let i = 0; i < 2; i++) {
    const db = openDatabase(dir)
    try {
      const old = db.prepare('SELECT * FROM media WHERE id=?').get('old-photo')!
      assert.equal(old.width,1200)
      assert.equal(old.original_preserved,0)
      assert.equal(old.mime_type,'image/jpeg')
      assert.equal(old.original_ext,'jpg')
      assert.equal(old.byte_size,null)
      assert.equal(old.removed_at,null)
      assert.equal(db.prepare('PRAGMA user_version').get()!.user_version,5)
      const post = db.prepare('SELECT * FROM posts WHERE id=?').get('old-post')!
      assert.equal(post.content,'旧动态')
      assert.equal(post.location_name,null)
      assert.equal(post.location_address,null)
      const user = db.prepare('SELECT * FROM users WHERE id=?').get('existing-user')!
      assert.equal(user.name,'原来的昵称')
      assert.equal(user.avatar_id,null)
    } finally { db.close() }
  }
})
