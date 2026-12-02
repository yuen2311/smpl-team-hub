import { createFileRoute } from "@tanstack/react-router";
import { ComingSoon } from "@/components/ComingSoon";

export const Route = createFileRoute("/_authenticated/products")({
  head: () => ({
    meta: [
      { title: "Products — SMPL ERP" },
      { name: "description", content: "Products in SMPL ERP." },
      { property: "og:title", content: "Products — SMPL ERP" },
      { property: "og:description", content: "Products in SMPL ERP." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <ComingSoon title="Products" />,
});
