"use client";

import { ArrowRight } from "lucide-react";
import { useState, useSyncExternalStore, type FormEvent } from "react";
import Image from "@/components/safe-image";
import { project100AccessEndpoint, isProject100Token } from "@/lib/project100/guest-access";

const copy = {
  en: {
    title: "Join Project100", subtitle: "Help children return to school with a community near you.",
    name: "Full name", email: "Email address", referral: "Referral code (optional)",
    join: "Email me a verification link", signIn: "Email me a sign-in link",
    returning: "Already joined Project100?", newGuest: "New to Project100?", change: "Start again",
    signInLabel: "Sign in", joinLabel: "Join Project100",
    top100: "Sign in as a Top100 awardee", verify: "Verify your email", verifyCopy: "Continue to open your Project100 dashboard.",
    proceed: "Continue to Project100", busy: "Please wait…", sent: "Check your inbox",
    sentCopy: "If this email can access Project100, you’ll receive a link that works once and expires in 15 minutes.",
    genericError: "That didn’t go through. Please try again.",
    signupNotice: "Your name may be visible to other Project100 participants when you take part.",
  },
  fr: {
    title: "Rejoindre Project100", subtitle: "Aidez les enfants à retourner à l’école avec une communauté près de chez vous.",
    name: "Nom complet", email: "Adresse e-mail", referral: "Code de parrainage (facultatif)",
    join: "Recevoir un lien de vérification", signIn: "Recevoir un lien de connexion",
    returning: "Vous avez déjà rejoint Project100 ?", newGuest: "Vous découvrez Project100 ?", change: "Recommencer",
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

export function Project100AccessForm({ startWithSignIn, destination, initialLanguage }: { startWithSignIn: boolean; destination: string; initialLanguage: "en" | "fr" }) {
  const hash = useSyncExternalStore(subscribe, readHash, emptyHash);
  const params = new URLSearchParams(hash.slice(1));
  const verify = params.get("verify");
  const [language, setLanguage] = useState(initialLanguage);
  const [join, setJoin] = useState(!startWithSignIn);
  const [referral, setReferral] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"ready" | "busy" | "sent">("ready");
  const [error, setError] = useState("");
  const t = copy[language];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state === "busy") return;
    setState("busy");
    setError("");
    const body = verify ? { action: "verify", token: verify } : join
      ? { action: "join", next: destination, language, name, email, referral: (referral ?? params.get("ref") ?? "").trim() || undefined }
      : { action: "sign-in", next: destination, language, email };
    try {
      const response = await fetch(project100AccessEndpoint, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) {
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
      setError(cause instanceof Error && cause.message ? cause.message : t.genericError);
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
      <section className="p100-guest-entry-card" aria-labelledby="project100-entry-title">
        <div className="p100-guest-entry-cover">
          <Image src="/project100/outreach/17-delta.webp" alt="" fill sizes="(max-width: 500px) 92vw, 460px" className="object-cover" />
          <span>Project100 Scholarship</span>
        </div>
        <div className="p100-guest-entry-body">
          <div className="p100-guest-entry-heading">
            <h1 id="project100-entry-title">{verify ? t.verify : state === "sent" ? t.sent : join ? t.title : t.signInLabel}</h1>
            <label><span className="sr-only">Language / Langue</span><select value={language} onChange={event => setLanguage(event.target.value === "fr" ? "fr" : "en")}>
              <option value="en" lang="en">English</option><option value="fr" lang="fr">Français</option>
            </select></label>
          </div>
          <p>{verify ? t.verifyCopy : state === "sent" ? t.sentCopy : t.subtitle}</p>
          {state === "sent" ? (
            <button className="p100-guest-entry-text-action" onClick={() => reset(join)}>{t.change}</button>
          ) : (
            <form onSubmit={submit}>
              {!verify && <>
                {join && <label>{t.name}<input required autoComplete="name" minLength={2} maxLength={100} value={name} onChange={event => setName(event.target.value)} /></label>}
                <label>{t.email}<input required autoComplete="email" maxLength={254} type="email" value={email} onChange={event => setEmail(event.target.value)} /></label>
                {join && <>
                  {isProject100Token(params.get("ref")) && referral === null ? (
                    <p>{language === "fr" ? "Ce lien contient votre code. Si la personne qui vous invite a une communauté active, vous la rejoindrez après vérification de votre e-mail." : "Your invite includes a code. If your inviter has an active community, you’ll join it after verifying your email."} <button type="button" className="p100-guest-entry-text-action" onClick={() => setReferral("")}>{language === "fr" ? "Changer" : "Change"}</button></p>
                  ) : <label>{t.referral}<input autoCapitalize="none" spellCheck={false} maxLength={48}
                    value={referral ?? params.get("ref") ?? ""} onChange={event => setReferral(event.target.value)} /></label>}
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
          {verify ? <button className="p100-guest-entry-text-action" onClick={() => reset(false)}>{t.change}</button> : state !== "sent" && (
            <p>{join ? t.returning : t.newGuest} <button className="p100-guest-entry-text-action" onClick={() => reset(!join)}>{join ? t.signInLabel : t.joinLabel}</button></p>
          )}
          <a className="p100-guest-entry-text-action" href={`/login?redirect=${encodeURIComponent(destination)}`}>{t.top100}</a>
        </div>
      </section>
    </div>
  );
}
