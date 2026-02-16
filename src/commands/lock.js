// src/commands/lock.js
import { SlashCommandBuilder, ChannelType } from "discord.js";
import {
  ensurePermissions,
  logAction,
  createModEmbed,
} from "../utils/modHelper.js";

export default {
  data: new SlashCommandBuilder()
    .setName("lock")
    .setDescription("Channel sperren / entsperren")
    .addChannelOption(o => o
      .setName("channel")
      .setDescription("Text‑Channel")
      .addChannelTypes(ChannelType.GuildText)
      .setRequired(true))
    .addBooleanOption(o => o
      .setName("locked")
      .setDescription("true = sperren, false = entsperren")
      .setRequired(true)),

  async execute(interaction) {
    if (!(await ensurePermissions(interaction))) return;
    const channel = interaction.options.getChannel("channel");
    const lock = interaction.options.getBoolean("locked");

    await channel.permissionOverwrites.edit(
      interaction.guild.roles.everyone,
      { SendMessages: !lock }
    );

    const embed = createModEmbed({
      title: lock ? "🔒 Kanal gesperrt" : "🔓 Kanal entsperrt",
      color: lock ? 0xff0000 : 0x00ff00,
      fields: [{ name: "Kanal", value: `${channel.name}`, inline: true }],
      footer: { text: `Von ${interaction.user.tag}` },
    });
    await logAction(interaction.guild, embed);
    await interaction.reply({ content: `✅ Kanal ${channel} wurde ${lock ? "gesperrt" : "entsperrt"}.`, ephemeral: true });
  },
};
