// src/commands/modlog.js
import { SlashCommandBuilder, PermissionsBitField } from "discord.js";
import { ensurePermissions } from "../utils/modHelper.js";
import { setSetting } from "../utils/db.js";

export default {
  data: new SlashCommandBuilder()
    .setName("modlog")
    .setDescription("Konfiguriere den Mod‑Log‑Channel")
    .addSubcommand(sc => sc
      .setName("set")
      .setDescription("Setzt den Mod‑Log‑Channel")
      .addChannelOption(o => o
        .setName("channel")
        .setDescription("Kanal für Moderations‑Logs")
        .addChannelTypes(0) // Text‑Channel
        .setRequired(true))),

  async execute(interaction) {
    if (!(await ensurePermissions(interaction))) return;
    const sub = interaction.options.getSubcommand();
    if (sub === "set") {
      const channel = interaction.options.getChannel("channel");
      setSetting(interaction.guild.id, "modlog_id", channel.id);
      await interaction.reply({ content: `✅ Mod‑Log‑Channel wurde auf ${channel} gesetzt.`, ephemeral: true });
    }
  },
};
