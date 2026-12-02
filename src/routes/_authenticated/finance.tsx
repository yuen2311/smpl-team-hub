import { createFileRoute } from "@tanstack/react-router";
import { ComingSoon } from "@/components/ComingSoon";

export const Route = createFileRoute("/_authenticated/finance")({
  head: () => ({
    meta: [
      { title: "Finance — SMPL ERP" },
      { name: "description", content: "Finance in SMPL ERP." },
      { property: "og:title", content: "Finance — SMPL ERP" },
      { property: "og:description", content: "Finance in SMPL ERP." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <ComingSoon title="Finance" />,
});
