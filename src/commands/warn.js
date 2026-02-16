// src/commands/warn.js
import { SlashCommandBuilder } from "discord.js";
import { addWarning, getWarningCount } from "../utils/db.js";
import {
  ensurePermissions,
  logAction,
  createModEmbed,
} from "../utils/modHelper.js";

export default {
  data: new SlashCommandBuilder()
    .setName("warn")
    .setDescription("Verwarnt einen Nutzer (Eskalation bei mehreren Verwarnungen)")
    .addUserOption(o => o.setName("mitglied").setDescription("Zu verwarnender Nutzer").setRequired(true))
    .addStringOption(o => o.setName("grund").setDescription("Grund der Verwarnung").setRequired(true)),

  async execute(interaction) {
    if (!(await ensurePermissions(interaction))) return;

    const target = interaction.options.getUser("mitglied");
    const reason = interaction.options.getString("grund");

    const count = addWarning(interaction.guild.id, target.id);
    const embed = createModEmbed({
      title: "⚠️ Verwarnung",
      color: 0xffd700,
      fields: [
        { name: "Benutzer", value: `${target.tag} (${target.id})`, inline: true },
        { name: "Grund", value: reason, inline: true },
        { name: "Warnungen", value: `${count}`, inline: true },
      ],
      footer: { text: `Verwarnt von ${interaction.user.tag}` },
    });

    await logAction(interaction.guild, embed);
    await interaction.reply({
      content: `✅ ${target} wurde verwarnt (insgesamt **${count}** Verwarnungen).`,
      ephemeral: true,
    });

    // Eskalation: 3 Warn → 30 min Mute, 5 Warn → 7‑Tage Ban
    if (count >= 5) {
      const banCmd = await import("./ban.js");
      await banCmd.default.execute(interaction, target, "7d", "5 Verwarnungen – automatischer Ban (7 Tage)");
    } else if (count >= 3) {
      const muteCmd = await import("./mute.js");
      await muteCmd.default.execute(interaction, target, "30m", "3 Verwarnungen – automatischer Mute (30 Min)");
    }
  },
};
