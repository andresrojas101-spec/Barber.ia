export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`font-title text-2xl text-ink ${className}`}>
      Barber<span className="text-accent-500">.ia</span>
    </span>
  );
}
