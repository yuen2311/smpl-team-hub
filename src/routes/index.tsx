import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "SMPL ERP" },
      { name: "description", content: "Internal operations workspace for SMPL staff." },
      { property: "og:title", content: "SMPL ERP" },
      { property: "og:description", content: "Internal operations workspace for SMPL staff." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  beforeLoad: () => {
    throw redirect({ to: "/dashboard" });
  },
});
