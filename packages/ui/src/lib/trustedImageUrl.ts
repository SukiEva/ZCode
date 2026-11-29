import { desktopEnterpriseConfig } from "@zcode/shared";

/** UI 远端图片只允许 HTTPS；失败时由各展示组件回退到本地图标。 */
export function isTrustedImageUrl(url: string | undefined): url is string {
  if (!url?.startsWith("https://")) return false;
  if (!desktopEnterpriseConfig) return true;
  const target = URL.parse(url);
  return Boolean(
    target &&
    !target.username &&
    !target.password &&
    desktopEnterpriseConfig.marketplaces?.some(
      (marketplace) =>
        target.origin === new URL(marketplace.url).origin ||
        marketplace.origins?.includes(target.origin),
    ),
  );
}
