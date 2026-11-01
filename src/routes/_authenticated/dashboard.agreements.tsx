import { createFileRoute } from "@tanstack/react-router";
import { Clock, FileCheck, FileText, FileX } from "lucide-react";
import { DemoSection } from "@/components/app/DemoSection";
import { demoPageMeta } from "@/lib/page-meta";

export const Route = createFileRoute("/_authenticated/dashboard/agreements")({
  head: () => demoPageMeta("Agreement", "Send contracts and collect e-signatures."),
  component: AgreementsPage,
});

function AgreementsPage() {
  return <DemoSection title="Agreement" intro="Send contracts and collect e-signatures." action="Send agreement" metrics={[
    { label: "Awaiting signature", value: "3", icon: Clock },
    { label: "Signed this month", value: "7", icon: FileCheck },
    { label: "Expired", value: "1", icon: FileX },
    { label: "Templates", value: "4", icon: FileText },
  ]} rows={[
    { title: "PO20260402 · Maria Delgado", detail: "Roof replacement agreement", status: "Awaiting signature" },
    { title: "PO20260398 · Grace Okafor", detail: "Gutter + roof bundle", status: "Signed" },
    { title: "PO20260391 · Ben Whitaker", detail: "Repair authorization", status: "Expired" },
  ]} />;
}
