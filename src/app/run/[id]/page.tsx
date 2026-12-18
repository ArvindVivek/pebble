"use client";

import { use } from "react";
import { RunScreen } from "@/components/pebble/run-screen";

export default function RunPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <RunScreen runId={id} />;
}
