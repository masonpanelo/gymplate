"use client";

import { useState } from "react";
import { PhotosPanel } from "@/components/PhotosPanel";
import { WeightPanel } from "@/components/WeightPanel";
import { PageHeader, Segmented } from "@/components/ui";

export default function ProgressPage() {
  const [tab, setTab] = useState<"weight" | "photos">("weight");
  return (
    <>
      <PageHeader title="Progress" />
      <div className="flex flex-col gap-4 px-4">
        <Segmented
          label="Progress view"
          value={tab}
          onChange={setTab}
          options={[
            { value: "weight", label: "Weight" },
            { value: "photos", label: "Photos" },
          ]}
        />
        {tab === "weight" ? <WeightPanel /> : <PhotosPanel />}
      </div>
    </>
  );
}
