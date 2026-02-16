// src/index.js
import "dotenv/config";
import {
  Client,
  GatewayIntentBits,
  Collection,
  PermissionsBitField,
} from "discord.js";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import db from "./utils/db.js";
import {
  ensurePermissions,
  logAction,
  createModEmbed,
  getOrCreateMuteRole,
  // Settings‑Funktionen kommen jetzt aus db.js
} from "./utils/modHelper.js";
import { getSetting, setSetting } from "./utils/db.js"; // ← korrekt importiert

// ---------------------------------------------------------------------
// 1️⃣  Bot‑Instanz & Intents
// ---------------------------------------------------------------------
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
  ],
});

// Hänge die DB‑Instanz an den Client (damit Tasks sie leicht erreichen)
client.db = db;

// ---------------------------------------------------------------------
// 2️⃣  Command‑Collection (dynamisches Laden)
// ---------------------------------------------------------------------
client.commands = new Collection();
const commandsPath = join(dirname(fileURLToPath(import.meta.url)), "commands");
for (const file of readdirSync(commandsPath).filter((f) => f.endsWith(".js"))) {
  const { default: command } = await import(`file://${join(commandsPath, file)}`);
  client.commands.set(command.data.name, command);
}

// ---------------------------------------------------------------------
// 3️⃣  Ready‑Event – startet Hintergrund‑Tasks
// ---------------------------------------------------------------------
client.once("clientReady", async () => {
  console.log(`✅ ${client.user.tag} ist online!`);

  // ---------- Auto‑Unmute (alle 5 min) ----------
  setInterval(async () => {
    const now = Date.now();
    for (const guild of client.guilds.cache.values()) {
      const rows = client.db
        .prepare(
          `SELECT * FROM mutes WHERE guild_id = ? AND expires_at <= ?`,
        )
        .all(guild.id, now);
      for (const row of rows) {
        try {
          const member = await guild.members.fetch(row.user_id).catch(() => null);
          const muteRole = await getOrCreateMuteRole(guild);
          if (member) await member.roles.remove(muteRole, "Mute abgelaufen");
          client.db
            .prepare(`DELETE FROM mutes WHERE guild_id = ? AND user_id = ?`)
            .run(guild.id, row.user_id);

          const embed = createModEmbed({
            title: "🔈 Unmute (automatisch)",
            color: 0x00ff00,
            fields: [
              {
                name: "Benutzer",
                value: `${member?.user.tag ?? row.user_id}`,
                inline: true,
              },
            ],
            footer: { text: "Mute abgelaufen" },
          });
          await logAction(guild, embed);
        } catch (e) {
          console.error("❗ Fehler beim automatischen Unmute:", e);
        }
      }
    }
  }, 5 * 60 * 1000); // 5 min

  // ---------- Auto‑Unban (alle 5 min) ----------
  setInterval(async () => {
    const now = Date.now();
    for (const guild of client.guilds.cache.values()) {
      const rows = client.db
        .prepare(
          `SELECT * FROM bans WHERE guild_id = ? AND expires_at <= ?`,
        )
        .all(guild.id, now);
      for (const row of rows) {
        try {
          await guild.bans.remove(row.user_id, "Ban abgelaufen");
        } catch (_) {
          // ignore if already unbanned
        }
        client.db
          .prepare(`DELETE FROM bans WHERE guild_id = ? AND user_id = ?`)
          .run(guild.id, row.user_id);

        const embed = createModEmbed({
          title: "✅ Unban (automatisch)",
          color: 0x00ff00,
          fields: [{ name: "User‑ID", value: row.user_id, inline: true }],
          footer: { text: "Ban abgelaufen" },
        });
        await logAction(guild, embed);
      }
    }
  }, 5 * 60 * 1000);
});

// ---------------------------------------------------------------------
// 4️⃣  Spam / Link‑Filter (messageCreate)
// ---------------------------------------------------------------------
const spamPatterns = [
  /discord\.gg\/[^\s]+/i, // Invite‑Links
  /https?:\/\/[^\s]+/i,   // generische Links
  /(free|cheap|nitro).{0,20}gift/i, // Scam‑Begriffe
];

client.on("messageCreate", async (message) => {
  if (message.author.bot) return;

  // ---- Spam‑Check ----
  if (spamPatterns.some((r) => r.test(message.content))) {
    await message.delete().catch(() => {});
    // Verwarnung vermerken
    const { addWarning } = await import("./utils/db.js");
    const count = addWarning(message.guild.id, message.author.id);

    const embed = createModEmbed({
      title: "🚫 Spam‑Entfernung",
      color: 0xff4500,
      fields: [
        {
          name: "Benutzer",
          value: `${message.author.tag} (${message.author.id})`,
          inline: true,
        },
        {
          name: "Nachricht",
          value: `"${message.content.slice(0, 100)}"`,
          inline: true,
        },
        { name: "Warnungen", value: `${count}`, inline: true },
      ],
      footer: { text: "Nachricht gelöscht" },
    });
    await logAction(message.guild, embed);

    // Auto‑Mute bei 3 Warns
    if (count >= 3) {
      const muteCmd = await import("./commands/mute.js");
      // Wir simulieren ein Interaction‑Objekt, damit die Command‑Logik weiterverwendet werden kann
      await muteCmd.default.execute(
        {
          guild: message.guild,
          options: {
            getUser: () => message.author,
            getString: (name) => (name === "dauer" ? "30m" : "Mehrfacher Spam"),
          },
          memberPermissions: { has: () => true },
          reply: async ({ content }) => console.log("[Auto‑Mute] ", content),
          user: message.author,
        },
        null,
        null,
        null,
      );
    }
    return;
  }
});

// ---------------------------------------------------------------------
// 5️⃣  Anti‑Raid – Member‑Join
// ---------------------------------------------------------------------
const recentJoins = new Map(); // guildId → [timestamp]

client.on("guildMemberAdd", async (member) => {
  const guildId = member.guild.id;
  const now = Date.now();

  const threshold = getSetting(guildId, "raid_threshold") ?? 5;
  const intervalSec = getSetting(guildId, "raid_interval") ?? 10;
  const intervalMs = intervalSec * 1000;

  const timestamps = recentJoins.get(guildId) ?? [];
  timestamps.push(now);
  const fresh = timestamps.filter((t) => now - t <= intervalMs);
  recentJoins.set(guildId, fresh);

  // ----- zu viele Joins in kurzer Zeit -> Channel‑Lock -----
  if (fresh.length >= threshold) {
    const channel = member.guild.systemChannel;
    if (channel?.isTextBased()) {
      await channel.permissionOverwrites.edit(
        member.guild.roles.everyone,
        { SendMessages: false },
      );

      const embed = createModEmbed({
        title: "🛡️ Anti‑Raid aktiviert",
        color: 0xff0000,
        fields: [
          {
            name: "Grund",
            value: `${threshold} neue Mitglieder in ${intervalSec}s`,
          },
        ],
        footer: { text: "Alle Text‑Channels wurden temporär gesperrt" },
      });
      await logAction(member.guild, embed);
    }
  }

  // ----- ultra‑neue Accounts (<7 Tage) automatisch kicken -----
  const ageMs = now - member.user.createdTimestamp;
  if (ageMs < 7 * 24 * 60 * 60 * 1000) {
    await member.kick("Account zu neu – Anti‑Raid‑Prävention");
    const embed = createModEmbed({
      title: "🚪 Automatischer Kick (Anti‑Raid)",
      color: 0xff4500,
      fields: [
        {
          name: "Benutzer",
          value: `${member.user.tag} (${member.id})`,
          inline: true,
        },
      ],
      footer: { text: "Kick wegen jungem Account" },
    });
    await logAction(member.guild, embed);
  }
});

// ---------------------------------------------------------------------
// 6️⃣  Interaction‑Handler (Slash‑Commands, Buttons, Select‑Menus)
// ---------------------------------------------------------------------
client.on("interactionCreate", async (interaction) => {
  // ---- Slash‑Commands -------------------------------------------------
  if (interaction.isChatInputCommand()) {
    const cmd = client.commands.get(interaction.commandName);
    if (!cmd) return;
    try {
      await cmd.execute(interaction);
    } catch (err) {
      console.error(err);
      await interaction.reply({
        content: "❌ Ein Fehler ist aufgetreten.",
        ephemeral: true,
      });
    }
    return;
  }

  // ---- Buttons --------------------------------------------------------
  if (interaction.isButton()) {
    const id = interaction.customId;

    // MUTE
    if (id === "panel_mute") {
      await interaction.reply({
        content:
          "Bitte erwähne den zu mutenden Nutzer und gib die Dauer (z. B. `30m`).",
        ephemeral: true,
      });
      return;
    }

    // UNMUTE
    if (id === "panel_unmute") {
      await interaction.reply({
        content: "Bitte erwähne den zu entmutenden Nutzer.",
        ephemeral: true,
      });
      return;
    }

    // BAN
    if (id === "panel_ban") {
      await interaction.reply({
        content:
          "Bitte erwähne den zu bannenden Nutzer und (optional) die Dauer (`7d` für 7 Tage).",
        ephemeral: true,
      });
      return;
    }

    // UNBAN
    if (id === "panel_unban") {
      await interaction.reply({
        content: "Bitte gib die User‑ID des zu entbannenden Nutzers an.",
        ephemeral: true,
      });
      return;
    }

    // LOCK
    if (id === "panel_lock") {
      await interaction.reply({
        content:
          "Bitte wähle im Dropdown‑Menu den Kanal, den du sperren möchtest.",
        ephemeral: true,
      });
      return;
    }

    // UNLOCK
    if (id === "panel_unlock") {
      await interaction.reply({
        content:
          "Bitte wähle im Dropdown‑Menu den Kanal, den du entsperren möchtest.",
        ephemeral: true,
      });
      return;
    }

    // Fallback
    await interaction.reply({
      content: "❓ Unbekannte Button‑Aktion.",
      ephemeral: true,
    });
    return;
  }

  // ---- Select‑Menus ----------------------------------------------------
  if (interaction.isStringSelectMenu()) {
    const { customId, values } = interaction;
    const selectedId = values[0]; // wir erlauben nur ein Element

    // Set Mod‑Log‑Channel
    if (customId === "panel_set_modlog") {
      setSetting(interaction.guild.id, "modlog_id", selectedId);
      await interaction.update({
        content: `✅ Mod‑Log‑Channel wurde auf <#${selectedId}> gesetzt.`,
        components: [],
      });
      return;
    }

    // Channel‑Lock / Unlock über Dropdown
    if (customId === "panel_select_channel") {
      const channel = interaction.guild.channels.cache.get(selectedId);
      if (!channel?.isTextBased()) {
        await interaction.update({
          content: "❌ Der gewählte Kanal ist kein Text‑Channel.",
          components: [],
        });
        return;
      }

      // Welcher Button wurde zuletzt betätigt? (Lock oder Unlock)
      const lastButtonId = interaction.message.components[0].components
        .find((c) => c?.data?.custom_id?.startsWith("panel_"))
        ?.data?.custom_id;

      const lock = lastButtonId?.endsWith("lock"); // true → lock, false → unlock

      await channel.permissionOverwrites.edit(
        interaction.guild.roles.everyone,
        { SendMessages: !lock },
      );

      const embed = createModEmbed({
        title: lock ? "🔒 Kanal gesperrt" : "🔓 Kanal entsperrt",
        color: lock ? 0xff0000 : 0x00ff00,
        fields: [
          {
            name: "Kanal",
            value: `${channel.name} (${channel.id})`,
            inline: true,
          },
        ],
        footer: { text: `Durch ${interaction.user.tag}` },
      });
      await logAction(interaction.guild, embed);
      await interaction.update({
        content: `✅ Kanal ${channel} wurde ${lock ? "gesperrt" : "entsperrt"}.`,
        components: [],
      });
      return;
    }

    // Fallback für unbekannte Select‑Menus
    await interaction.update({
      content: "❓ Unbekannte Auswahl.",
      components: [],
    });
    return;
  }
});

// ---------------------------------------------------------------------
// 7️⃣  Bot‑Login
// ---------------------------------------------------------------------
client.login(process.env.DISCORD_TOKEN);
