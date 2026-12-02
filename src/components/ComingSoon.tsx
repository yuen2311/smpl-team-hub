export function ComingSoon({ title }: { title: string }) {
  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <div className="mt-8 rounded-lg border bg-surface px-8 py-16 text-center">
        <p className="text-lg font-medium">Coming soon</p>
        <p className="mt-2 text-sm text-muted-foreground">This section is not available yet.</p>
      </div>
    </div>
  );
}
