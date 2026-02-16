// src/commands/adminpanel.js
import {
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  PermissionsBitField,
} from "discord.js";
import { ensurePermissions, } from "../utils/modHelper.js";
import { setSetting } from "../utils/db.js";

export default {
  data: new SlashCommandBuilder()
    .setName("adminpanel")
    .setDescription(
      "Öffnet ein interaktives Moderations‑Panel (Buttons & Dropdown)",
    ),

  async execute(interaction) {
    // Nur Nutzer mit Moderator‑Permissions dürfen das Panel öffnen
    if (
      !(await ensurePermissions(interaction))
    )
      return;

    // ---------- 1️⃣ Buttons (max 5 pro Action‑Row) ----------
    // Wir splitten die 6 Buttons auf **zwei** Reihen (5 + 1)
    const row1 = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("panel_mute")
        .setLabel("🔇 Mute")
        .setStyle(ButtonStyle.Primary),

      new ButtonBuilder()
        .setCustomId("panel_unmute")
        .setLabel("🔈 Unmute")
        .setStyle(ButtonStyle.Success),

      new ButtonBuilder()
        .setCustomId("panel_ban")
        .setLabel("⛔ Ban")
        .setStyle(ButtonStyle.Danger),

      new ButtonBuilder()
        .setCustomId("panel_unban")
        .setLabel("✅ Unban")
        .setStyle(ButtonStyle.Secondary),

      new ButtonBuilder()
        .setCustomId("panel_lock")
        .setLabel("🔒 Lock")
        .setStyle(ButtonStyle.Danger),
    );

    const row2 = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("panel_unlock")
        .setLabel("🔓 Unlock")
        .setStyle(ButtonStyle.Success),
    );

    // ---------- 2️⃣ Channel‑Select‑Menu ----------
    const channelSelect = new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId("panel_select_channel")
        .setPlaceholder("Wähle einen Text‑Channel")
        .addOptions(
          interaction.guild.channels.cache
            .filter((c) => c.type === 0) // 0 = GUILD_TEXT
            .map((c) => ({
              label: `#${c.name}`,
              value: c.id,
              description: `ID: ${c.id}`,
            })),
        ),
    );

    // ---------- 3️⃣ Mod‑Log‑Channel‑Select ----------
    const modlogSelect = new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId("panel_set_modlog")
        .setPlaceholder("Setze Mod‑Log‑Channel")
        .addOptions(
          interaction.guild.channels.cache
            .filter((c) => c.type === 0)
            .map((c) => ({
              label: `#${c.name}`,
              value: c.id,
              description: `Setze als Mod‑Log`,
            })),
        ),
    );

    // ---------- 4️⃣ Antwort (ephemeral) ----------
    // "ephemeral: true" ist veraltet → jetzt Flags verwenden.
    // 64 ist der numerische Wert von InteractionResponseFlags.Ephemeral.
    await interaction.reply({
      content:
        "**🔧 Admin‑Panel** – wähle eine Aktion per Button oder wähle einen Channel per Dropdown.",
      components: [row1, row2, channelSelect, modlogSelect],
      flags: 64, // entspricht InteractionResponseFlags.Ephemeral
    });
  },
};
