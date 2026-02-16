// src/commands/info.js
import { SlashCommandBuilder, EmbedBuilder } from "discord.js";

export default {
  data: new SlashCommandBuilder()
    .setName("info")
    .setDescription("Zeigt Info über den Bot und den Server"),

  async execute(interaction) {
    const embed = new EmbedBuilder()
      .setTitle("🤖 Bot‑Info")
      .addFields(
        { name: "Bot‑Tag", value: interaction.client.user.tag, inline: true },
        { name: "Server",   value: interaction.guild.name,       inline: true },
        { name: "Mitglieder", value: `${interaction.guild.memberCount}`, inline: true }
      )
      .setTimestamp()
      .setColor(0x00AE86);
    await interaction.reply({ embeds: [embed] });
  },
};
