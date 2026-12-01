"use client";

import { useId, useState, type KeyboardEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BellRing,
  HeartHandshake,
  Target,
  UsersRound,
  Vote,
  type LucideIcon,
} from "lucide-react";

import Image from "@/components/safe-image";

import "./welcome.css";

type WelcomeSlide = {
  eyebrow: string;
  title: string;
  body: string;
  Icon: LucideIcon;
  image?: string;
  imageAlt?: string;
  detail?: string;
};

const slides: WelcomeSlide[] = [
  {
    eyebrow: "Welcome to Project100",
    title: "From street to school.",
    body: "Together, we can help children who are out of school return to class and stay there. Your local community is where the work begins.",
    Icon: HeartHandshake,
    image: "/project100/outreach/17-delta.webp",
    imageAlt: "Children and volunteers gather during a Project100 school visit",
  },
  {
    eyebrow: "The vision",
    title: "1,000 children this year.",
    body: "Project100 brings Top100 awardees together around a shared goal, with local communities leading the support children need to get back to school.",
    Icon: UsersRound,
    image: "/project100-school-community.webp",
    imageAlt: "School children preparing to return to school",
  },
  {
    eyebrow: "Set a community goal",
    title: "Choose the change you can make together.",
    body: "Join your local community and agree how many children to support. Enter the cost of helping one child and Project100 calculates your total funding goal.",
    Icon: Target,
    detail: "Cost per child × children = community goal",
  },
  {
    eyebrow: "Contribute together",
    title: "Small contributions become shared progress.",
    body: "Members contribute toward the same community goal. You can remind other awardees in your community so more people have a chance to take part.",
    Icon: BellRing,
    detail: "Join · contribute · remind your community",
  },
  {
    eyebrow: "Choose a leader",
    title: "Your community chooses its leader.",
    body: "Members vote among themselves to choose a community leader. The group can then coordinate contributions, updates and the next step for the children it supports.",
    Icon: Vote,
  },
];

export function Project100Welcome({ onComplete, saving }: { onComplete: (findCommunity: boolean) => void; saving: boolean }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const titleId = useId();
  const slide = slides[activeIndex];
  const isFirst = activeIndex === 0;
  const isLast = activeIndex === slides.length - 1;

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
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
    <section
      className="p100-welcome"
      aria-labelledby={titleId}
      aria-roledescription="carousel"
      onKeyDown={handleKeyDown}
    >
      <div className="p100-welcome__topline">
        <p className="p100-welcome__count" aria-live="polite">
          {activeIndex + 1} of {slides.length}
        </p>
        <button type="button" className="p100-welcome__skip" onClick={() => onComplete(false)} disabled={saving}>
          Skip introduction
        </button>
      </div>

      {slide.image ? (
        <div className="p100-welcome__image">
          <Image src={slide.image} alt={slide.imageAlt ?? ""} fill sizes="(max-width: 700px) 100vw, 680px" fetchPriority={activeIndex === 0 ? "high" : "auto"} />
          <span aria-hidden="true" />
        </div>
      ) : (
        <div className="p100-welcome__illustration" aria-hidden="true">
          <span className="p100-welcome__illustration-ring" />
          <slide.Icon size={48} strokeWidth={1.5} />
        </div>
      )}

      <div className="p100-welcome__content" role="group" aria-roledescription="slide" aria-label={`${activeIndex + 1} of ${slides.length}`}>
        <p className="p100-welcome__eyebrow">{slide.eyebrow}</p>
        <h2 id={titleId}>{slide.title}</h2>
        <p className="p100-welcome__body">{slide.body}</p>
        {slide.detail && <p className="p100-welcome__detail"><slide.Icon size={17} aria-hidden="true" />{slide.detail}</p>}
      </div>

      <div className="p100-welcome__controls">
        <div className="p100-welcome__dots" role="group" aria-label="Project100 introduction slides">
          {slides.map((item, index) => (
            <button
              key={item.eyebrow}
              type="button"
              aria-current={index === activeIndex ? "step" : undefined}
              aria-label={`Show slide ${index + 1}: ${item.title}`}
              className={index === activeIndex ? "is-active" : ""}
              onClick={() => setActiveIndex(index)}
            />
          ))}
        </div>
        <div className="p100-welcome__actions">
          <button type="button" className="p100-welcome__back" onClick={() => setActiveIndex((index) => Math.max(index - 1, 0))} disabled={isFirst}>
            <ArrowLeft size={17} aria-hidden="true" />
            Back
          </button>
          {isLast ? (
            <button type="button" className="p100-welcome__next" onClick={() => onComplete(true)} disabled={saving}>
              {saving ? "Saving…" : "Find my community"}
              <ArrowRight size={17} aria-hidden="true" />
            </button>
          ) : (
            <button type="button" className="p100-welcome__next" onClick={() => setActiveIndex((index) => Math.min(index + 1, slides.length - 1))}>
              Continue
              <ArrowRight size={17} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
