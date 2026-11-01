import { createFileRoute } from "@tanstack/react-router";
import { Award, BookOpen, Clock, Users } from "lucide-react";
import { DemoSection } from "@/components/app/DemoSection";
import { demoPageMeta } from "@/lib/page-meta";

export const Route = createFileRoute("/dashboard/academy")({
  head: () => demoPageMeta("Academy", "Storm Buddy University — SBU: training for your sales and production team."),
  component: AcademyPage,
});

function AcademyPage() {
  return <DemoSection external={{ label: "Open Roofing Academy", href: "https://stormbuddy-roofing-academy.lovable.app" }} title="Academy" intro="Storm Buddy University — SBU: training for your sales and production team." action="Browse courses" metrics={[
    { label: "Courses", value: "14", icon: BookOpen },
    { label: "Enrolled", value: "4", icon: Users },
    { label: "Completed", value: "9", icon: Award },
    { label: "Hours learned", value: "22", icon: Clock },
  ]} rows={[
    { title: "Insurance claims 101", detail: "6 lessons · 45 min", status: "In progress" },
    { title: "Door knocking that works", detail: "4 lessons · 30 min", status: "Completed" },
    { title: "Reading a roof measurement", detail: "3 lessons · 20 min", status: "Not started" },
  ]} />;
}
