"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CheckCircle2, LoaderCircle, LockKeyhole } from "lucide-react";
import { project100SignInFor } from "@/lib/project100/guest-access";

type Community = { id: string; name: string; country: string; state: string | null };
type Application = {
  id: string; status: "pending" | "approved" | "rejected" | "replaced";
  experience: string; coordinationPlan: string; availability: string;
  whatsappInviteUrl: string | null; emailSent: boolean; emailError: string | null;
  createdAt: string;
};
type PageData = { community: Community | null; application: Application | null };
type LoadState = "loading" | "ready" | "signed-out" | "error";

const endpoint = "/api/member/project100/impact/operations-manager";
const signInHref = project100SignInFor("/project100/operations-manager");

export function OperationsManagerApplication() {
  const [page, setPage] = useState<LoadState>("loading");
  const [data, setData] = useState<PageData | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [experience, setExperience] = useState("");
  const [coordinationPlan, setCoordinationPlan] = useState("");
  const [availability, setAvailability] = useState("");

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await fetch(endpoint, { cache: "no-store", signal });
      const body = await response.json().catch(() => ({}));
      if (response.status === 401) {
        setPage("signed-out");
        return;
      }
      if (!response.ok) throw new Error(body.message || "We could not load the application.");
      setData(body as PageData);
      const application = (body as PageData).application;
      if (application) {
        setExperience(application.experience);
        setCoordinationPlan(application.coordinationPlan);
        setAvailability(application.availability);
      }
      setError("");
      setPage("ready");
    } catch (cause) {
      if (signal?.aborted) return;
      setError(cause instanceof Error ? cause.message : "We could not load the application.");
      setPage("error");
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !data?.community) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ groupId: data.community.id, experience, coordinationPlan, availability }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.message || "We could not save your application.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "We could not save your application.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#faf8f3] px-4 py-8 text-[#171412] sm:py-12">
      <div className="mx-auto max-w-2xl space-y-5">
        <Link href="/project100" className="inline-flex min-h-11 items-center text-sm font-medium text-orange-800 underline underline-offset-4">Project100 home</Link>
        <header className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-orange-700">Project100 · Community leadership</p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Become an Operations Manager</h1>
          <p className="max-w-xl text-sm leading-6 text-stone-700 sm:text-base">Help your community stay organised, share updates and work together. This form is for current Project100 members, including members leading communities outside Nigeria. The role supports the elected community leader.</p>
        </header>

        <section className="space-y-5 rounded-2xl border border-stone-200 bg-white p-5 sm:p-7" aria-live="polite">
          {page === "loading" && <p className="flex items-center gap-2 text-sm text-stone-600"><LoaderCircle size={18} className="animate-spin motion-reduce:animate-none" />Loading your community…</p>}
          {page === "signed-out" && <div className="space-y-3"><div className="flex items-center gap-2"><LockKeyhole size={18} aria-hidden="true" /><h2 className="text-lg font-medium">Sign in to apply</h2></div><p className="text-sm leading-6 text-stone-700">Use the Project100 account you used to join your community. We check your membership before we accept the form.</p><Link href={signInHref} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#171412] px-5 text-sm font-medium text-white">Sign in to Project100</Link></div>}
          {page === "error" && <div role="alert" className="space-y-3"><p className="text-sm text-rose-800">{error}</p><button type="button" onClick={() => void load()} className="min-h-11 rounded-xl border px-4 text-sm font-medium">Try again</button></div>}
          {page === "ready" && data && !data.community && <div className="space-y-2"><h2 className="text-lg font-medium">Join a community first</h2><p className="text-sm leading-6 text-stone-700">This account does not have an active Project100 community yet. Join your community, then return to this form.</p><Link href="/dashboard/me/project100-scholarship" className="inline-flex min-h-11 items-center text-sm font-medium text-orange-800 underline underline-offset-4">Open Project100</Link></div>}
          {page === "ready" && data?.community && data.application?.status === "approved" && <div className="space-y-4"><div className="flex items-start gap-3"><CheckCircle2 size={22} className="mt-0.5 shrink-0 text-emerald-700" aria-hidden="true" /><div><h2 className="text-lg font-medium">Congratulations — you’ve been selected</h2><p className="mt-1 text-sm leading-6 text-stone-700">You are the Operations Manager for {data.community.name}. Join the private leaders’ WhatsApp group below.</p></div></div>{data.application.whatsappInviteUrl ? <a href={data.application.whatsappInviteUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center justify-center rounded-xl bg-[#171412] px-5 text-sm font-medium text-white">Join the leaders’ group</a> : <p className="text-sm text-amber-800">Your appointment is saved. Contact the Top100 team for the leaders group invite.</p>}{!data.application.emailSent && <p className="text-sm text-amber-800">{data.application.emailError || "Your appointment is saved. The email could not be confirmed yet."}</p>}</div>}
          {page === "ready" && data?.community && data.application?.status === "pending" && <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4"><h2 className="font-medium">Application received</h2><p className="mt-1 text-sm leading-6 text-stone-700">The Top100 team will review your application. We’ll email you if you are selected.</p></div>}
          {page === "ready" && data?.community && data.application?.status === "replaced" && <div role="status" className="rounded-xl border border-stone-200 bg-stone-50 p-4"><h2 className="font-medium">This appointment has ended</h2><p className="mt-1 text-sm leading-6 text-stone-700">You can apply again if you would like to serve another term.</p></div>}
          {page === "ready" && data?.community && (!data.application || data.application.status === "rejected" || data.application.status === "replaced") && <>
            <div className="rounded-xl bg-stone-50 p-4"><p className="text-sm text-stone-600">Your community</p><p className="mt-1 font-medium">{data.community.name}</p><p className="text-sm text-stone-600">{data.community.state ? `${data.community.state}, ` : ""}{data.community.country}</p></div>
            <form onSubmit={submit} className="space-y-5">
              <label className="grid gap-2 text-sm font-medium">What experience or skills would help you in this role?
                <textarea required minLength={20} maxLength={2000} rows={4} value={experience} onChange={event => setExperience(event.target.value)} className="w-full rounded-xl border border-stone-300 px-3 py-3 text-base font-normal leading-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500" placeholder="You can include volunteering, organising, communication or project work." />
                <span className="text-xs font-normal text-stone-600">At least 20 characters.</span>
              </label>
              <label className="grid gap-2 text-sm font-medium">How would you help members stay connected and move work forward, including members abroad?
                <textarea required minLength={30} maxLength={2500} rows={5} value={coordinationPlan} onChange={event => setCoordinationPlan(event.target.value)} className="w-full rounded-xl border border-stone-300 px-3 py-3 text-base font-normal leading-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500" placeholder="Tell us how you would share updates, listen to members and follow up on agreed tasks." />
                <span className="text-xs font-normal text-stone-600">At least 30 characters.</span>
              </label>
              <label className="grid gap-2 text-sm font-medium">How much time can you give each week? Include your time zone.
                <input required minLength={5} maxLength={300} value={availability} onChange={event => setAvailability(event.target.value)} className="min-h-12 w-full rounded-xl border border-stone-300 px-3 text-base font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500" placeholder="For example: 3 hours a week · GMT+1" />
              </label>
              <label className="flex items-start gap-3 text-sm leading-6 text-stone-700"><input required type="checkbox" className="mt-1 size-4 accent-orange-700" /><span>I confirm I belong to this community. I understand that an admin reviews applications and that submitting this form does not appoint me.</span></label>
              {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
              <button disabled={busy} className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-[#171412] px-5 text-sm font-medium text-white disabled:opacity-60 sm:w-auto">{busy ? "Sending application…" : data.application ? "Apply again" : "Send application"}</button>
            </form>
          </>}
        </section>
        <p className="text-xs leading-5 text-stone-600">Your answers are shared with Top100 admins who review community leadership applications.</p>
      </div>
    </main>
  );
}
