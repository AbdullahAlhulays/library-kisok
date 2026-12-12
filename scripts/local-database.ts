// Development only: persistent PostgreSQL on loopback, using the existing test binaries.
import EmbeddedPostgres from "embedded-postgres";
import { Client } from "pg";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile, access } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import { migrate } from "./migrations";

const directory = path.resolve(".cache/local-postgres");
const port = Number(process.env.KIOSK_LOCAL_PORT || 55433);
if(!Number.isInteger(port) || port<1024 || port>65535) throw Error("Invalid KIOSK_LOCAL_PORT");
const roleVariables = {
  kiosk_reader: "KIOSK_DATABASE_URL",
  kiosk_librarian: "LIBRARIAN_DATABASE_URL",
  kiosk_admin: "ADMIN_DATABASE_URL",
  kiosk_auth: "AUTH_DATABASE_URL",
};
type Configuration = {
  ownerPassword: string;
  passwords: Record<string, string>;
};
async function exists(file: string) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

async function main() {
  await mkdir(".cache", { recursive: true });
  const configurationFile = ".cache/local-database.json";
  if (!(await exists(configurationFile))) {
    const configuration: Configuration = {
      ownerPassword: randomBytes(24).toString("hex"),
      passwords: Object.fromEntries(
        Object.keys(roleVariables).map((role) => [
          role,
          randomBytes(24).toString("hex"),
        ]),
      ),
    };
    await writeFile(configurationFile, JSON.stringify(configuration), {
      flag: "wx",
      mode: 0o600,
    });
  }
  const configuration: Configuration = JSON.parse(
    await readFile(configurationFile, "utf8"),
  );
  const urls = Object.fromEntries(
    Object.entries(roleVariables).map(([role, variable]) => [
      variable,
      `postgresql://${role}:${configuration.passwords[role]}@127.0.0.1:${port}/library_kiosk`,
    ]),
  );
  const existingEnvironment = (await exists(".env.local"))
    ? await readFile(".env.local", "utf8")
    : "";
  const additions: string[] = [];
  for (const [variable, url] of Object.entries(urls)) {
    const match = existingEnvironment.match(
      new RegExp(`^${variable}=(.*)$`, "m"),
    );
    if (match && match[1].trim().replace(/^['"]|['"]$/g, "") !== url)
      throw new Error(
        `.env.local already sets ${variable} for a different database. It has been left unchanged.`,
      );
    if (!match) additions.push(`${variable}=${url}`);
  }
  const cluster = new EmbeddedPostgres({
    databaseDir: directory,
    user: "local_owner",
    password: configuration.ownerPassword,
    port,
    persistent: true,
    authMethod: "scram-sha-256",
    postgresFlags: ["-h", "127.0.0.1"],
    initdbFlags: ["--encoding=UTF8"],
    onLog: () => {},
    onError: (message) => console.error(String(message)),
  });
  let owned = false;
  let stopping = false;
  async function stop() {
    if (!owned || stopping) return;
    stopping = true;
    if (process.platform === "win32") {
      const binaryPackage = "@embedded-postgres/windows-x64";
      const { pg_ctl } = await import(binaryPackage);
      await promisify(execFile)(
        pg_ctl,
        ["stop", "-D", directory, "-m", "fast", "-w"],
        { windowsHide: true },
      );
    } else await cluster.stop();
  }
  const ownerOptions = {
    host: "127.0.0.1",
    port,
    user: "local_owner",
    password: configuration.ownerPassword,
    connectionTimeoutMillis: 2000,
  };
  try {
    const probe = new Client({ ...ownerOptions, database: "postgres" });
    try {
      await probe.connect();
    } catch (error) {
      if ((error as { code?: string }).code !== "ECONNREFUSED") throw error;
      if (!(await exists(path.join(directory, "PG_VERSION"))))
        await cluster.initialise();
      await cluster.start();
      owned = true;
    } finally {
      await probe.end();
    }
    const maintenance = new Client({ ...ownerOptions, database: "postgres" });
    await maintenance.connect();
    try {
      if (
        !(
          await maintenance.query(
            "SELECT 1 FROM pg_database WHERE datname=$1",
            ["library_kiosk"],
          )
        ).rowCount
      )
        await maintenance.query("CREATE DATABASE library_kiosk TEMPLATE template0 ENCODING 'UTF8'");
    } finally {
      await maintenance.end();
    }
    const owner = new Client({ ...ownerOptions, database: "library_kiosk" });
    await owner.connect();
    try {
      const initialized = (
        await owner.query(
          "SELECT to_regclass('public.public_catalog') AS catalog",
        )
      ).rows[0].catalog;
      if (!initialized) {
        // Initialize the baseline atomically, without reseeding on later starts.
        const scripts = await Promise.all(
          ["schema.sql", "seed.sql"].map((file) =>
            readFile(path.join("database", file), "utf8"),
          ),
        );
        await owner.query(
          "BEGIN;\n" +
            scripts
              .map((sql) => sql.replace(/^\s*(?:BEGIN|COMMIT);\s*$/gm, ""))
              .join("\n") +
            "\nCOMMIT;",
        );
        console.log(
          "Created the baseline tables and sample library records.",
        );
      }
      await migrate(owner);
      if (!initialized) await owner.query(await readFile("database/catalog-seed.sql","utf8"));
      // Also recover cleanly if an earlier first-time setup stopped before provisioning passwords.
      await owner.query(
        `CREATE FUNCTION pg_temp.set_local_password(role_name text,secret text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN EXECUTE format('ALTER ROLE %I PASSWORD %L',role_name,secret); END $$`,
      );
      for (const [role, password] of Object.entries(configuration.passwords))
        await owner.query("SELECT pg_temp.set_local_password($1,$2)", [
          role,
          password,
        ]);
    } finally {
      await owner.end();
    }
    if (additions.length)
      await writeFile(
        ".env.local",
        existingEnvironment +
          (existingEnvironment.endsWith("\n") || !existingEnvironment
            ? ""
            : "\n") +
          additions.join("\n") +
          "\n",
        { mode: 0o600 },
      );
    console.log(
      `Local database ${owned ? "is ready" : "is already running"} at 127.0.0.1:${port}.`,
    );
    console.log(
      "Connection settings are in .env.local. Start the app with npm run dev in another terminal.",
    );
    if (owned) {
      console.log(
        "Keep this terminal open. Ctrl+C stops the database; your data is preserved.",
      );
      const shutdown = () => {
        void stop()
          .then(() => process.exit(0))
          .catch((error) => {
            console.error(error.message);
            process.exit(1);
          });
      };
      process.once("SIGINT", shutdown);
      process.once("SIGTERM", shutdown);
      await new Promise<void>(() => {});
    }
  } catch (error) {
    await stop();
    throw error;
  }
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
