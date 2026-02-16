// src/commands/mute.js
import { SlashCommandBuilder } from "discord.js";
import { addMute, getMute, removeMute } from "../utils/db.js";
import {
  ensurePermissions,
  getOrCreateMuteRole,
  logAction,
  createModEmbed,
  parseDuration,
} from "../utils/modHelper.js";

export default {
  data: new SlashCommandBuilder()
    .setName("mute")
    .setDescription("Temporärer Mute für einen Nutzer")
    .addUserOption(o => o.setName("mitglied").setDescription("Zu mutender Nutzer").setRequired(true))
    .addStringOption(o => o.setName("dauer").setDescription("Dauer (z. B. 10m, 2h, 1d)").setRequired(true))
    .addStringOption(o => o.setName("grund").setDescription("Grund des Mutes").setRequired(false)),

  async execute(interaction, targetUser = null, durationStr = null, reason = null) {
    // erlaubte Aufrufvarianten:  (1) Slash-Command, (2) Aufruf von Warn/Eskalation
    if (!targetUser) targetUser = interaction.options.getUser("mitglied");
    if (!durationStr) durationStr = interaction.options.getString("dauer");
    if (!reason) reason = interaction.options.getString("grund") ?? "Kein Grund angegeben";

    if (!(await ensurePermissions(interaction))) return;

    const ms = parseDuration(durationStr);
    if (!ms) {
      return interaction.reply({ content: "❌ Ungültige Dauer (z. B. `10m`, `2h`, `1d`).", ephemeral: true });
    }

    const expiresAt = Date.now() + ms;
    const muteRole = await getOrCreateMuteRole(interaction.guild);
    const member = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
    if (!member) {
      return interaction.reply({ content: "❌ Nutzer nicht im Server gefunden.", ephemeral: true });
    }

    await member.roles.add(muteRole, `Mute: ${reason}`);

    // DB‑Eintrag
    addMute(interaction.guild.id, targetUser.id, expiresAt, reason);

    const embed = createModEmbed({
      title: "🔇 Mute",
      color: 0x808080,
      fields: [
        { name: "Benutzer", value: `${targetUser.tag} (${targetUser.id})`, inline: true },
        { name: "Dauer", value: durationStr, inline: true },
        { name: "Grund", value: reason, inline: true },
      ],
      footer: { text: `Gemutet von ${interaction.user.tag}` },
    });
    await logAction(interaction.guild, embed);
    await interaction.reply({
      content: `✅ ${targetUser} wurde für **${durationStr}** gemutet.`,
      ephemeral: true,
    });
  },
};
