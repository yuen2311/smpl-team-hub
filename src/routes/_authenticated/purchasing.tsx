import { createFileRoute } from "@tanstack/react-router";
import { ComingSoon } from "@/components/ComingSoon";

export const Route = createFileRoute("/_authenticated/purchasing")({
  head: () => ({
    meta: [
      { title: "Suppliers & Purchasing — SMPL ERP" },
      { name: "description", content: "Suppliers & Purchasing in SMPL ERP." },
      { property: "og:title", content: "Suppliers & Purchasing — SMPL ERP" },
      { property: "og:description", content: "Suppliers & Purchasing in SMPL ERP." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <ComingSoon title="Suppliers & Purchasing" />,
});
