import type { ReactNode } from "react";
import { Project100DataProvider } from "../../_components/project100/impact-data";
import { Project100LanguageGate } from "../../_components/project100/language";

export default function Project100Layout({ children }: { children: ReactNode }) {
  return (
    <Project100LanguageGate>
      <Project100DataProvider>{children}</Project100DataProvider>
    </Project100LanguageGate>
  );
}
