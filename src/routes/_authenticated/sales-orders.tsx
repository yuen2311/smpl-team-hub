import { createFileRoute } from "@tanstack/react-router";
import { ComingSoon } from "@/components/ComingSoon";

export const Route = createFileRoute("/_authenticated/sales-orders")({
  head: () => ({
    meta: [
      { title: "Sales Orders — SMPL ERP" },
      { name: "description", content: "Sales Orders in SMPL ERP." },
      { property: "og:title", content: "Sales Orders — SMPL ERP" },
      { property: "og:description", content: "Sales Orders in SMPL ERP." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <ComingSoon title="Sales Orders" />,
});
