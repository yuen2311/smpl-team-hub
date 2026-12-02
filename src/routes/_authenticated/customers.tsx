import { createFileRoute } from "@tanstack/react-router";
import { ComingSoon } from "@/components/ComingSoon";

export const Route = createFileRoute("/_authenticated/customers")({
  head: () => ({
    meta: [
      { title: "Customers — SMPL ERP" },
      { name: "description", content: "Customers in SMPL ERP." },
      { property: "og:title", content: "Customers — SMPL ERP" },
      { property: "og:description", content: "Customers in SMPL ERP." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <ComingSoon title="Customers" />,
});
