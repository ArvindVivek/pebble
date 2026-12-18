"use client";

import { use } from "react";
import { ProblemScreen } from "@/components/pebble/problem-screen";

export default function ProblemPage({ params }: { params: Promise<{ id: string; n: string }> }) {
  const { id, n } = use(params);
  const index = /^\d+$/.test(n) ? Number.parseInt(n, 10) : Number.NaN;
  return <ProblemScreen runId={id} index={index} />;
}
