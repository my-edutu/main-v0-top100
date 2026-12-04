"use client";

import { useEffect, useRef, useState } from "react";
import {
  impactMoney,
  type ImpactCurrency,
} from "@/lib/project100/impact/types";
import { impactRequest, LoadState } from "./shared";
import { useProject100Locale } from "./language";

const endpoint = "/api/member/project100/impact/withdrawals";
type Withdrawal = {
  id: string;
  purpose: string;
  payee: string;
  bank: string;
  last_four: string;
  handling: boolean;
  amount_minor: number;
  currency: ImpactCurrency;
  status: "voting" | "authorized" | "processing" | "paid" | "delivered" | "cancelled";
  donors: number;
  approvals: number;
  eligible: boolean;
  vote: boolean | null;
};
const statusLabels = {
  voting: "Voting open",
  authorized: "Authorized for payment",
  processing: "Payment in progress",
  paid: "Payment recorded",
  delivered: "Delivery confirmed",
  cancelled: "Cancelled",
};

export function WithdrawalPanel({
  groupId,
  admin = false,
}: {
  groupId: string;
  admin?: boolean;
}) {
  const { t } = useProject100Locale();
  const [items, setItems] = useState<Withdrawal[] | null>(null),
    [pending, setPending] = useState(false);
  const [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [attempt, setAttempt] = useState(0);
  const [canRequest, setCanRequest] = useState(false);
  const [bankDetails, setBankDetails] = useState<{
    id: string;
    number: string;
  } | null>(null);
  const requestKey = useRef({ signature: "", id: "" });
  useEffect(() => {
    const controller = new AbortController();
    impactRequest(endpoint + "?group=" + groupId, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) {
          setItems(data.requests);
          setCanRequest(data.canRequest);
          setError("");
        }
      })
      .catch((cause) => {
        if (!controller.signal.aborted) setError(cause.message);
      });
    return () => controller.abort();
  }, [groupId, attempt]);

  async function change(input: Record<string, unknown>, message: string) {
    setPending(true);
    setError("");
    setNotice("");
    try {
      await impactRequest(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ groupId, ...input }),
      });
      setNotice(message);
      setBankDetails(null);
      setItems(null);
      setAttempt((value) => value + 1);
      return true;
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not save the change.",
      );
      return false;
    } finally {
      setPending(false);
    }
  }
  if (!items)
    return (
      <LoadState
        loading={!error}
        error={error}
        retry={() => {
          setError("");
          setAttempt((value) => value + 1);
        }}
      />
    );
  if (!admin && !canRequest && !items.length) return null;
  return (
    <section className="p100-panel space-y-4">
      <h2>{t("Community withdrawals")}</h2>
      <p className="p100-muted">
        {t(
          "Each confirmed donor at the time of the request gets one vote, regardless of donation size. At least 70% of all those donors must approve the payee, purpose and amount before staff can release funds.",
        )}
      </p>
      {admin && (
        <p className="p100-fine">
          The elected group head submits the bank details from Give in their
          community. Once donors approve, staff receive a notification to pay
          manually through Bachs.
        </p>
      )}
      {canRequest && (
        <form
          className="p100-admin-form"
          onSubmit={async (event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const draft = Object.fromEntries(new FormData(form));
            const signature = JSON.stringify([groupId, draft]);
            if (requestKey.current.signature !== signature)
              requestKey.current = { signature, id: crypto.randomUUID() };
            if (
              await change(
                { ...draft, id: requestKey.current.id, action: "request" },
                "Donors can now review the request.",
              )
            ) {
              form.reset();
              requestKey.current = { signature: "", id: "" };
            }
          }}
        >
          <h3>{t("Request a withdrawal")}</h3>
          <div className="p100-form-grid">
            <label>
              {t("Amount")}
              <input
                required
                name="amount"
                inputMode="decimal"
                pattern="[0-9]+([.][0-9]{1,2})?"
              />
            </label>
            <label>
              {t("Currency")}
              <select name="currency">
                <option>NGN</option>
                <option>USD</option>
              </select>
            </label>
          </div>
          <label>
            {t("Receiving account name")}
            <input name="payee" required minLength={2} maxLength={150} />
          </label>
          <label>
            {t("Bank name")}
            <input name="bank" required minLength={2} maxLength={150} />
          </label>
          <label>
            {t("Account number or IBAN")}
            <input
              name="account"
              autoComplete="off"
              required
              pattern="[A-Za-z0-9]{6,34}"
              maxLength={34}
            />
          </label>
          <label>
            {t("What will this pay for?")}
            <textarea name="purpose" required minLength={5} maxLength={500} />
          </label>
          <p className="p100-fine">
            {t(
              "Donors see the account name, bank, last four digits and purpose. Only the staff member handling the approved Bachs payment can open the full account number. Keep children’s personal details out of the request.",
            )}
          </p>
          <button className="p100-primary" disabled={pending}>
            {t("Request donor approval")}
          </button>
        </form>
      )}
      {items.length === 0 && <p>{t("No withdrawal requests yet.")}</p>}
      {items.map((item) => {
        const required = Math.ceil((item.donors * 7) / 10);
        return (
          <article className="space-y-2 border-t pt-3" key={item.id}>
            <h3>
              {impactMoney(item.amount_minor, item.currency)} · {item.payee}
            </h3>
            <p>{item.purpose}</p>
            <p className="text-sm">
              {item.bank} · •••• {item.last_four}
            </p>
            <p className="p100-fine">
              {t(statusLabels[item.status])} ·{" "}
              {t("{yes} of {total} donors approved. {needed} required.", {
                yes: item.approvals,
                total: item.donors,
                needed: required,
              })}
            </p>
            {item.status === "voting" && item.eligible && (
              <div className="p100-actions">
                <button
                  className="p100-secondary"
                  aria-pressed={item.vote === true}
                  disabled={pending || item.vote === true}
                  onClick={() =>
                    change(
                      { action: "vote", id: item.id, approve: true },
                      "Vote saved.",
                    )
                  }
                >
                  {t(item.vote === true ? "You approved" : "Approve")}
                </button>
                <button
                  className="p100-secondary"
                  aria-pressed={item.vote === false}
                  disabled={pending || item.vote === false}
                  onClick={() =>
                    change(
                      { action: "vote", id: item.id, approve: false },
                      "Vote saved.",
                    )
                  }
                >
                  {t(item.vote === false ? "You declined" : "Decline")}
                </button>
              </div>
            )}
            {admin && item.status === "voting" && (
              <div className="p100-actions">
                <button
                  className="p100-secondary"
                  disabled={pending}
                  onClick={() =>
                    change(
                      { action: "cancel", id: item.id },
                      "Request cancelled.",
                    )
                  }
                >
                  Cancel request
                </button>
              </div>
            )}
            {admin && item.status === "authorized" && (
              <button
                className="p100-primary"
                disabled={pending}
                onClick={() =>
                  change(
                    { action: "claim", id: item.id },
                    "Payment assigned to you.",
                  )
                }
              >
                Handle Bachs payment
              </button>
            )}
            {admin && item.status === "processing" && item.handling && (
              <>
                <button
                  className="p100-secondary"
                  onClick={async () => {
                    try {
                      const data = await impactRequest(
                        "/api/admin/project100/impact/group-profile?group=" +
                          groupId +
                          "&withdrawal=" +
                          item.id,
                      );
                      setBankDetails({ id: item.id, number: data.account });
                    } catch (cause) {
                      setError(
                        cause instanceof Error
                          ? cause.message
                          : "Could not open receiving account.",
                      );
                    }
                  }}
                >
                  View receiving account
                </button>
                {bankDetails?.id === item.id && (
                  <p className="tabular-nums">
                    {item.payee} · {item.bank} · {bankDetails.number}
                  </p>
                )}
                <form
                  className="p100-admin-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void change(
                      {
                        action: "paid",
                        id: item.id,
                        reference: new FormData(event.currentTarget).get(
                          "reference",
                        ),
                      },
                      "Payment recorded.",
                    );
                  }}
                >
                  <p>
                    Pay this account manually in Bachs. Check Bachs for an
                    existing transfer before retrying. After it succeeds, record
                    its reference here. When the school or family confirms delivery, add the receipt to this request.
                  </p>
                  <label>
                    Completed transfer reference
                    <input
                      name="reference"
                      required
                      minLength={5}
                      maxLength={200}
                    />
                  </label>
                  <button className="p100-primary" disabled={pending}>
                    Record completed payment
                  </button>
                </form>
              </>
            )}
            {admin && item.status==="paid" && <form className="p100-admin-form" onSubmit={event=>{
              event.preventDefault();
              void change({action:"delivered",id:item.id,evidence:new FormData(event.currentTarget).get("evidence")},"Delivery confirmed");
            }}>
              <label>Receipt or evidence for the full approved amount<input name="evidence" required minLength={5} maxLength={1000}/></label>
              <button className="p100-secondary" disabled={pending}>Confirm school support delivered</button>
            </form>}
          </article>
        );
      })}
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{t(notice)}</p>}
    </section>
  );
}
