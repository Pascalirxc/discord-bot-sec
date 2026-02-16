// src/tasks/unbanTask.js
import { logAction, createModEmbed } from "../utils/modHelper.js";

export async function startUnbanTask(client) {
  const intervalMs = 5 * 60 * 1000; // 5 Minuten
  setInterval(async () => {
    const now = Date.now();

    const expired = client.guilds.cache.reduce((arr, guild) => {
      const rows = client
        .db
        ?.prepare(`SELECT * FROM bans WHERE guild_id = ? AND expires_at <= ?`)
        .all(guild.id, now);
      if (rows?.length) arr.push(...rows.map(r => ({ guild, ...r })));
      return arr;
    }, []);

    for (const banInfo of expired) {
      const { guild, user_id } = banInfo;
      try {
        await guild.bans.remove(user_id, "Ban abgelaufen");
        // DB‑Eintrag entfernen
        client.db.prepare(`DELETE FROM bans WHERE guild_id = ? AND user_id = ?`).run(guild.id, user_id);

        const embed = createModEmbed({
          title: "✅ Unban (automatisch)",
          color: 0x00ff00,
          fields: [{ name: "Benutzer-ID", value: user_id, inline: true }],
          footer: { text: "Ban abgelaufen" },
        });
        await logAction(guild, embed);
      } catch (e) {
        console.error("⚠️  Fehler beim automatischen Unban:", e);
      }
    }
  }, intervalMs);
}
