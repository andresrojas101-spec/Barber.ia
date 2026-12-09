export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`text-xl font-bold tracking-tight text-brand-900 ${className}`}>
      Barber<span className="text-accent-500">.ia</span>
    </span>
  );
}
