import { describe, expect, it } from "vitest";
import { buildCheckoutRequest } from "@/lib/payments/bachs/checkout";
import { project100CheckoutEnabled, project100PaymentConfig } from "@/lib/project100/impact/checkout-config";
import { verifiedImpactPayment } from "@/lib/project100/impact/payment-evidence";
const config = {
  apiKey: "sk_sandbox_test",
  apiBaseUrl: "https://sandbox-api.bachs.io" as const,
  awardWebhookSecret: null,
  magazineWebhookSecret: null,
  organizationId: null,
  webhookToleranceSeconds: 300,
  checkoutHosts: new Set(["checkout.bachs.io"]),
  siteUrl: "https://www.top100afl.com",
};
describe("Project100 hosted contribution", () => {
  it("requires live credentials for the live site and can process callbacks after checkout closes", () => {
    const env = {
      NODE_ENV: "production", NEXT_PUBLIC_SITE_URL: "https://top100afl.com", BACHS_CHECKOUT_HOSTS: "checkout.bachs.io",
      BACHS_API_BASE_URL: "https://api.bachs.io", BACHS_API_KEY: "sk_live_test", BACHS_ORGANIZATION_ID: "org",
      BACHS_PROJECT100_WEBHOOK_SECRET: "fixture-secret", PROJECT100_CHECKOUT_ENABLED: "true",
    };
    expect(project100CheckoutEnabled({})).toBe(true);
    expect(project100CheckoutEnabled({ PROJECT100_CHECKOUT_ENABLED: "false" })).toBe(false);
    expect(() => project100PaymentConfig({ ...env, BACHS_API_BASE_URL: "https://sandbox-api.bachs.io", BACHS_API_KEY: "sk_sandbox_test" })).toThrow();
    expect(() => project100PaymentConfig({ ...env, BACHS_ORGANIZATION_ID: "" })).toThrow();
    expect(() => project100PaymentConfig({ ...env, BACHS_AWARD_WEBHOOK_SECRET: env.BACHS_PROJECT100_WEBHOOK_SECRET })).toThrow();
    expect(project100PaymentConfig({ ...env, PROJECT100_CHECKOUT_ENABLED: "false" }).organizationId).toBe("org");
  });
  it.each([
    { currency: "NGN", amountMinor: 125050, amount: "1250.50", billingCurrency: "NGN" },
    { currency: "USD", amountMinor: 250, amount: "2.50", billingCurrency: undefined },
  ] as const)("passes the chosen $currency amount to Bachs without deriving an exchange rate", ({ currency, amountMinor, amount, billingCurrency }) => {
    const request = buildCheckoutRequest({
      orderId: "contribution",
      attemptId: "contribution",
      idempotencyKey: "stable",
      reference: "AFL-P100-contribution",
      currency,
      adaptivePricing: currency === "USD",
      purpose: "afl_project100_support_v1",
      supportAmountMinor: amountMinor,
      customer: { email: "member@example.test" },
      config,
    });
    expect(request.pricing).toEqual({ currency, amount });
    expect(request.billing_currency).toBe(billingCurrency);
    expect(request.metadata.purpose).toBe("afl_project100_support_v1");
  });
  const contribution = {
    id: "donation",
    reference: "AFL-P100-donation",
    checkout_id: "checkout",
    amount_minor: 100000,
    currency: "NGN" as const,
  };
  const checkout = {
    checkout_id: "checkout",
    reference: "AFL-P100-donation",
    currency: "NGN",
    amount: "1000.00",
    metadata: {
      order_id: "donation",
      payment_attempt_id: "donation",
      purpose: "afl_project100_support_v1",
    },
    status: "completed",
    payment_status: "succeeded",
    charge: {
      payment_id: "charge",
      checkout_id: "checkout",
      reference: "AFL-P100-donation",
      status: "succeeded",
      currency: "NGN",
      amount_paid: "1000.00",
      refunds: [],
    },
  };
  it("accepts only authenticated checkout evidence matching the immutable contribution", () => {
    expect(verifiedImpactPayment(contribution, checkout)).toEqual({
      status: "paid",
      chargeId: "charge",
    });
    expect(
      verifiedImpactPayment(contribution, { ...checkout, amount: "999.99" })
        .status,
    ).toBe("needs_review");
    expect(
      verifiedImpactPayment(contribution, { ...checkout, currency: "USD" })
        .status,
    ).toBe("needs_review");
    expect(
      verifiedImpactPayment(contribution, {
        ...checkout,
        metadata: { ...checkout.metadata, purpose: "afl_award_fee_v1" },
      }).status,
    ).toBe("needs_review");
  });
  it("only allows a local-currency charge for an adaptive USD reservation", () => {
    const localCharge = { ...checkout.charge, currency: "XAF", amount_paid: "610000.00" };
    expect(verifiedImpactPayment(contribution, { ...checkout, charge: localCharge }).status).toBe("needs_review");
    expect(verifiedImpactPayment({ ...contribution, currency: "USD" }, {
      ...checkout, currency: "USD", charge: localCharge,
    }).status).toBe("paid");
  });
  it("keeps a processing payment retryable until final evidence arrives", () => {
    expect(verifiedImpactPayment(contribution, {
      ...checkout, status: "open", payment_status: "processing", charge: { status: "pending" },
    }).status).toBe("pending");
  });

  it("does not count refunds, disputes, pending checkout or a forged charge", () => {
    expect(
      verifiedImpactPayment(contribution, {
        ...checkout,
        status: "open",
        payment_status: "requires_payment_method",
        charge: null,
      }).status,
    ).toBe("pending");
    expect(
      verifiedImpactPayment(contribution, {
        ...checkout,
        charge: { ...checkout.charge, refunds: [{}] },
      }).status,
    ).toBe("needs_review");
    expect(
      verifiedImpactPayment(contribution, {
        ...checkout,
        charge: { ...checkout.charge, status: "disputed" },
      }).status,
    ).toBe("needs_review");
    expect(
      verifiedImpactPayment(contribution, {
        ...checkout,
        charge: { ...checkout.charge, reference: "some-other-payment" },
      }).status,
    ).toBe("needs_review");
  });
});
