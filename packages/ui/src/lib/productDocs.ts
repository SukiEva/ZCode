import { desktopEnterpriseConfig, resolveDesktopEnterpriseLink } from "@zcode/shared";

export function resolveProductDocumentationUrl(locale: string): string | undefined {
  return desktopEnterpriseConfig
    ? resolveDesktopEnterpriseLink(desktopEnterpriseConfig.documentation, locale)
    : "https://zcode.z.ai/docs";
}
