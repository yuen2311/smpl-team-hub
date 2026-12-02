import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { currentUserQuery } from "@/lib/current-user";
import { roleLabels } from "@/lib/nav";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const usersQuery = queryOptions({
  queryKey: ["users-with-roles"],
  queryFn: async () => {
    const [{ data: profiles, error }, { data: roles }] = await Promise.all([
      supabase.from("profiles").select("id, full_name, email").order("full_name"),
      supabase.from("user_roles").select("user_id, role"),
    ]);
    if (error) throw error;
    return (profiles ?? []).map((p) => ({
      ...p,
      role: roles?.find((r) => r.user_id === p.id)?.role ?? null,
    }));
  },
});

export const Route = createFileRoute("/_authenticated/users")({
  head: () => ({
    meta: [
      { title: "Users & Roles — SMPL ERP" },
      { name: "description", content: "Staff accounts and roles." },
      { property: "og:title", content: "Users & Roles — SMPL ERP" },
      { property: "og:description", content: "Staff accounts and roles." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: async ({ context }) => {
    const me = await context.queryClient.ensureQueryData(currentUserQuery);
    if (me?.role === "admin") await context.queryClient.ensureQueryData(usersQuery);
  },
  component: UsersPage,
});

function UsersPage() {
  const { data: me } = useSuspenseQuery(currentUserQuery);
  if (me?.role !== "admin") {
    return (
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Users & Roles</h1>
        <div className="mt-8 rounded-lg border bg-surface px-8 py-16 text-center">
          <p className="text-lg font-medium">Admins only</p>
          <p className="mt-2 text-sm text-muted-foreground">You don't have access to this page.</p>
        </div>
      </div>
    );
  }
  return <UsersTable />;
}

function UsersTable() {
  const { data: users } = useSuspenseQuery(usersQuery);
  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">Users & Roles</h1>
      <div className="mt-8 overflow-hidden rounded-lg border">
        <Table>
          <TableHeader className="bg-surface">
            <TableRow>
              <TableHead className="px-5">Name</TableHead>
              <TableHead className="px-5">Email</TableHead>
              <TableHead className="px-5">Role</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((u) => (
              <TableRow key={u.id}>
                <TableCell className="px-5 py-4 font-medium">{u.full_name}</TableCell>
                <TableCell className="px-5 py-4 text-muted-foreground">{u.email}</TableCell>
                <TableCell className="px-5 py-4">{u.role ? roleLabels[u.role] : "—"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
