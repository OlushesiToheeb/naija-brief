import { BriefApp } from "../components/BriefApp";
import { loadBrief } from "../lib/store";
import { toWire } from "../lib/types";

// Read the latest brief on every request, so this morning's edition shows up
// the moment the morning script saves it.
export const dynamic = "force-dynamic";

export default async function Home() {
  const stored = await loadBrief();

  if (!stored) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6">
        <h1 className="text-3xl font-bold tracking-tight">No brief yet</h1>
        <p className="mt-3 text-moss">
          Each morning Naija Brief picks the five stories that matter, tells them in plain words
          and reads them to you. The first edition arrives at 6am Lagos time.
        </p>
      </main>
    );
  }

  // toWire leaves out the article text and the spoken script; the page reads neither.
  return <BriefApp brief={toWire(stored)} />;
}
