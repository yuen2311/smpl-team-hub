const styles: Record<string, string> = {
  Draft: "bg-muted text-muted-foreground",
  "Pending approval": "bg-amber-100 text-amber-800",
  Declined: "bg-red-100 text-red-700",
  Approved: "bg-primary/10 text-primary",
  Issued: "bg-primary text-primary-foreground",
  Open: "bg-amber-100 text-amber-800",
  Converted: "bg-muted text-muted-foreground",
  Active: "bg-primary/10 text-primary",
  Inactive: "bg-muted text-muted-foreground",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${styles[status] ?? "bg-muted text-muted-foreground"}`}>
      {status}
    </span>
  );
}
