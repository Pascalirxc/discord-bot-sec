// src/tasks/unmuteTask.js
import { Client } from "discord.js";
import { getMute, removeMute } from "../utils/db.js";
import { getOrCreateMuteRole, logAction, createModEmbed } from "../utils/modHelper.js";

export async function startUnmuteTask(client) {
  const intervalMs = 5 * 60 * 1000; // 5 Minuten
  setInterval(async () => {
    const now = Date.now();

    // Alle Mutes holen, die abgelaufen sind
    const expired = client.guilds.cache.reduce((arr, guild) => {
      const rows = client
        .db
        ?.prepare(`SELECT * FROM mutes WHERE guild_id = ? AND expires_at <= ?`)
        .all(guild.id, now);
      if (rows?.length) arr.push(...rows.map(r => ({ guild, ...r })));
      return arr;
    }, []);

    for (const muteInfo of expired) {
      const { guild, user_id } = muteInfo;
      try {
        const member = await guild.members.fetch(user_id);
        const muteRole = await getOrCreateMuteRole(guild);
        await member.roles.remove(muteRole, "Mute abgelaufen");
        removeMute(guild.id, user_id);

        const embed = createModEmbed({
          title: "🔈 Unmute (automatisch)",
          color: 0x00ff00,
          fields: [{ name: "Benutzer", value: `${member.user.tag} (${member.id})`, inline: true }],
          footer: { text: "Mute abgelaufen" },
        });
        await logAction(guild, embed);
      } catch (e) {
        console.error("⚠️  Fehler beim automatischen Unmute:", e);
      }
    }
  }, intervalMs);
}
