// src/deploy-commands.js
import "dotenv/config";
import { REST, Routes } from "discord.js";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __filename = fileURLToPath(import.meta.url);
const __dirname  = dirname(__filename);

/* -------------------------------------------------
   1️⃣  Alle Commands (aus src/commands) sammeln
   ------------------------------------------------- */
const commands = [];
const commandsPath = join(__dirname, "commands");

for (const file of readdirSync(commandsPath).filter(f => f.endsWith(".js"))) {
  const { default: command } = await import(`file://${join(commandsPath, file)}`);
  commands.push(command.data.toJSON());
}

/* -------------------------------------------------
   2️⃣  REST‑Client initialisieren
   ------------------------------------------------- */
const rest = new REST({ version: "10" }).setToken(process.env.DISCORD_TOKEN);

/* -------------------------------------------------
   3️⃣  Hilfs‑Funktionen
   ------------------------------------------------- */

/**
 * Löscht **alle** bereits registrierten Slash‑Commands.
 * Unterschied zwischen Global‑ und Guild‑Commands wird über
 * das Vorhandensein von GUILD_ID entschieden.
 */
async function deleteAllExisting() {
  if (process.env.GUILD_ID) {
    // ----- Guild‑Specific -----
    const route = Routes.applicationGuildCommands(
      process.env.CLIENT_ID,
      process.env.GUILD_ID,
    );
    // 1️⃣ Alle vorhandenen Commands holen
    const existing = await rest.get(route);
    // 2️⃣ Jeden löschen
    for (const cmd of existing) {
      await rest.delete(`${route}/${cmd.id}`);
    }
  } else {
    // ----- Globale Commands -----
    const route = Routes.applicationCommands(process.env.CLIENT_ID);
    const existing = await rest.get(route);
    for (const cmd of existing) {
      await rest.delete(`${route}/${cmd.id}`);
    }
  }
}

/* -------------------------------------------------
   4️⃣  Haupt‑Ausführungs‑Flow
   ------------------------------------------------- */
(async () => {
  try {
    console.log("🔧  Vorhandene Commands werden gelöscht …");
    await deleteAllExisting();
    console.log("✅  Alle alten Commands entfernt.");

    if (process.env.GUILD_ID) {
      // ----- Registriere nur für die Test‑Guild -----
      console.log(
        `🚀  Registriere ${commands.length} Commands für Guild ${process.env.GUILD_ID} …`,
      );
      await rest.put(
        Routes.applicationGuildCommands(
          process.env.CLIENT_ID,
          process.env.GUILD_ID,
        ),
        { body: commands },
      );
      console.log("✅  Commands für die Test‑Guild registriert.");
    } else {
      // ----- Registriere globale Commands (kann bis zu 1 Std dauern) -----
      console.log(
        `🚀  Registriere ${commands.length} globale Commands …`,
      );
      await rest.put(
        Routes.applicationCommands(process.env.CLIENT_ID),
        { body: commands },
      );
      console.log(
        "✅  Globale Commands registriert (Propagation bis zu 1 Std).",
      );
    }
  } catch (error) {
    console.error("❌  Fehler beim (Neu‑)Registrieren der Commands:", error);
    process.exit(1);
  }
})();
