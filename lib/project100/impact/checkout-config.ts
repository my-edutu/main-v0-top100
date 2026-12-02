import { bachsConfig, PRODUCTION_URL } from "@/lib/payments/bachs/config";

export function project100PaymentConfig(env: Record<string, string | undefined> = process.env) {
  const config = bachsConfig(env);
  const liveSite = ["https://top100afl.com", "https://www.top100afl.com"].includes(config.siteUrl);
  if (env.NODE_ENV === "production" && liveSite) {
    const secret = env.BACHS_PROJECT100_WEBHOOK_SECRET?.trim();
    if (config.apiBaseUrl !== PRODUCTION_URL || !config.organizationId || !secret ||
        secret === config.awardWebhookSecret || secret === config.magazineWebhookSecret) {
      throw new Error("Project100 live payment configuration is incomplete.");
    }
  }
  return config;
}

export function project100CheckoutConfig(env: Record<string, string | undefined> = process.env) {
  if (env.PROJECT100_CHECKOUT_ENABLED !== "true" || !env.BACHS_PROJECT100_WEBHOOK_SECRET?.trim()) return null;
  try {
    return project100PaymentConfig(env);
  } catch {
    return null;
  }
}
