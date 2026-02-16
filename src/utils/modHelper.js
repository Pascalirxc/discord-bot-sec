// src/utils/modHelper.js
import {
  PermissionsBitField,
  EmbedBuilder,
} from "discord.js";
import {
  addWarning,
  getWarningCount,
  resetWarnings,
  addMute,
  getMute,
  removeMute,
  addBan,
  getBan,
  removeBan,
  setSetting,
  getSetting,
} from "./db.js";

export const MOD_ABILITIES = [
  PermissionsBitField.Flags.KickMembers,
  PermissionsBitField.Flags.BanMembers,
  PermissionsBitField.Flags.ManageRoles,
  PermissionsBitField.Flags.ManageChannels,
];

// Prüft, ob der Aufrufer die notwendigen Permissions hat
export async function ensurePermissions(interaction) {
  const missing = MOD_ABILITIES.filter(p => !interaction.memberPermissions?.has(p));
  if (missing.length) {
    await interaction.reply({
      content: `❌ Dir fehlen Berechtigungen: ${missing.map(p => `\`${p}\``).join(", ")}`,
      ephemeral: true,
    });
    return false;
  }
  return true;
}

// Liefert (oder erstellt) die "Muted"-Rolle und setzt Kanal‑Überschreibungen
export async function getOrCreateMuteRole(guild) {
  let roleId = getSetting(guild.id, "mute_role");
  let role = roleId ? guild.roles.cache.get(roleId) : null;
  if (!role) {
    role = await guild.roles.create({
      name: "Muted",
      color: 0x808080,
      permissions: [], // keine Permissions
    });
    // Setze für jeden Channel die Overrides
    for (const channel of guild.channels.cache.values()) {
      await channel.permissionOverwrites.edit(role, {
        SendMessages: false,
        AddReactions: false,
        Speak: false,
        Connect: false,
      });
    }
    setSetting(guild.id, "mute_role", role.id);
  }
  return role;
}

// Fügt ein Embed in den Mod‑Log‑Channel ein (falls konfiguriert)
export async function logAction(guild, embed) {
  const channelId = getSetting(guild.id, "modlog_id");
  const channel = channelId ? guild.channels.cache.get(channelId) : null;
  if (channel) {
    await channel.send({ embeds: [embed] });
  }
}

// Ein Standard‑Embed‑Builder für Moderations‑Logs
export function createModEmbed({ title, color = 0xff0000, fields = [], footer = null }) {
  const embed = new EmbedBuilder()
    .setTitle(title)
    .setColor(color)
    .setTimestamp()
    .addFields(fields);
  if (footer) embed.setFooter(footer);
  return embed;
}

// Zeit‑String → Millisekunden (z. B. 10m, 2h, 1d)
export function parseDuration(str) {
  const match = str?.match(/^(\d+)(s|m|h|d)$/i);
  if (!match) return null;
  const value = Number(match[1]);
  const unit = match[2].toLowerCase();
  const ms = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  }[unit];
  return value * ms;
}
