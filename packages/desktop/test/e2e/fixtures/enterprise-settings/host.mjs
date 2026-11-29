export const enterpriseHost = {
  identity: {
    providerId: "enterprise-settings-fixture",
    meta: {
      id: "enterprise-settings-fixture",
      displayName: "Enterprise Settings Fixture",
      enabled: true,
      order: 0,
      loginMethods: ["password"],
    },
    redirectUri: "zcode-enterprise-settings-fixture://oauth/callback",
    async signInWithPassword({ username, password, signal }) {
      signal.throwIfAborted();
      if (username !== "e2e-enterprise" || password !== "e2e-fixture-password")
        throw new Error("Unexpected E2E sign-in");
      return {
        profile: { id: username, username, displayName: "Enterprise Settings Fixture" },
        tokenSet: { accessToken: "e2e-fixture-session", expiresAt: Date.now() + 600_000 },
      };
    },
  },
};
