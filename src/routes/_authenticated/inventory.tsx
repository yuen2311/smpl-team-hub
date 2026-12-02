import { createFileRoute } from "@tanstack/react-router";
import { ComingSoon } from "@/components/ComingSoon";

export const Route = createFileRoute("/_authenticated/inventory")({
  head: () => ({
    meta: [
      { title: "Inventory — SMPL ERP" },
      { name: "description", content: "Inventory in SMPL ERP." },
      { property: "og:title", content: "Inventory — SMPL ERP" },
      { property: "og:description", content: "Inventory in SMPL ERP." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <ComingSoon title="Inventory" />,
});
