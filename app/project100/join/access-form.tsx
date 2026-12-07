"use client";

import { ArrowRight, Menu, ChevronRight } from "lucide-react";
import { useState, useSyncExternalStore, type FormEvent } from "react";
import Link from "next/link";
import Image from "@/components/safe-image";
import { project100AccessEndpoint, isProject100Token } from "@/lib/project100/guest-access";

import AfricaFutureLeadersLogo from "@/app/components/AfricaFutureLeadersLogo";
import { RESIDENCE_OPTIONS } from "@/lib/project100/impact/countries";

const copy = {
  en: {
    title: "Join Project100 as a guest", subtitle: "Guests from anywhere can help children return to school through a Project100 community.",
    name: "Full name", email: "Email address", referral: "Referral code (optional)",
    join: "Email me a verification link", signIn: "Email me a sign-in link",
    change: "Change email", requestNew: "Request a new link", returningCopy: "Use the email you joined your community with.", referralToggle: "Have a referral code?", joinTab: "Join",
    signInLabel: "Sign in", joinLabel: "Join Project100",
    top100: "Sign in as a Top100 awardee", verify: "Verify your email", verifyCopy: "Continue to open your Project100 dashboard.",
    proceed: "Continue to Project100", busy: "Please wait…", sent: "Check your inbox",
    sentCopy: "If this email can access Project100, you’ll receive a link that works once and expires in 15 minutes.",
    genericError: "That didn’t go through. Please try again.",
    signupNotice: "Your name may be visible to other Project100 participants when you take part.",
  },
  fr: {
    title: "Rejoindre Project100 en tant qu’invité", subtitle: "D’où que vous veniez, aidez les enfants à retourner à l’école avec une communauté Project100.",
    name: "Nom complet", email: "Adresse e-mail", referral: "Code de parrainage (facultatif)",
    join: "Recevoir un lien de vérification", signIn: "Recevoir un lien de connexion",
    change: "Modifier l’adresse e-mail", requestNew: "Demander un nouveau lien", returningCopy: "Utilisez l’adresse e-mail associée à votre communauté.", referralToggle: "Vous avez un code de parrainage ?", joinTab: "S’inscrire",
    signInLabel: "Se connecter", joinLabel: "Rejoindre Project100",
    top100: "Se connecter en tant que lauréat Top100", verify: "Vérifiez votre adresse e-mail", verifyCopy: "Continuez pour accéder à votre tableau de bord Project100.",
    proceed: "Accéder à Project100", busy: "Veuillez patienter…", sent: "Consultez votre boîte de réception",
    sentCopy: "Si cette adresse permet d’accéder à Project100, vous recevrez un lien à usage unique valable 15 minutes.",
    genericError: "Une erreur est survenue. Veuillez réessayer.",
    signupNotice: "Votre nom peut être visible par les autres participants lorsque vous prenez part à Project100.",
  },
};

function subscribe(listener: () => void) {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
}
const readHash = () => location.hash;
const emptyHash = () => "";

export function Project100AccessForm({ startWithSignIn, destination, initialLanguage, startAsOrganisation = false, initialName = "", initialEmail = "" }: { initialName?: string; initialEmail?: string; startAsOrganisation?: boolean; startWithSignIn: boolean; destination: string; initialLanguage: "en" | "fr" }) {
  const hash = useSyncExternalStore(subscribe, readHash, emptyHash);
  const params = new URLSearchParams(hash.slice(1));
  const verify = params.get("verify");
  const [language, setLanguage] = useState(initialLanguage);
  const [join, setJoin] = useState(!startWithSignIn);
  const [referral, setReferral] = useState<string | null>(null);
  const [orgMode, setOrgMode] = useState(startAsOrganisation);
  const [organisation, setOrganisation] = useState("");
  const [country, setCountry] = useState("");
  const [name, setName] = useState(initialName);
  const [email, setEmail] = useState(initialEmail);
  const [state, setState] = useState<"ready" | "busy" | "sent">("ready");
  const [error, setError] = useState("");
  const t = copy[language];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state === "busy") return;
    setState("busy");
    setError("");
    const body = verify ? { action: "verify", token: verify } : join
      ? { action: "join", next: destination, language, name, email, country, ...(orgMode ? { organisation } : {}), referral: (referral ?? params.get("ref") ?? "").trim() || undefined }
      : { action: "sign-in", next: destination, language, email };
    try {
      const response = await fetch(project100AccessEndpoint, {
        signal: AbortSignal.timeout(20000), method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) {
        if (result.code === "awardee_sign_in") throw new Error(language === "fr" ? "Cette adresse e-mail figure dans les dossiers de Top100. Utilisez le bouton de connexion Top100 ci-dessous." : "This email is on file with Top100. Use the Top100 sign-in button below.");
        const messages = language === "fr" ? {
          400: "Vérifiez les informations saisies.",
          403: verify ? "Ce lien a expiré ou a déjà été utilisé. Demandez un nouveau lien." : "Ce code de parrainage est indisponible. Retirez-le pour vous inscrire et choisir votre communauté.",
          429: "Trop de tentatives. Réessayez dans quelques minutes.",
          503: "La connexion est momentanément indisponible. Réessayez dans quelques minutes.",
        } : {};
        throw new Error(messages[response.status as keyof typeof messages] || result.message || result.error || t.genericError);
      }
      if (result.signedIn) {
        window.location.replace(destination);
        return;
      }
      setState("sent");
    } catch (cause) {
      setError(cause instanceof Error && ["TypeError", "SyntaxError", "TimeoutError", "AbortError"].includes(cause.name) ? t.genericError : cause instanceof Error && cause.message ? cause.message : t.genericError);
      setState("ready");
    }
  }

  function reset(nextJoin: boolean) {
    if (verify) location.hash = "";
    setState("ready");
    setError("");
    setJoin(nextJoin);
  }

  return (
    <div className="p100-guest-entry" lang={language}>
      <header className="p100-entry-bar">
        <Link href="/"><AfricaFutureLeadersLogo className="h-10" /></Link>
        <details className="p100-entry-menu"><summary aria-label="Menu"><Menu size={21} /> Menu</summary>
          <nav aria-label="Project100"><a href="mailto:partnership@top100afl.com?subject=Project100%20support">{language === "fr" ? "Contacter l’assistance" : "Contact support"}</a>
            <Link href="/dashboard/me/project100-scholarship/give">{language === "fr" ? "Faire un don" : "Donate"}</Link></nav>
        </details>
      </header>
      <section className="p100-guest-entry-card" aria-labelledby="project100-entry-title">
        <div className="p100-guest-entry-cover">
          <Image src="/project100/outreach/17-delta.webp" alt="" fill sizes="(max-width: 500px) 92vw, 460px" className="object-cover" />
          <span>Project100<br />Scholarship</span>
        </div>
        <div className="p100-guest-entry-body">
          <div className="p100-guest-entry-heading">
            <span>{language === "fr" ? "Langue" : "Language"}</span>
            <label><span className="sr-only">Language / Langue</span><select disabled={state === "busy"} value={language} onChange={event => setLanguage(event.target.value === "fr" ? "fr" : "en")}>
              <option value="en" lang="en">English</option><option value="fr" lang="fr">Français</option>
            </select></label>
          </div>
          {!verify && state !== "sent" && <div className="p100-entry-modes" role="group" aria-label={language === "fr" ? "Accès à Project100" : "Project100 access"}>
            <button disabled={state === "busy"} aria-pressed={join} onClick={() => reset(true)}>{t.joinTab}</button>
            <button disabled={state === "busy"} aria-pressed={!join} onClick={() => reset(false)}>{t.signInLabel}</button>
          </div>}
          <header className="p100-entry-intro" aria-live="polite">
            {state === "sent" && <Image unoptimized className="p100-inbox-art" src="/project100/inbox.svg" alt="" width="116" height="82" />}
            <h1 id="project100-entry-title">{verify ? t.verify : state === "sent" ? t.sent : join ? t.title : t.signInLabel}</h1>
            {state === "sent" && <strong>{email.trim()}</strong>}
            <p>{verify ? t.verifyCopy : state === "sent" ? t.sentCopy : join ? t.subtitle : t.returningCopy}</p>
          </header>
          {state === "sent" ? (
            <button className="p100-guest-entry-text-action" onClick={() => reset(join)}>{t.change}</button>
          ) : (
            <form onSubmit={submit}>
              {!verify && <>
                {join && <label>{language === "fr" ? "Inscription" : "Registering as"}<select value={orgMode ? "organisation" : "individual"} disabled={state === "busy"} onChange={event => setOrgMode(event.target.value === "organisation")}>
                  <option value="individual">{language === "fr" ? "Particulier" : "Individual"}</option>
                  <option value="organisation">Organisation</option>
                </select></label>}
                {join && orgMode && <label>{language === "fr" ? "Nom de l’organisation" : "Organisation name"}<input required minLength={2} maxLength={120} autoComplete="organization" disabled={state === "busy"} value={organisation} onChange={event => setOrganisation(event.target.value)} /></label>}
                {join && <label>{t.name}<input disabled={state === "busy"} required autoComplete="name" minLength={2} maxLength={100} value={name} onChange={event => setName(event.target.value)} /></label>}
                <label>{t.email}<input disabled={state === "busy"} required autoComplete="email" maxLength={254} type="email" value={email} onChange={event => setEmail(event.target.value)} /></label>
                {join && <>
                  <label>{language === "fr" ? "Pays de résidence" : "Country of residence"}<select required autoComplete="country-name" disabled={state === "busy"} value={country} onChange={event => setCountry(event.target.value)}><option value="">{language === "fr" ? "Choisissez votre pays" : "Select your country"}</option>{RESIDENCE_OPTIONS[language].map(({ value, label }) => <option key={value} value={value}>{label}</option>)}</select></label>
                  {isProject100Token(params.get("ref")) && referral === null ? (
                    <p>{language === "fr" ? "Ce lien contient votre code. Si la personne qui vous invite a une communauté active, vous la rejoindrez après vérification de votre e-mail." : "Your invite includes a code. If your inviter has an active community, you’ll join it after verifying your email."} <button type="button" className="p100-guest-entry-text-action" onClick={() => setReferral("")}>{language === "fr" ? "Changer" : "Change"}</button></p>
                  ) : <details className="p100-entry-referral" open={params.has("ref") || undefined}><summary><ChevronRight aria-hidden="true" size={15} />{t.referralToggle}</summary><label>{t.referral}<input disabled={state === "busy"} autoCapitalize="none" spellCheck={false} maxLength={48}
                    value={referral ?? params.get("ref") ?? ""} onChange={event => setReferral(event.target.value)} /></label></details>}
                  <p>{t.signupNotice}</p>
                </>}
              </>}
              {verify && !isProject100Token(verify) && <p role="alert">{language === "fr" ? "Ce lien est incomplet. Demandez un nouveau lien." : "This link is incomplete. Request a new sign-in link."}</p>}
              {error && <p role="alert" className="p100-guest-entry-error">{error}</p>}
              <button className="p100-guest-entry-primary" disabled={state === "busy" || Boolean(verify && !isProject100Token(verify))}>
                {state === "busy" ? t.busy : verify ? t.proceed : join ? t.join : t.signIn} <ArrowRight size={18} aria-hidden="true" />
              </button>
            </form>
          )}
          {verify && <button disabled={state === "busy"} className="p100-guest-entry-text-action" onClick={() => reset(false)}>{t.requestNew}</button>}
          <a className="p100-awardee-button" href={`/login?redirect=${encodeURIComponent(destination)}`}>{t.top100} <ArrowRight size={17} aria-hidden="true" /></a>
        </div>
      </section>
    </div>
  );
}
