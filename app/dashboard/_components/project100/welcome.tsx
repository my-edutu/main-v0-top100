"use client";

import { Project100LanguageSwitch, useProject100Locale } from "./language";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Content, Description, Title } from "@radix-ui/react-dialog";
import {
  ArrowLeft,
  ArrowRight,
  BellRing,
  Target,
  type LucideIcon,
} from "lucide-react";

import Image from "@/components/safe-image";
import { Dialog, DialogOverlay, DialogPortal } from "@/components/ui/dialog";

import "./welcome.css";

type WelcomeSlide = {
  eyebrow: string;
  title: string;
  body: string;
  image: string;
  imageAlt: string;
  imagePosition: string;
  detail?: { text: string; Icon: LucideIcon };
};

const slides: WelcomeSlide[] = [
  {
    eyebrow: "Welcome to Project100",
    title: "From street to school.",
    body: "Together, we can help children who are out of school return to class and stay there. Your local community is where the work begins.",
    image: "/project100/outreach/17-delta.webp",
    imageAlt: "Students and volunteers gather outside a school in Delta State",
    imagePosition: "center 48%",
  },
  {
    eyebrow: "The vision",
    title: "1,000 children this year.",
    body: "Project100 brings Top100 awardees together around a shared goal, with local communities leading the support children need to get back to school.",
    image: "/project100/outreach/22-delta.webp",
    imageAlt: "Students gather in groups for a Project100 school visit in Delta State",
    imagePosition: "center 52%",
  },
  {
    eyebrow: "Set a community goal",
    title: "Choose the change you can make together.",
    body: "Join your local community and agree how many children to support. Your elected leader enters the cost per child and Project100 calculates the total funding goal.",
    image: "/project100/outreach/08-bayelsa.webp",
    imageAlt: "A Project100 team member speaks with students in a school hall in Bayelsa",
    imagePosition: "center 58%",
    detail: { text: "Cost per child × children = community goal", Icon: Target },
  },
  {
    eyebrow: "Contribute together",
    title: "Small contributions become shared progress.",
    body: "Members contribute toward the same community goal. Group announcements help other awardees in your community take part.",
    image: "/project100/outreach/19-delta.webp",
    imageAlt: "A volunteer hands school supplies to a student in Delta State",
    imagePosition: "68% center",
    detail: { text: "Join · contribute · remind your community", Icon: BellRing },
  },
  {
    eyebrow: "Choose a leader",
    title: "Your community chooses its leader.",
    body: "Members vote among themselves to choose a community leader. The group can then coordinate contributions, updates and the next step for the children it supports.",
    image: "/project100/outreach/09-bayelsa.webp",
    imageAlt: "The Project100 outreach team gathers at a school in Bayelsa",
    imagePosition: "center 46%",
  },
];

export function Project100Welcome({ error, onComplete, saving }: {
  error: string;
  onComplete: (findCommunity: boolean) => void;
  saving: boolean;
}) {
  const { t, language } = useProject100Locale();
  const [activeIndex, setActiveIndex] = useState(0);
  const viewport = useRef<HTMLDivElement>(null);
  const slide = slides[activeIndex];
  const isFirst = activeIndex === 0;
  const isLast = activeIndex === slides.length - 1;
  const count = t("{current} of {total}", { current: activeIndex + 1, total: slides.length });

  useEffect(() => {
    viewport.current?.scrollTo({ top: 0 });
  }, [activeIndex]);

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest("select")) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      const direction = event.key === "ArrowRight" ? 1 : -1;
      setActiveIndex(index => Math.max(0, Math.min(index + direction, slides.length - 1)));
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      setActiveIndex(event.key === "Home" ? 0 : slides.length - 1);
    }
  }

  return (
    <Dialog open onOpenChange={open => { if (!open && !saving) onComplete(false); }}>
      <DialogPortal>
        <DialogOverlay />
        <Content
          ref={viewport}
          lang={language}
          className="p100-welcome font-sans"
          onKeyDown={handleKeyDown}
          onInteractOutside={event => event.preventDefault()}
          onOpenAutoFocus={event => {
            event.preventDefault();
            viewport.current?.focus();
          }}
        >
          <div className="p100-welcome__topline">
            <p className="p100-welcome__count" aria-live="polite">
              {count}
            </p>
            <Project100LanguageSwitch />
            <button type="button" className="p100-welcome__skip" onClick={() => onComplete(false)} disabled={saving}>
              {t("Skip introduction")}
            </button>
          </div>

          <div className="p100-welcome__slide" role="group" aria-roledescription={t("slide")} aria-label={count}>
            <div className="p100-welcome__image">
              <Image
                key={slide.image}
                src={slide.image}
                alt={t(slide.imageAlt)}
                fill
                sizes="(min-width: 768px) 58vw, 100vw"
                style={{ objectPosition: slide.imagePosition }}
                loading="eager"
                fetchPriority={isFirst ? "high" : "auto"}
              />
            </div>
            <div className="p100-welcome__content">
              <p className="p100-welcome__eyebrow">{t(slide.eyebrow)}</p>
              <Title>{t(slide.title)}</Title>
              <Description className="p100-welcome__body">{t(slide.body)}</Description>
              {slide.detail && (
                <p className="p100-welcome__detail">
                  <slide.detail.Icon size={17} aria-hidden="true" />
                  {t(slide.detail.text)}
                </p>
              )}
              {error && <p className="p100-welcome__error" role="alert">{t(error)}</p>}
            </div>
          </div>

          <div className="p100-welcome__controls">
            <div className="p100-welcome__dots" role="group" aria-label={t("Project100 introduction slides")}>
              {slides.map((item, index) => (
                <button
                  key={item.eyebrow}
                  type="button"
                  aria-current={index === activeIndex ? "step" : undefined}
                  aria-label={t("Show slide {number}: {title}", { number: index + 1, title: t(item.title) })}
                  className={index === activeIndex ? "is-active" : ""}
                  onClick={() => setActiveIndex(index)}
                />
              ))}
            </div>
            <div className="p100-welcome__actions">
              <button type="button" className="p100-welcome__back" onClick={() => setActiveIndex((index) => Math.max(index - 1, 0))} disabled={isFirst}>
                <ArrowLeft size={17} aria-hidden="true" />
                {t("Back")}
              </button>
              {isLast ? (
                <button type="button" className="p100-welcome__next" onClick={() => onComplete(true)} disabled={saving}>
                  {saving ? t("Saving…") : t("Find my community")}
                  <ArrowRight size={17} aria-hidden="true" />
                </button>
              ) : (
                <button type="button" className="p100-welcome__next" onClick={() => setActiveIndex((index) => Math.min(index + 1, slides.length - 1))}>
                  {t("Continue")}
                  <ArrowRight size={17} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </Content>
      </DialogPortal>
    </Dialog>
  );
}
