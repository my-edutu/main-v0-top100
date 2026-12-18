import type { Metadata } from "next";
import { OperationsManagerApplication } from "./operations-manager-application";

export const metadata: Metadata = {
  title: "Project100 Operations Manager application",
  description: "Apply to coordinate your Project100 community or country group.",
  robots: { index: false, follow: false },
};

export default function OperationsManagerApplicationPage() {
  return <OperationsManagerApplication />;
}
