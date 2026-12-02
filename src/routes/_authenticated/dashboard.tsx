import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { currentUserQuery } from "@/lib/current-user";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — SMPL ERP" },
      { name: "description", content: "SMPL ERP dashboard." },
      { property: "og:title", content: "Dashboard — SMPL ERP" },
      { property: "og:description", content: "SMPL ERP dashboard." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const { data: me } = useSuspenseQuery(currentUserQuery);
  const first = me?.fullName.split(" ")[0] ?? "";
  return (
    <div className="rounded-lg border bg-surface px-8 py-14">
      <h1 className="text-3xl font-semibold tracking-tight">Welcome back, {first}</h1>
      <p className="mt-3 text-muted-foreground">This is the SMPL ERP workspace. Use the sidebar to move between sections.</p>
    </div>
  );
}
