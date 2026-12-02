import { createFileRoute } from "@tanstack/react-router";
import { ComingSoon } from "@/components/ComingSoon";

export const Route = createFileRoute("/_authenticated/warehouse")({
  head: () => ({
    meta: [
      { title: "Warehouse — SMPL ERP" },
      { name: "description", content: "Warehouse in SMPL ERP." },
      { property: "og:title", content: "Warehouse — SMPL ERP" },
      { property: "og:description", content: "Warehouse in SMPL ERP." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <ComingSoon title="Warehouse" />,
});
