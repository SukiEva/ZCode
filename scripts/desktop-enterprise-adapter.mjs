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

function readLinkUrl(value, field) {
  const url = readString(value, field);
  const parsed = new URL(url);
  if (!["https:", "http:"].includes(parsed.protocol) || parsed.username || parsed.password) {
    throw new Error(`Enterprise desktop adapter has invalid ${field}`);
  }
  return parsed.href;
}

function readLink(value, field) {
  if (typeof value === "string") return readLinkUrl(value, field);
  const link = readObject(value, field);
  return {
    ...(link.default === undefined ? {} : { default: readLinkUrl(link.default, field) }),
    ...(link.locales === undefined
      ? {}
      : {
          locales: Object.fromEntries(
            Object.entries(readObject(link.locales, `${field}.locales`)).map(([locale, url]) => [
              locale,
              readLinkUrl(url, `${field}.locales.${locale}`),
            ]),
          ),
        }),
  };
}

function readFeedback(value) {
  const field = "publicConfig.feedback";
  const feedback = readObject(value, field);
  if (feedback.mode === "link")
    return { mode: feedback.mode, url: readLink(feedback.url, `${field}.url`) };
  if (feedback.mode === "disabled" || feedback.mode === "embedded") return { mode: feedback.mode };
  throw new Error(`Enterprise desktop adapter has invalid ${field}.mode`);
}

function readSettingText(value, field) {
  if (typeof value === "string") return readString(value, field);
  const text = readObject(value, field);
  return {
    default: readString(text.default, `${field}.default`),
    ...(text.locales === undefined
      ? {}
      : {
          locales: Object.fromEntries(
            Object.entries(readObject(text.locales, `${field}.locales`)).map(([locale, label]) => [
              locale,
              readString(label, `${field}.locales.${locale}`),
            ]),
          ),
        }),
  };
}

function readSettings(value) {
  if (!Array.isArray(value)) throw new Error("Enterprise settings must be an array");
  const ids = new Set();
  return value.map((entry) => {
    const field = "publicConfig.settings";
    const item = readObject(entry, field);
    const id = readString(item.id, `${field}.id`, /^[a-z][a-z0-9-]{0,63}$/);
    if (ids.has(id)) throw new Error(`Duplicate enterprise setting id: ${id}`);
    ids.add(id);
    if (item.type !== "text" && item.type !== "secret")
      throw new Error(`Invalid enterprise setting type: ${id}`);
    return {
      id,
      type: item.type,
      label: readSettingText(item.label, `${field}.label`),
      ...(item.description === undefined
        ? {}
        : { description: readSettingText(item.description, `${field}.description`) }),
    };
  });
}

function readRuntimeUrl(value, field) {
  const url = new URL(readLinkUrl(value, field));
  if (url.protocol !== "https:" || url.search || url.hash)
    throw new Error(`Enterprise desktop adapter has invalid ${field}`);
  return url;
}

function readRemoteRuntimeAuth(value, root, settings) {
  const field = "publicConfig.remoteRuntimeAuth";
  const auth = readObject(value, field);
  if (!root) throw new Error(`${field} requires publicConfig.remoteRuntimeReleaseRoot`);
  const tokenSettingId = readString(auth.tokenSettingId, `${field}.tokenSettingId`);
  if (!settings?.some((setting) => setting.id === tokenSettingId && setting.type === "secret"))
    throw new Error(`${field}.tokenSettingId requires a declared secret setting`);
  const header =
    auth.header === undefined
      ? undefined
      : readString(auth.header, `${field}.header`, /^[a-zA-Z][a-zA-Z0-9-]*$/).toLowerCase();
  if (
    header &&
    [
      "host",
      "connection",
      "content-length",
      "transfer-encoding",
      "proxy-authorization",
      "upgrade",
      "trailer",
      "te",
    ].includes(header)
  )
    throw new Error(`Enterprise desktop adapter has invalid ${field}.header`);
  if (auth.origins !== undefined && !Array.isArray(auth.origins))
    throw new Error(`${field}.origins must be an array`);
  return {
    tokenSettingId,
    ...(header ? { header } : {}),
    ...(auth.origins === undefined
      ? {}
      : {
          origins: [
            ...new Set(
              auth.origins.map((origin) => {
                const url = readRuntimeUrl(origin, `${field}.origins`);
                if (url.pathname !== "/")
                  throw new Error(`${field}.origins requires HTTPS origins`);
                return url.origin;
              }),
            ),
          ],
        }),
  };
}

function readMarketplaces(value) {
  if (!Array.isArray(value))
    throw new Error("Enterprise desktop adapter marketplaces must be an array");
  const ids = new Set(["zcode-plugins-official", "claude-plugins-official"]);
  return value.map((entry) => {
    const item = readObject(entry, "publicConfig.marketplaces");
    const id = readString(item.id, "marketplace.id", /^[a-z0-9][a-z0-9._-]*$/);
    if (ids.has(id)) throw new Error(`Duplicate or reserved enterprise marketplace id: ${id}`);
    ids.add(id);
    if (item.source !== "git" && item.source !== "url")
      throw new Error("Invalid enterprise marketplace source");
    const url = readLinkUrl(item.url, "marketplace.url");
    const name = readString(item.name ?? id, "marketplace.name");
    if (item.origins !== undefined && !Array.isArray(item.origins))
      throw new Error("Enterprise marketplace origins must be an array");
    const origins = item.origins?.map(
      (origin) => new URL(readLinkUrl(origin, "marketplace.origins")).origin,
    );
    return {
      id,
      name,
      source: item.source,
      url,
      ...(origins ? { origins } : {}),
      ...(item.ref === undefined ? {} : { ref: readString(item.ref, "marketplace.ref") }),
    };
  });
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
  const publicConfig =
    manifest.publicConfig === undefined ? {} : readObject(manifest.publicConfig, "publicConfig");
  if (publicConfig.updates !== undefined && typeof publicConfig.updates !== "boolean")
    throw new Error("Enterprise desktop adapter has invalid publicConfig.updates");
  if (publicConfig.updates && sourceEntries.main === undefined)
    throw new Error("Enterprise desktop update requires entries.main");
  const botChannel =
    publicConfig.botChannel === undefined
      ? undefined
      : readObject(publicConfig.botChannel, "publicConfig.botChannel");
  const digest = createHash("sha256").update(source);
  for (const role of roles) {
    if (role !== "host" && sourceEntries[role] === undefined) continue;
    const entry = await readEntry(dirname(manifestPath), sourceEntries[role], role);
    entries[role] = entry.path;
    digest.update(createHash("sha256").update(entry.contents).digest());
  }
  const providerConfig =
    manifest.providerConfig === undefined
      ? undefined
      : await readEntry(dirname(manifestPath), manifest.providerConfig, "providerConfig");
  if (providerConfig) digest.update(createHash("sha256").update(providerConfig.contents).digest());
  const settings =
    publicConfig.settings === undefined ? undefined : readSettings(publicConfig.settings);
  const remoteRuntimeReleaseRoot =
    publicConfig.remoteRuntimeReleaseRoot === undefined
      ? undefined
      : publicConfig.remoteRuntimeAuth === undefined
        ? readLinkUrl(
            publicConfig.remoteRuntimeReleaseRoot,
            "publicConfig.remoteRuntimeReleaseRoot",
          )
        : readRuntimeUrl(
            publicConfig.remoteRuntimeReleaseRoot,
            "publicConfig.remoteRuntimeReleaseRoot",
          ).href;
  const remoteRuntimeAuth =
    publicConfig.remoteRuntimeAuth === undefined
      ? undefined
      : readRemoteRuntimeAuth(publicConfig.remoteRuntimeAuth, remoteRuntimeReleaseRoot, settings);

  return {
    publicConfig: {
      ...(publicConfig.documentation === undefined
        ? {}
        : { documentation: readLink(publicConfig.documentation, "publicConfig.documentation") }),
      ...(publicConfig.community === undefined
        ? {}
        : { community: readLink(publicConfig.community, "publicConfig.community") }),
      ...(publicConfig.feedback === undefined
        ? {}
        : { feedback: readFeedback(publicConfig.feedback) }),
      ...(settings === undefined ? {} : { settings }),
      ...(publicConfig.updates === undefined ? {} : { updates: publicConfig.updates }),
      ...(publicConfig.preinstalledToolsBaseUrl === undefined
        ? {}
        : {
            preinstalledToolsBaseUrl: readLinkUrl(
              publicConfig.preinstalledToolsBaseUrl,
              "publicConfig.preinstalledToolsBaseUrl",
            ),
          }),
      ...(botChannel
        ? {
            botChannel: {
              id: readString(botChannel.id, "publicConfig.botChannel.id", /^[a-z][a-z0-9-]*$/),
              name: readString(botChannel.name, "publicConfig.botChannel.name"),
            },
          }
        : {}),
      ...(remoteRuntimeReleaseRoot ? { remoteRuntimeReleaseRoot } : {}),
      ...(remoteRuntimeAuth ? { remoteRuntimeAuth } : {}),
      ...(publicConfig.marketplaces === undefined
        ? {}
        : { marketplaces: readMarketplaces(publicConfig.marketplaces) }),
      ...(publicConfig.modelProviders === undefined
        ? {}
        : {
            modelProviders: Object.fromEntries(
              Object.entries(
                readObject(publicConfig.modelProviders, "publicConfig.modelProviders"),
              ).map(([id, url]) => [id, readLinkUrl(url, `publicConfig.modelProviders.${id}`)]),
            ),
          }),
      id,
      version,
      appId,
      productName,
      protocol,
    },
    entries,
    providerConfigFile: providerConfig?.path,
    digest: digest.digest("hex"),
  };
}

export function createDesktopEnterpriseDefines(adapter) {
  return adapter ? { __ZCODE_DESKTOP_ENTERPRISE__: JSON.stringify(adapter.publicConfig) } : {};
}
