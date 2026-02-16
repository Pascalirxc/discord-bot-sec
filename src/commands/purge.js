// src/commands/purge.js
import { SlashCommandBuilder } from "discord.js";
import {
  ensurePermissions,
  logAction,
  createModEmbed,
} from "../utils/modHelper.js";

export default {
  data: new SlashCommandBuilder()
    .setName("purge")
    .setDescription("Löscht bis zu 100 Nachrichten im aktuellen Kanal")
    .addIntegerOption(o => o
      .setName("anzahl")
      .setDescription("Anzahl (1‑100)")
      .setRequired(true)
      .setMinValue(1)
      .setMaxValue(100)),

  async execute(interaction) {
    if (!(await ensurePermissions(interaction))) return;
    const amount = interaction.options.getInteger("anzahl");
    const channel = interaction.channel;

    const deleted = await channel.bulkDelete(amount, true).catch(() => null);
    if (!deleted) {
      return interaction.reply({ content: "❌ Keine Nachrichten gelöscht (evtl. zu alt).", ephemeral: true });
    }

    const embed = createModEmbed({
      title: "🧹 Nachrichten gelöscht",
      color: 0x00ae86,
      fields: [{ name: "Anzahl", value: `${deleted.size}`, inline: true }],
      footer: { text: `Gelöscht von ${interaction.user.tag}` },
    });
    await logAction(interaction.guild, embed);
    await interaction.reply({ content: `✅ ${deleted.size} Nachrichten gelöscht.`, ephemeral: true });
  },
};
