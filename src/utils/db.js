// src/utils/db.js
import Database from "better-sqlite3";
import { resolve } from "node:path";

const db = new Database(resolve(process.cwd(), "data.sqlite"));

// ---------------------------
// Tabellen anlegen (nur beim ersten Start)
// ---------------------------
db.exec(`
  CREATE TABLE IF NOT EXISTS warnings (
    guild_id TEXT,
    user_id  TEXT,
    count    INTEGER DEFAULT 0,
    last_warn INTEGER
  );

  CREATE TABLE IF NOT EXISTS mutes (
    guild_id   TEXT,
    user_id    TEXT,
    expires_at INTEGER,
    reason     TEXT
  );

  CREATE TABLE IF NOT EXISTS bans (
    guild_id   TEXT,
    user_id    TEXT,
    expires_at INTEGER,
    reason     TEXT
  );

  CREATE TABLE IF NOT EXISTS settings (
    guild_id       TEXT PRIMARY KEY,
    modlog_id      TEXT,
    mute_role      TEXT,
    raid_threshold INTEGER DEFAULT 5,
    raid_interval  INTEGER DEFAULT 10
  );
`);

/* ---------- WARN ---------- */
export function addWarning(guildId, userId) {
  const row = db.prepare(`
    SELECT count FROM warnings WHERE guild_id = ? AND user_id = ?
  `).get(guildId, userId);
  if (row) {
    const newCount = row.count + 1;
    db.prepare(`
      UPDATE warnings SET count = ?, last_warn = ?
      WHERE guild_id = ? AND user_id = ?
    `).run(newCount, Date.now(), guildId, userId);
    return newCount;
  } else {
    db.prepare(`
      INSERT INTO warnings(guild_id, user_id, count, last_warn)
      VALUES(?, ?, 1, ?)
    `).run(guildId, userId, Date.now());
    return 1;
  }
}
export function getWarningCount(guildId, userId) {
  const row = db.prepare(`SELECT count FROM warnings WHERE guild_id = ? AND user_id = ?`).get(guildId, userId);
  return row?.count ?? 0;
}
export function resetWarnings(guildId, userId) {
  db.prepare(`DELETE FROM warnings WHERE guild_id = ? AND user_id = ?`).run(guildId, userId);
}

/* ---------- MUTE ---------- */
export function addMute(guildId, userId, expiresAt, reason) {
  db.prepare(`
    INSERT OR REPLACE INTO mutes(guild_id, user_id, expires_at, reason)
    VALUES(?, ?, ?, ?)
  `).run(guildId, userId, expiresAt, reason);
}
export function getMute(guildId, userId) {
  return db.prepare(`SELECT * FROM mutes WHERE guild_id = ? AND user_id = ?`).get(guildId, userId);
}
export function removeMute(guildId, userId) {
  db.prepare(`DELETE FROM mutes WHERE guild_id = ? AND user_id = ?`).run(guildId, userId);
}

/* ---------- BAN ---------- */
export function addBan(guildId, userId, expiresAt, reason) {
  db.prepare(`
    INSERT OR REPLACE INTO bans(guild_id, user_id, expires_at, reason)
    VALUES(?, ?, ?, ?)
  `).run(guildId, userId, expiresAt, reason);
}
export function getBan(guildId, userId) {
  return db.prepare(`SELECT * FROM bans WHERE guild_id = ? AND user_id = ?`).get(guildId, userId);
}
export function removeBan(guildId, userId) {
  db.prepare(`DELETE FROM bans WHERE guild_id = ? AND user_id = ?`).run(guildId, userId);
}

/* ---------- SETTINGS ---------- */
export function setSetting(guildId, key, value) {
  const exists = db.prepare(`SELECT guild_id FROM settings WHERE guild_id = ?`).get(guildId);
  if (exists) {
    db.prepare(`UPDATE settings SET ${key} = ? WHERE guild_id = ?`).run(value, guildId);
  } else {
    db.prepare(`INSERT INTO settings(guild_id, ${key}) VALUES(?, ?)`).run(guildId, value);
  }
}
export function getSetting(guildId, key) {
  const row = db.prepare(`SELECT ${key} FROM settings WHERE guild_id = ?`).get(guildId);
  return row?.[key] ?? null;
}

/* ---------- CLEANUP ---------- */
export function cleanupExpired() {
  const now = Date.now();

  // Mutes entfernen (nur DB‑Eintrag – Unmute erfolgt im Task)
  db.prepare(`DELETE FROM mutes WHERE expires_at <= ?`).run(now);
  // Temporäre Bans entfernen (nur DB‑Eintrag – Unban erfolgt im Task)
  db.prepare(`DELETE FROM bans WHERE expires_at <= ?`).run(now);
}

/* Exportiere die Instanz für externe Nutzung (z. B. im Index‑File) */
export default db;
