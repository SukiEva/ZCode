import {
  desktopEnterpriseConfig,
  isDesktopFeedbackAvailable,
  resolveDesktopEnterpriseLink,
  type IPlatformService,
} from "@zcode/shared";
import type { IntlInstance } from "@/i18n/IntlProvider.js";
import type { FeedbackSubmitDraft } from "@/feedback/feedbackStore.js";
import { runExportLogsAction } from "@/lib/exportLogsAction.js";
import { resolveProductDocumentationUrl } from "@/lib/productDocs.js";

export interface HelpMenuActionHandlers {
  openIssueReport?: () => Promise<void>;
  openProductDocs?: () => void;
  exportLogs: () => void;
}

export function createHelpMenuActionHandlers({
  platform,
  intl,
  locale = "en-US",
  openSubmit,
}: {
  platform: Pick<IPlatformService, "captureWindowScreenshot" | "exportLogs" | "openExternal">;
  intl: IntlInstance;
  locale?: string;
  openSubmit: (draft?: FeedbackSubmitDraft) => void;
}): HelpMenuActionHandlers {
  const documentation = resolveProductDocumentationUrl(locale);
  return {
    ...(isDesktopFeedbackAvailable(locale)
      ? {
          openIssueReport: async () => {
            const feedback = desktopEnterpriseConfig?.feedback;
            if (feedback?.mode === "link") {
              const url = resolveDesktopEnterpriseLink(feedback.url, locale);
              if (url) platform.openExternal(url);
              return;
            }
            openSubmit({
              type: "bug",
              module: "其它",
              severity: "P2-中",
              includeLogs: !desktopEnterpriseConfig,
              screenshots: [],
            });
          },
        }
      : {}),
    ...(documentation ? { openProductDocs: () => platform.openExternal(documentation) } : {}),
    exportLogs: () => {
      void runExportLogsAction(platform, intl);
    },
  };
}
