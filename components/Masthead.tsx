import { lagosDateLine, lagosGreeting } from "../lib/format";

// Rendered on the server for each request, in Lagos time.
export function Masthead() {
  return (
    <header className="mb-8 pt-1">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-sm font-medium text-coral">{lagosGreeting()}</p>
        <p className="text-sm text-taupe">{lagosDateLine()}</p>
      </div>
      <h1 className="mt-3 font-display text-[clamp(2.9rem,13vw,4.1rem)] font-bold leading-[0.86] tracking-tight">
        <span className="block text-bottle">Naija</span>
        <span className="block text-coral">Brief</span>
      </h1>
    </header>
  );
}
