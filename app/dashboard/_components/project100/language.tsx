"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { Languages } from "lucide-react";
import { updateMemberProfile } from "@/lib/member-hub";
import { isProject100Language, project100Languages, type Project100Language } from "@/lib/project100/locale";
import { useDashboardMember } from "../../_providers/dashboard-member";
import { project100Locales } from "./messages";
import "./language.css";

type LanguagePreference = {
  language: Project100Language | null;
  pending: Project100Language | null;
  error: boolean;
  choose: (language: Project100Language) => Promise<void>;
};

const LanguageContext = createContext<LanguagePreference | null>(null);
const names = { en: "English", fr: "Français" };

export function useProject100Locale() {
  return project100Locales[useContext(LanguageContext)?.language ?? "en"];
}

export function Project100LanguageProvider({ children }: { children: ReactNode }) {
  const { member, replaceMember } = useDashboardMember();
  const language = member.project100Language ?? null;
  const [pending, setPending] = useState<Project100Language | null>(null);
  const [error, setError] = useState(false);

  async function choose(next: Project100Language) {
    if (pending || next === language) return;
    setPending(next);
    setError(false);
    try {
      const saved = await updateMemberProfile(member.id, { project100Language: next });
      if (saved.project100Language !== next) throw new Error("Project100 language was not saved.");
      replaceMember(saved);
    } catch {
      setError(true);
    } finally {
      setPending(null);
    }
  }

  return (
    <LanguageContext.Provider value={{ language, pending, error, choose }}>
      {language ? (
        <div lang={language}>
          <div className="p100-language-toolbar"><Project100LanguageSwitch /></div>
          {children}
        </div>
      ) : (
        <section className="p100-language-choice" aria-labelledby="p100-language-title" aria-busy={Boolean(pending)}>
          <Languages size={23} aria-hidden="true" />
          <h1 id="p100-language-title">
            <span lang="en">Choose your language</span>
            <span lang="fr">Choisissez votre langue</span>
          </h1>
          <div className="p100-language-options">
            {project100Languages.map(option => (
              <button key={option} type="button" lang={option} disabled={Boolean(pending)} onClick={() => void choose(option)}>
                {pending === option ? project100Locales[option].t("Saving…") : names[option]}
              </button>
            ))}
          </div>
          {error && <p className="p100-language-error" role="alert">
            <span lang="en">{project100Locales.en.t("Could not save your language. Try again.")}</span>
            <span lang="fr">{project100Locales.fr.t("Could not save your language. Try again.")}</span>
          </p>}
        </section>
      )}
    </LanguageContext.Provider>
  );
}

export function Project100LanguageSwitch() {
  const preference = useContext(LanguageContext);
  const { t } = useProject100Locale();
  if (!preference?.language) return null;

  return (
    <div className="p100-language-switch">
      <label>
        <Languages size={17} aria-hidden="true" />
        <span className="sr-only">{t("Project100 language")}</span>
        <select value={preference.language} disabled={Boolean(preference.pending)} onChange={event => {
          if (isProject100Language(event.target.value)) void preference.choose(event.target.value);
        }}>
          {project100Languages.map(option => <option key={option} value={option} lang={option}>{names[option]}</option>)}
        </select>
      </label>
      {preference.error && <p className="p100-language-error" role="alert">{t("Could not save your language. Try again.")}</p>}
    </div>
  );
}
