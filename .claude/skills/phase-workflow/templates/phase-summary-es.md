# Template — end-of-phase summary (send in Spanish)

The user reads this to decide whether to continue. Lead with the outcome and the evidence, then what they
can try, the decisions they may want to revisit, and open risks. Keep it skimmable; no internal jargon.

```markdown
## Fase N terminada

<1–2 frases: qué puede hacer ahora el usuario que antes no podía. Estado de `npm run verify`
(pruebas unitarias, cobertura, E2E) y de la app empaquetada. Número de commits; árbol limpio.>

**Qué hay:**

- <entregable 1, con enlace al ADR si aplica>
- <entregable 2>

**Cómo probarlo:** `npm run dev` → <pantalla y acción concreta>.

**Decisiones:**

- <decisión que el usuario podría querer cambiar, con el porqué>

**Hallazgos durante la fase:** <bugs reales, problemas de privacidad o de ATS encontrados y cómo se resolvieron>

**Riesgos pendientes:**

- <riesgo y en qué fase se aborda>

La siguiente es la **Fase N+1**: <alcance en una línea>. ¿Sigo con ella?
```

Rules: report failures plainly with their output; say what was not verified (e.g. macOS/Linux); never claim
something works without having run it.
