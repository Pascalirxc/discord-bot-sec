// src/commands/unmute.js
import { SlashCommandBuilder } from "discord.js";
import { removeMute, getMute } from "../utils/db.js";
import {
  ensurePermissions,
  getOrCreateMuteRole,
  logAction,
  createModEmbed,
} from "../utils/modHelper.js";

export default {
  data: new SlashCommandBuilder()
    .setName("unmute")
    .setDescription("Entmutet einen Nutzer")
    .addUserOption(o => o.setName("mitglied").setDescription("Zu entmutender Nutzer").setRequired(true)),

  async execute(interaction) {
    if (!(await ensurePermissions(interaction))) return;
    const target = interaction.options.getUser("mitglied");
    const muteInfo = getMute(interaction.guild.id, target.id);
    if (!muteInfo) {
      return interaction.reply({ content: "❌ Der Nutzer ist nicht gemutet.", ephemeral: true });
    }

    const muteRole = await getOrCreateMuteRole(interaction.guild);
    const member = await interaction.guild.members.fetch(target.id).catch(() => null);
    if (member) {
      await member.roles.remove(muteRole, "Unmute via Command");
    }
    removeMute(interaction.guild.id, target.id);

    const embed = createModEmbed({
      title: "🔈 Unmute",
      color: 0x00ff00,
      fields: [{ name: "Benutzer", value: `${target.tag} (${target.id})`, inline: true }],
      footer: { text: `Entmutet von ${interaction.user.tag}` },
    });
    await logAction(interaction.guild, embed);
    await interaction.reply({ content: `✅ ${target} wurde entmutet.`, ephemeral: true });
  },
};
