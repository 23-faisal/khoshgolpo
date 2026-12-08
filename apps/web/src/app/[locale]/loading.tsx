export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-3xl flex-1 space-y-4 px-4 py-10 sm:px-6">
      <div className="bg-muted h-8 w-48 animate-pulse rounded-md" />
      <div className="bg-muted h-4 w-64 animate-pulse rounded-md" />
      <div className="bg-muted mt-8 h-40 w-full animate-pulse rounded-xl" />
    </div>
  );
}
