import { createHash } from "node:crypto";
import { readFile, realpath } from "node:fs/promises";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";

const repositoryRoot = resolve(import.meta.dirname, "..");
const roles = ["host", "main", "agent"];
const officialAppIds = new Set(["dev.zcode.app", "dev.zcode.app.preview"]);

function readObject(value, field) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`Enterprise desktop adapter requires an object at ${field}`);
  }
  return value;
}

function readString(value, field, pattern) {
  if (typeof value !== "string" || !value.trim() || (pattern && !pattern.test(value))) {
    throw new Error(`Enterprise desktop adapter has invalid ${field}`);
  }
  return value.trim();
}

async function readEntry(directory, rawEntry, role) {
  const field = `entries.${role}`;
  const entry = readString(rawEntry, field);
  try {
    if (isAbsolute(entry)) throw new Error("entry must be package-relative");
    const path = await realpath(resolve(directory, entry));
    const relativePath = relative(directory, path);
    if (relativePath === ".." || relativePath.startsWith(`..${sep}`) || isAbsolute(relativePath)) {
      throw new Error("entry must stay inside the package");
    }
    return { path, contents: await readFile(path) };
  } catch (error) {
    throw new Error(`Enterprise desktop adapter could not read ${field}`, { cause: error });
  }
}

export async function loadDesktopEnterpriseAdapter(
  env = process.env,
  { root = repositoryRoot } = {},
) {
  const selector = env.ZCODE_DESKTOP_ENTERPRISE_ADAPTER?.trim();
  if (!selector) return undefined;

  const manifestPath = await realpath(resolve(root, selector));
  const source = await readFile(manifestPath, "utf8");
  const manifest = readObject(JSON.parse(source), "manifest");
  const id = readString(manifest.id, "id", /^[a-z][a-z0-9-]*$/);
  const version = readString(manifest.version, "version");
  const appId = readString(manifest.appId, "appId", /^[a-z0-9]+(?:[.-][a-z0-9]+)+$/);
  if (officialAppIds.has(appId))
    throw new Error("Enterprise desktop adapter reuses official appId");
  const productName = readString(manifest.productName, "productName", /^[^/\\\r\n]+$/);
  const protocol = readString(manifest.protocol, "protocol", /^[a-z][a-z0-9+.-]*$/);
  if (protocol === "zcode") throw new Error("Enterprise desktop adapter reuses official protocol");

  const sourceEntries = readObject(manifest.entries, "entries");
  for (const role of Object.keys(sourceEntries)) {
    if (!roles.includes(role)) throw new Error(`Unknown enterprise desktop adapter role: ${role}`);
  }
  const entries = {};
  const digest = createHash("sha256").update(source);
  for (const role of roles) {
    if (role !== "host" && sourceEntries[role] === undefined) continue;
    const entry = await readEntry(dirname(manifestPath), sourceEntries[role], role);
    entries[role] = entry.path;
    digest.update(createHash("sha256").update(entry.contents).digest());
  }

  return {
    publicConfig: {
      ...(manifest.publicConfig === undefined
        ? {}
        : readObject(manifest.publicConfig, "publicConfig")),
      id,
      version,
      appId,
      productName,
      protocol,
    },
    entries,
    digest: digest.digest("hex"),
  };
}

export function createDesktopEnterpriseDefines(adapter) {
  return adapter ? { __ZCODE_DESKTOP_ENTERPRISE__: JSON.stringify(adapter.publicConfig) } : {};
}
