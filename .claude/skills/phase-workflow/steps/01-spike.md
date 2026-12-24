# Step 1 — Spike the risky parts

Build only on behavior you have seen: libraries and Chromium have more than once behaved differently from their docs
and from memory, and a short experiment costs less than a rewrite (the evidence is in the ADRs, e.g. 0008).

How:

1. Write throwaway scripts in the session scratchpad — never in the repo.
2. Electron behavior: a plain main-process script run with the project's Electron:
   `ROOT="$(pwd)" npx electron "<scratchpad>/spike.cjs"` and `require(path.join(ROOT, 'node_modules/<pkg>'))`.
   Library-only behavior: a Node `.mjs` script importing from `node_modules` by absolute path.
3. Measure what matters and print it as JSON (e.g. structure tree present, text order, page size, bytes
   containing a string). Compare variants side by side.
4. Check the installed version's typings before coding against an API:
   `grep -n "<symbol>" node_modules/<pkg>/**/*.d.ts`. Versions move faster than memory.
5. Record the result as a table in the phase's ADR (what was checked, per variant) and pick the variant
   the numbers support.

Skip the spike when the behavior is already covered by an ADR or a test.
