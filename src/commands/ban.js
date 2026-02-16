// src/commands/ban.js
import { SlashCommandBuilder } from "discord.js";
import { addBan, getBan, removeBan } from "../utils/db.js";
import {
  ensurePermissions,
  logAction,
  createModEmbed,
  parseDuration,
} from "../utils/modHelper.js";

export default {
  data: new SlashCommandBuilder()
    .setName("ban")
    .setDescription("Temporärer oder permanenter Ban")
    .addUserOption(o => o.setName("mitglied").setDescription("Zu bannender Nutzer").setRequired(true))
    .addStringOption(o => o.setName("dauer").setDescription("Dauer (z. B. 7d). Ohne Angabe permanent.").setRequired(false))
    .addStringOption(o => o.setName("grund").setDescription("Grund des Bans").setRequired(false)),

  async execute(interaction, targetUser = null, durationStr = null, reason = null) {
    if (!targetUser) targetUser = interaction.options.getUser("mitglied");
    if (!durationStr) durationStr = interaction.options.getString("dauer");
    if (!reason) reason = interaction.options.getString("grund") ?? "Kein Grund angegeben";

    if (!(await ensurePermissions(interaction))) return;

    const member = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
    if (!member) {
      return interaction.reply({ content: "❌ Nutzer nicht im Server.", ephemeral: true });
    }

    // Ban ausführen
    await member.ban({ reason });

    // Optional temporärer Ban
    let expiresAt = null;
    if (durationStr) {
      const ms = parseDuration(durationStr);
      if (!ms) {
        return interaction.reply({ content: "❌ Ungültige Dauer.", ephemeral: true });
      }
      expiresAt = Date.now() + ms;
      addBan(interaction.guild.id, targetUser.id, expiresAt, reason);
    }

    const embed = createModEmbed({
      title: "⛔ Ban",
      color: 0xff0000,
      fields: [
        { name: "Benutzer", value: `${targetUser.tag} (${targetUser.id})`, inline: true },
        { name: "Dauer", value: durationStr ?? "Permanent", inline: true },
        { name: "Grund", value: reason, inline: true },
      ],
      footer: { text: `Gebannt von ${interaction.user.tag}` },
    });
    await logAction(interaction.guild, embed);
    await interaction.reply({
      content: `✅ ${targetUser} wurde${durationStr ? ` für **${durationStr}**` : ""} gebannt.`,
      ephemeral: true,
    });
  },
};
