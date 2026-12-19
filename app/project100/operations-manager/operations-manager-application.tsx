"use client";

import Link from "next/link";
import Image from "@/components/safe-image";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CheckCircle2, LoaderCircle, LockKeyhole } from "lucide-react";
import { project100SignInFor } from "@/lib/project100/guest-access";

type Community = { id: string; name: string; country: string; state: string | null };
type Application = {
  id: string; status: "pending" | "approved" | "rejected" | "replaced";
  experience: string; coordinationPlan: string; eligibilityPlan: string; impactPost: string;
  availability: string; commitments: Commitments;
  whatsappInviteUrl: string | null; emailSent: boolean; emailError: string | null;
  createdAt: string;
};
type PageData = { community: Community | null; application: Application | null };
type LoadState = "loading" | "ready" | "signed-out" | "error";
type Commitments = {
  fundraise: boolean; fair_selection: boolean; organise: boolean; regular_updates: boolean;
  tag_top100: boolean; photo_story_permission: boolean; monthly_report: boolean;
};
const emptyCommitments: Commitments = {
  fundraise: false, fair_selection: false, organise: false, regular_updates: false,
  tag_top100: false, photo_story_permission: false, monthly_report: false,
};

const endpoint = "/api/member/project100/impact/operations-manager";
const signInHref = project100SignInFor("/project100/operations-manager");

export function OperationsManagerApplication() {
  const [page, setPage] = useState<LoadState>("loading");
  const [data, setData] = useState<PageData | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [experience, setExperience] = useState("");
  const [coordinationPlan, setCoordinationPlan] = useState("");
  const [eligibilityPlan, setEligibilityPlan] = useState("");
  const [impactPost, setImpactPost] = useState("");
  const [availability, setAvailability] = useState("");
  const [commitments, setCommitments] = useState<Commitments>(emptyCommitments);
  const [started, setStarted] = useState(false);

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
        setEligibilityPlan(application.eligibilityPlan ?? "");
        setImpactPost(application.impactPost ?? "");
        setAvailability(application.availability);
        setCommitments({ ...emptyCommitments, ...application.commitments });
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
    if (!started) return;
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load, started]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !data?.community) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ groupId: data.community.id, experience, coordinationPlan, eligibilityPlan, impactPost, availability, commitments }),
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
    <main className="min-h-screen bg-[#faf8f3] text-[#171412]">
      <div className={started ? "mx-auto max-w-2xl space-y-5 px-4 py-8 sm:py-12" : "min-h-[calc(100svh-4.5rem)]"}>
        {!started ? (
          <section className="flex min-h-[calc(100svh-4.5rem)] flex-col bg-[#faf8f3] lg:mx-auto lg:min-h-[calc(100svh-4.5rem)] lg:max-w-7xl lg:flex-row">
            <div className="relative h-[42svh] min-h-64 w-full shrink-0 overflow-hidden bg-stone-200 lg:h-auto lg:min-h-[calc(100svh-4.5rem)] lg:w-1/2">
              <Image
                src="/project100/outreach/17-delta.webp"
                alt="Project100 volunteers and students gathered outside a school"
                fill
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-cover"
                fetchPriority="high"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-stone-950/75 via-stone-950/10 to-transparent" />
              <Link href="/project100" className="absolute left-5 top-4 inline-flex min-h-10 items-center rounded-full border border-white/50 px-4 text-sm font-medium underline-offset-4 backdrop-blur-sm hover:underline sm:left-8 sm:top-6" style={{ backgroundColor: "rgba(0, 0, 0, 0.55)", color: "#ffffff" }}>Project100 home</Link>
              <p className="absolute bottom-4 left-5 rounded-full border border-white/40 bg-black/20 px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-white backdrop-blur-sm sm:bottom-5 sm:left-6">Project100 · Community leadership</p>
            </div>
            <div className="flex min-h-[calc(58svh-4.5rem)] flex-1 flex-col justify-between gap-8 px-5 py-7 sm:px-8 sm:py-9 lg:min-h-[calc(100svh-4.5rem)] lg:justify-center lg:px-12 xl:px-16">
              <div className="space-y-3">
                <h1 className="text-3xl font-semibold tracking-tight text-stone-950 sm:text-4xl">Help your community move forward</h1>
                <p className="max-w-xl text-sm leading-6 text-stone-700 sm:text-base">Operations Managers help members stay connected, share updates and follow up on agreed tasks, including across countries. Current Project100 members can apply to support their community leader. Admins review every application; applying does not appoint you.</p>
              </div>
              <button
                type="button"
                onClick={() => setStarted(true)}
                className="inline-flex min-h-12 w-full items-center justify-center rounded-xl px-6 text-sm font-semibold shadow-sm transition-colors hover:bg-orange-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600 focus-visible:ring-offset-2 sm:w-auto"
                style={{ backgroundColor: "#c2410c", color: "#ffffff" }}
              >
                Get started
              </button>
            </div>
          </section>
        ) : <>
        <Link href="/project100" className="inline-flex min-h-11 items-center text-sm font-medium text-orange-800 underline underline-offset-4">Project100 home</Link>
        <header className="space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Become an Operations Manager</h1>
        </header>

        <section className="space-y-5 bg-transparent p-0" aria-live="polite">
          {page === "loading" && <p className="flex items-center gap-2 text-sm text-stone-600"><LoaderCircle size={18} className="animate-spin motion-reduce:animate-none" />Loading your community…</p>}
          {page === "signed-out" && <div className="space-y-3"><div className="flex items-center gap-2"><LockKeyhole size={18} aria-hidden="true" /><h2 className="text-lg font-medium">Sign in to apply</h2></div><p className="text-sm leading-6 text-stone-700">Use the Project100 account you used to join your community. We check your membership before we accept the form.</p><Link href={signInHref} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#171412] px-5 text-sm font-medium text-white">Sign in to Project100</Link></div>}
          {page === "error" && <div role="alert" className="space-y-3"><p className="text-sm text-rose-800">{error}</p><button type="button" onClick={() => void load()} className="min-h-11 rounded-xl border px-4 text-sm font-medium">Try again</button></div>}
          {page === "ready" && data && !data.community && <div className="space-y-2"><h2 className="text-lg font-medium">Join a community first</h2><p className="text-sm leading-6 text-stone-700">This account does not have an active Project100 community yet. Join your community, then return to this form.</p><Link href="/dashboard/me/project100-scholarship" className="inline-flex min-h-11 items-center text-sm font-medium text-orange-800 underline underline-offset-4">Open Project100</Link></div>}
          {page === "ready" && data?.community && data.application?.status === "approved" && <div className="space-y-4"><div className="flex items-start gap-3"><CheckCircle2 size={22} className="mt-0.5 shrink-0 text-emerald-700" aria-hidden="true" /><div><h2 className="text-lg font-medium">Congratulations — you’ve been selected</h2><p className="mt-1 text-sm leading-6 text-stone-700">You are the Operations Manager for {data.community.name}. Join the private leaders’ WhatsApp group below.</p></div></div>{data.application.whatsappInviteUrl ? <a href={data.application.whatsappInviteUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center justify-center rounded-xl bg-[#171412] px-5 text-sm font-medium text-white">Join the leaders’ group</a> : <p className="text-sm text-amber-800">Your appointment is saved. Contact the Top100 team for the leaders group invite.</p>}{!data.application.emailSent && <p className="text-sm text-amber-800">{data.application.emailError || "Your appointment is saved. The email could not be confirmed yet."}</p>}</div>}
          {page === "ready" && data?.community && data.application?.status === "pending" && <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4"><h2 className="font-medium">Application received</h2><p className="mt-1 text-sm leading-6 text-stone-700">The Top100 team will review your application. We’ll email you if you are selected.</p></div>}
          {page === "ready" && data?.community && data.application?.status === "replaced" && <div role="status" className="rounded-xl border border-stone-200 bg-stone-50 p-4"><h2 className="font-medium">This appointment has ended</h2><p className="mt-1 text-sm leading-6 text-stone-700">You can apply again if you would like to serve another term.</p></div>}
          {page === "ready" && data?.community && (!data.application || data.application.status === "rejected" || data.application.status === "replaced") && <>
            <div className="rounded-xl bg-stone-50 p-4"><p className="text-sm text-stone-600">Your community</p><p className="mt-1 font-medium">{data.community.name}</p><p className="text-sm text-stone-600">{data.community.state ? `${data.community.state}, ` : ""}{data.community.country}</p></div>
            <form onSubmit={submit} className="space-y-8">
              <label className="grid gap-3 text-sm font-medium leading-6">
                <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-orange-800"><span className="grid size-7 place-items-center rounded-full bg-orange-100 text-sm tracking-normal">1</span>Your experience</span>
                <span>Tell us about work you have done that could help Project100. What did you do, and what changed?</span>
                <textarea required minLength={20} maxLength={2000} rows={4} value={experience} onChange={event => setExperience(event.target.value)} className="w-full rounded-2xl border-0 bg-white px-4 py-4 text-base font-normal leading-6 shadow-sm ring-1 ring-stone-200 placeholder:text-stone-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500" placeholder="You can write about fundraising, finding people, organising, or sharing updates." />
              </label>
              <label className="grid gap-3 text-sm font-medium leading-6">
                <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-orange-800"><span className="grid size-7 place-items-center rounded-full bg-orange-100 text-sm tracking-normal">2</span>Your first 90 days</span>
                <span>What activities would you organise in your first 3 months? How would you raise funds using Project100’s approved ways to collect funds?</span>
                <textarea required minLength={50} maxLength={2500} rows={5} value={coordinationPlan} onChange={event => setCoordinationPlan(event.target.value)} className="w-full rounded-2xl border-0 bg-white px-4 py-4 text-base font-normal leading-6 shadow-sm ring-1 ring-stone-200 placeholder:text-stone-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500" placeholder="Give a simple plan with activities and fundraising steps." />
                <span className="text-xs font-normal leading-5 text-stone-500">At least 50 characters.</span>
              </label>
              <label className="grid gap-3 text-sm font-medium leading-6">
                <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-orange-800"><span className="grid size-7 place-items-center rounded-full bg-orange-100 text-sm tracking-normal">3</span>Finding the right people</span>
                <span>How would you use the agreed rules to find people who need support, check nominations with your community leader, and keep the process fair?</span>
                <textarea required minLength={30} maxLength={2500} rows={5} value={eligibilityPlan} onChange={event => setEligibilityPlan(event.target.value)} className="w-full rounded-2xl border-0 bg-white px-4 py-4 text-base font-normal leading-6 shadow-sm ring-1 ring-stone-200 placeholder:text-stone-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500" placeholder="Explain how you would check the facts and treat each person fairly." />
                <span className="text-xs font-normal leading-5 text-stone-500">At least 30 characters.</span>
              </label>
              <label className="grid gap-3 text-sm font-medium leading-6">
                <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-orange-800"><span className="grid size-7 place-items-center rounded-full bg-orange-100 text-sm tracking-normal">4</span>A sample impact post</span>
                <span>Write a short example post about approved Project100 work. Keep it truthful and show how you would tag Top100 Africa Future Leaders’ official account.</span>
                <textarea required minLength={20} maxLength={1200} rows={4} value={impactPost} onChange={event => setImpactPost(event.target.value)} className="w-full rounded-2xl border-0 bg-white px-4 py-4 text-base font-normal leading-6 shadow-sm ring-1 ring-stone-200 placeholder:text-stone-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500" placeholder="Write the post as you would share it. Do not include anyone’s private details." />
              </label>
              <label className="grid gap-3 text-sm font-medium leading-6">
                <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-orange-800"><span className="grid size-7 place-items-center rounded-full bg-orange-100 text-sm tracking-normal">5</span>Your time</span>
                <span>How many hours can you give each week? Include your time zone and how you will send a monthly progress update.</span>
                <input required minLength={5} maxLength={300} value={availability} onChange={event => setAvailability(event.target.value)} className="min-h-14 w-full rounded-2xl border-0 bg-white px-4 text-base font-normal shadow-sm ring-1 ring-stone-200 placeholder:text-stone-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500" placeholder="For example: 3 hours each week · GMT+1 · update at month end" />
              </label>
              <fieldset className="space-y-3">
                <legend className="text-base font-semibold">Please agree to each responsibility</legend>
                <p className="text-sm leading-6 text-stone-600">These are part of the Operations Manager role. You must agree to each one to apply.</p>
                <div className="space-y-2">
                  {([
                    ["fundraise", "I will help plan fundraising and use Project100’s approved ways to collect funds."],
                    ["fair_selection", "I will use the agreed criteria to find people who need support and check nominations with the community leader."],
                    ["organise", "I will organise activities and help members stay involved."],
                    ["regular_updates", "I will share regular, truthful updates about the work and funds raised."],
                    ["tag_top100", "I agree to post about approved Project100 impact and tag Top100 Africa Future Leaders’ official account."],
                    ["photo_story_permission", "I will only share photos or stories when permission is given and Project100 guidance allows it."],
                    ["monthly_report", "I will send a progress update each month."],
                  ] as const).map(([key, statement]) => <label key={key} className="flex items-start gap-3 rounded-xl bg-orange-50 px-4 py-3 text-sm leading-6 text-stone-800"><input required type="checkbox" checked={commitments[key]} onChange={event => setCommitments(current => ({ ...current, [key]: event.target.checked }))} className="mt-1 size-4 shrink-0 accent-orange-700" /><span>{statement}</span></label>)}
                </div>
                <label className="flex items-start gap-3 rounded-xl bg-stone-100 px-4 py-3 text-sm leading-6 text-stone-800"><input required type="checkbox" className="mt-1 size-4 shrink-0 accent-orange-700" /><span>I am a member of this community. I understand admins choose the manager and sending this form does not appoint me.</span></label>
              </fieldset>
              {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
              <button disabled={busy} className="inline-flex min-h-12 w-full items-center justify-center rounded-xl px-5 text-sm font-semibold shadow-sm transition-colors hover:bg-orange-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto" style={{ backgroundColor: "#c2410c", color: "#ffffff" }}>{busy ? "Sending application…" : data.application ? "Apply again" : "Send application"}</button>
            </form>
          </>}
        </section>
        </>}
      </div>
    </main>
  );
}
