import { TID_SETTINGS_SECTION_NAV, TID_TASK_SETTINGS_BUTTON, testId } from "@zcode/shared/test-ids";
import { clickTestIdByDom } from "#e2e/helpers/desktop-app";

describe("ENT-SETTINGS-01: 企业字段的桌面保存和秘密投影", () => {
  it("从正式设置入口保存文本和 token，再次打开时只恢复 token 状态", async () => {
    const password = $('[data-testid="enterprise-setting-download-token"] input');
    await $('[name="username"]').waitForDisplayed({ timeout: 45_000 });
    await $('[name="username"]').setValue("e2e-enterprise");
    await $('[name="password"]').setValue("e2e-fixture-password");
    await $('form:has([name="password"]) button[type="submit"]').click();
    await clickTestIdByDom(TID_TASK_SETTINGS_BUTTON, { timeout: 30_000 });
    const enterpriseSection = testId(TID_SETTINGS_SECTION_NAV, "enterprise");
    await clickTestIdByDom(enterpriseSection);

    const tokenRow = $('[data-testid="enterprise-setting-download-token"]');
    const textRow = $('[data-testid="enterprise-setting-team-name"]');
    await password.waitForEnabled();
    await password.setValue("e2e-fixture-download-token");
    await tokenRow.$('button[type="submit"]').click();
    await browser.waitUntil(
      async () => (await tokenRow.getAttribute("data-configured")) === "true",
    );
    await expect(password).toHaveValue("");
    await textRow.$("input").setValue("E2E Support");
    await textRow.$('button[type="submit"]').click();
    await browser.waitUntil(async () => (await textRow.getAttribute("data-configured")) === "true");

    await clickTestIdByDom(testId(TID_SETTINGS_SECTION_NAV, "general"));
    await clickTestIdByDom(enterpriseSection);
    await expect(textRow.$("input")).toHaveValue("E2E Support");
    await expect(password).toHaveValue("");
    await tokenRow.$('button[type="button"]').click();
    await browser.waitUntil(
      async () => (await tokenRow.getAttribute("data-configured")) === "false",
    );
  });
});
