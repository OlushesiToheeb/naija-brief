import { BriefView } from "../components/BriefView";
import { Masthead } from "../components/Masthead";
import { loadBrief } from "../lib/store";
import { toWire } from "../lib/types";

// Read the latest brief on every request, so this morning's edition shows up
// the moment the morning script saves it.
export const dynamic = "force-dynamic";

export default async function Home() {
  const stored = await loadBrief();

  return (
    <div className="mx-auto max-w-[46rem] px-5 pb-40 pt-8 sm:px-7">
      <Masthead />
      <main>
        {stored ? (
          // toWire drops the article text; the page never reads it.
          <BriefView brief={toWire(stored)} />
        ) : (
          <section className="animate-rise rounded-[1.5rem] border border-line bg-paper p-7">
            <h2 className="font-display text-2xl font-semibold text-ink">No briefing yet</h2>
            <p className="mt-2 max-w-[46ch] text-taupe">
              Naija Brief gathers the morning&apos;s news from Nigerian and world sources,
              writes a spoken summary, and reads it to you. The first edition lands at 6am
              Lagos time.
            </p>
          </section>
        )}
      </main>
    </div>
  );
}
