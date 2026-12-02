import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — SMPL ERP" },
      { name: "description", content: "Sign in to SMPL ERP." },
      { property: "og:title", content: "Sign in — SMPL ERP" },
      { property: "og:description", content: "Sign in to SMPL ERP." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

const DEMO_PASSWORD = "SmplDemo!2026";
const demoAccounts = [
  { role: "Admin", email: "admin@smpl.test" },
  { role: "Sales", email: "sales@smpl.test" },
  { role: "Purchasing", email: "purchasing@smpl.test" },
  { role: "Warehouse", email: "warehouse@smpl.test" },
  { role: "Finance", email: "finance@smpl.test" },
];

function AuthPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) {
      setError("Incorrect email or password.");
      return;
    }
    navigate({ to: "/dashboard", replace: true });
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <h1 className="text-2xl font-semibold tracking-tight text-primary">SMPL ERP</h1>
          <p className="mt-2 text-sm text-muted-foreground">Staff sign in</p>
        </div>
        <form onSubmit={onSubmit} className="space-y-5 rounded-lg border bg-background p-8 shadow-xs">
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <Input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "Signing in…" : "Sign in"}
          </Button>
        </form>
        <div className="mt-6 rounded-lg border bg-background p-6">
          <p className="text-sm font-medium">Demo accounts</p>
          <p className="mt-1 text-xs text-muted-foreground">Password for all: {DEMO_PASSWORD}</p>
          <ul className="mt-4 space-y-1">
            {demoAccounts.map((a) => (
              <li key={a.email}>
                <button
                  type="button"
                  onClick={() => { setEmail(a.email); setPassword(DEMO_PASSWORD); }}
                  className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm hover:bg-surface"
                >
                  <span className="font-medium">{a.role}</span>
                  <span className="text-muted-foreground">{a.email}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
