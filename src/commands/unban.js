// src/commands/unban.js
import { SlashCommandBuilder } from "discord.js";
import { removeBan, getBan } from "../utils/db.js";
import {
  ensurePermissions,
  logAction,
  createModEmbed,
} from "../utils/modHelper.js";

export default {
  data: new SlashCommandBuilder()
    .setName("unban")
    .setDescription("Entbannt einen Nutzer per ID")
    .addStringOption(o => o.setName("userid").setDescription("Discord‑User‑ID").setRequired(true)),

  async execute(interaction) {
    if (!(await ensurePermissions(interaction))) return;
    const userId = interaction.options.getString("userid");

    // Versuche, im Guild‑Kontext zu entbannen
    try {
      await interaction.guild.bans.remove(userId, "Unban via Command");
    } catch (e) {
      console.error(e);
      // Fortfahren – evtl. war der User nicht gebannt
    }

    // DB‑Eintrag entfernen
    removeBan(interaction.guild.id, userId);

    const embed = createModEmbed({
      title: "✅ Unban",
      color: 0x00ff00,
      fields: [{ name: "User‑ID", value: userId, inline: true }],
      footer: { text: `Entbannt von ${interaction.user.tag}` },
    });
    await logAction(interaction.guild, embed);
    await interaction.reply({ content: `✅ Nutzer **${userId}** wurde entbannt.`, ephemeral: true });
  },
};
