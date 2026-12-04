"use client";

import PageHeader from "../../components/PageHeader";
import { LoadState, useImpact } from "@/app/dashboard/_components/project100/shared";
import { CountrySettings } from "../country-settings";
import "@/app/dashboard/_components/project100/impact.css";

export default function DestinationsPage() {
  const { view, error, loading, reload } = useImpact(undefined, true);
  return <div className="space-y-4"><PageHeader title="Countries members can support"
    description="When members join Project100, they can choose one of these six country groups or a state group in Nigeria. Each team sets its own sponsorship and fundraising goals." />
    <div className="p100 p100-admin"><LoadState loading={loading && !view} error={error} retry={reload} />
      {view && <CountrySettings groups={view.groups} reload={reload} />}
    </div>
  </div>;
}
