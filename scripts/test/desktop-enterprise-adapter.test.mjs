import assert from "node:assert/strict";
import { mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  createDesktopEnterpriseDefines,
  loadDesktopEnterpriseAdapter,
} from "../desktop-enterprise-adapter.mjs";

async function createFixture(t) {
  const root = await mkdtemp(join(tmpdir(), "zcode-enterprise-adapter-"));
  t.after(() => rm(root, { force: true, recursive: true }));
  const manifest = {
    id: "example",
    version: "1.0.0",
    productName: "Example Code",
    appId: "com.example.code",
    protocol: "example-code",
    entries: { host: "host.mjs" },
    publicConfig: { documentation: "https://docs.example.test" },
  };
  const manifestName = "zcode-desktop.json";
  const save = () => writeFile(join(root, manifestName), JSON.stringify(manifest));
  const entry = join(root, "host.mjs");
  await Promise.all([save(), writeFile(entry, "export const enterpriseHost = {};")]);
  return {
    manifest,
    entry,
    save,
    load: () =>
      loadDesktopEnterpriseAdapter({ ZCODE_DESKTOP_ENTERPRISE_ADAPTER: manifestName }, { root }),
  };
}

test("official builds need no enterprise package", async () => {
  assert.equal(await loadDesktopEnterpriseAdapter({}), undefined);
  assert.deepEqual(createDesktopEnterpriseDefines(undefined), {});
});

test("resolves role files but projects only public config to bundles", async (t) => {
  const fixture = await createFixture(t);
  const adapter = await fixture.load();
  assert.equal(adapter.entries.host, await realpath(fixture.entry));
  const projected = JSON.parse(
    createDesktopEnterpriseDefines(adapter).__ZCODE_DESKTOP_ENTERPRISE__,
  );
  assert.equal(projected.appId, fixture.manifest.appId);
  assert.equal(projected.documentation, new URL(fixture.manifest.publicConfig.documentation).href);
  assert.equal(projected.entries, undefined);
  assert.match(adapter.digest, /^[a-f\d]{64}$/);
  await writeFile(fixture.entry, "export const enterpriseHost = { changed: true };");
  assert.notEqual((await fixture.load()).digest, adapter.digest);
});

test("requires the host entry and rejects official application identity", async (t) => {
  const fixture = await createFixture(t);
  fixture.manifest.appId = "dev.zcode.app";
  await fixture.save();
  await assert.rejects(fixture.load(), /appId/);
  fixture.manifest.appId = "com.example.code";
  fixture.manifest.entries = {};
  await fixture.save();
  await assert.rejects(fixture.load(), /entries.host/);
});

test("rejects missing entry files and paths outside the enterprise package", async (t) => {
  const fixture = await createFixture(t);
  fixture.manifest.entries.main = "missing.ts";
  await fixture.save();
  await assert.rejects(fixture.load(), /entries.main/);
  fixture.manifest.entries.main = "../outside.ts";
  await fixture.save();
  await assert.rejects(fixture.load(), /entries.main/);
});

test("validates configured capabilities and projects no unrecognized public keys", async (t) => {
  const fixture = await createFixture(t);
  fixture.manifest.publicConfig.updates = true;
  await fixture.save();
  await assert.rejects(fixture.load(), /entries.main/);
  fixture.manifest.publicConfig.updates = false;
  fixture.manifest.publicConfig.feedback = { mode: "link", url: "file:///tmp/example" };
  await fixture.save();
  await assert.rejects(fixture.load(), /publicConfig.feedback.url/);
  fixture.manifest.publicConfig.feedback = { mode: "link", url: "https://issues.example.test" };
  fixture.manifest.publicConfig.unknown = "fixture-only";
  fixture.manifest.publicConfig.marketplaces = [
    { id: "private", source: "git", url: "https://git.example.test/plugins.git" },
    { id: "private", source: "url", url: "https://git.example.test/index.json" },
  ];
  await fixture.save();
  await assert.rejects(fixture.load(), /Duplicate or reserved/);
  fixture.manifest.publicConfig.marketplaces.pop();
  await fixture.save();
  const { publicConfig } = await fixture.load();
  assert.equal(publicConfig.unknown, undefined);
  assert.equal(publicConfig.feedback.mode, "link");
  assert.equal(publicConfig.marketplaces[0].source, "git");
});

test("publishes setting declarations without values and rejects duplicate ids", async (t) => {
  const fixture = await createFixture(t);
  const field = {
    id: "download-token",
    type: "secret",
    label: { default: "Download token", locales: { "zh-CN": "下载 Token" } },
    value: "must-not-be-compiled",
  };
  fixture.manifest.publicConfig.settings = [field];
  await fixture.save();
  const { publicConfig } = await fixture.load();
  assert.deepEqual(publicConfig.settings, [{ id: field.id, type: field.type, label: field.label }]);
  fixture.manifest.publicConfig.settings.push(field);
  await fixture.save();
  await assert.rejects(fixture.load(), /Duplicate enterprise setting id/);
});

test("authenticated remote runtime requires HTTPS and a declared secret field", async (t) => {
  const fixture = await createFixture(t);
  const config = fixture.manifest.publicConfig;
  config.remoteRuntimeAuth = { tokenSettingId: "download-token", header: "Private-Token" };
  await fixture.save();
  await assert.rejects(fixture.load(), /requires publicConfig.remoteRuntimeReleaseRoot/);
  config.remoteRuntimeReleaseRoot = "http://release.example.test/";
  await fixture.save();
  await assert.rejects(fixture.load(), /remoteRuntimeReleaseRoot/);
  config.remoteRuntimeReleaseRoot = "https://release.example.test/downloads";
  config.settings = [{ id: "download-token", type: "text", label: "Token" }];
  await fixture.save();
  await assert.rejects(fixture.load(), /requires a declared secret setting/);
  config.settings[0].type = "secret";
  config.remoteRuntimeAuth.origins = ["https://assets.example.test/"];
  await fixture.save();
  const { publicConfig } = await fixture.load();
  assert.deepEqual(publicConfig.remoteRuntimeAuth, {
    tokenSettingId: "download-token",
    header: "private-token",
    origins: ["https://assets.example.test"],
  });
  config.remoteRuntimeAuth.header = "Host";
  await fixture.save();
  await assert.rejects(fixture.load(), /remoteRuntimeAuth.header/);
});
