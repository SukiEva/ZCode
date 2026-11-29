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
  assert.equal(projected.documentation, fixture.manifest.publicConfig.documentation);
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
