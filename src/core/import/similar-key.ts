/** The known key that someone probably meant with one the format does not have (ADR 0042). */

/**
 * Names for the same thing, compared without capitals, accents or dashes: what the two formats call it, and how it is
 * said in the languages of the app. Only for keys that a file may lack; without the others it is refused before.
 */
const SAME_THING: readonly (readonly string[])[] = [
  [
    'experience',
    'work',
    'workexperience',
    'jobs',
    'employment',
    'experiencialaboral',
    'trabajos',
    'empregos',
  ],
  ['earlierexperience', 'previousexperience', 'experienciaanterior'],
  ['education', 'studies', 'formacion', 'estudios', 'formacao'],
  ['skills', 'habilidades', 'competencias', 'aptitudes'],
  ['languages', 'idiomas'],
  ['certifications', 'certificates', 'certificados', 'courses', 'cursos'],
  ['achievements', 'awards', 'logros', 'premios', 'conquistas'],
  ['bullets', 'highlights', 'achievements', 'responsibilities', 'logros', 'responsabilidades', 'conquistas'],
  ['summary', 'about', 'profile', 'description', 'resumen', 'perfil', 'resumo'],
  ['headline', 'label', 'title', 'titulo'],
  ['name', 'company', 'organization', 'nombre', 'nome', 'empresa'],
  ['position', 'role', 'jobtitle', 'title', 'puesto', 'cargo'],
  ['location', 'place', 'city', 'address', 'ubicacion', 'lugar', 'ciudad', 'localizacao', 'local', 'cidade'],
  ['start', 'startdate', 'from', 'inicio', 'desde', 'fechainicio', 'datainicio'],
  ['end', 'enddate', 'to', 'until', 'fin', 'fim', 'hasta', 'ate', 'fechafin', 'datafim'],
  ['date', 'fecha', 'data'],
  ['stack', 'technologies', 'tools', 'tecnologias', 'herramientas', 'ferramentas'],
  ['degree', 'studytype', 'title', 'titulo', 'grado', 'carrera', 'curso', 'grau'],
  ['level', 'fluency', 'nivel'],
  ['issuer', 'organization', 'authority', 'emisor', 'entidad', 'emissor'],
  ['phone', 'telephone', 'mobile', 'telefono', 'celular', 'telefone'],
  ['email', 'mail', 'correo'],
  ['links', 'profiles', 'enlaces', 'redes'],
  ['status', 'state', 'estado'],
  ['title', 'name', 'nombre', 'titulo', 'nome'],
  ['metadata', 'metadatos', 'metadados'],
];

const plain = (key: string) =>
  key
    .normalize('NFD')
    .replace(/[^\p{L}\p{N}]/gu, '')
    .toLowerCase();

/** One of `known`: written almost the same as `key`, or another name for the same thing. */
export function similarKey(key: string, known: readonly string[]): string | null {
  const asked = plain(key);
  if (asked === '') return null;
  // One slip for every four letters, and one in a short word: `skils`, `experiencia`, `certificaciones`.
  let best: { key: string; slips: number } | null = null;
  for (const candidate of known) {
    const name = plain(candidate);
    const allowed = Math.min(asked.length, name.length) < 3 ? 0 : Math.max(1, Math.floor(name.length / 4));
    const slips = distance(asked, name);
    if (slips <= allowed && (best === null || slips < best.slips)) best = { key: candidate, slips };
  }
  if (best !== null) return best.key;
  for (const names of SAME_THING) {
    if (!names.includes(asked)) continue;
    const other = known.find((candidate) => names.includes(plain(candidate)));
    if (other !== undefined) return other;
  }
  return null;
}

/** Letters to add, remove, change or swap with the next one, to turn `a` into `b`. */
function distance(a: string, b: string): number {
  let [before, last]: [number[], number[]] = [[], Array.from({ length: b.length + 1 }, (_, i) => i)];
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const change = (last[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1);
      let least = Math.min((last[j] ?? 0) + 1, (row[j - 1] ?? 0) + 1, change);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        least = Math.min(least, (before[j - 2] ?? 0) + 1);
      }
      row.push(least);
    }
    [before, last] = [last, row];
  }
  return last[b.length] ?? 0;
}
