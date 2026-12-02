import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { RouteSection } from "../route-section";

export type Project100Back = { label: string } & (
  { href: string } | { onClick: () => void; disabled?: boolean }
);

export function Project100Toolbar({ back }: { back: Project100Back }) {
  const label = <><ArrowLeft size={16} aria-hidden="true" /><span>{back.label}</span></>;
  return (
    <div className="p100-page-toolbar">
      {"href" in back ? (
        <Link className="p100-toolbar-back" href={back.href}>{label}</Link>
      ) : (
        <button className="p100-toolbar-back" type="button" onClick={back.onClick} disabled={back.disabled}>{label}</button>
      )}
    </div>
  );
}

export function Project100DetailHeading({ back, title, location }: {
  back: Project100Back;
  title: string;
  location?: string;
}) {
  return (
    <header className="p100-workspace-detail-heading">
      <Project100Toolbar back={back} />
      <h1>{title}</h1>
      {location && <p className="p100-muted">{location}</p>}
    </header>
  );
}

export function Project100Page({ back, title, children }: { back?: Project100Back; title: string; children: ReactNode }) {
  return (
    <div className="space-y-3">
      {back && <Project100Toolbar back={back} />}
      <RouteSection className="p100" title={title}>{children}</RouteSection>
    </div>
  );
}
