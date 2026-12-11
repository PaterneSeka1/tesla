/**
 * Préférences de lecture de cet appareil : mode préféré (D195) et séquence en cours par leçon, pour
 * reprendre exactement là où l'on s'était arrêté. D223 : la séquence est isolée **par compte** et
 * rattachée à l'identité pédagogique de la leçon (`lessonKey`, stable de version en version) :
 * changer de compte sur l'appareil ne montre jamais la position d'un autre. Ce stockage local n'est
 * pas une synchronisation entre appareils.
 */
const MODE_KEY = 'tesla.reader.mode';
const SECTION_KEY = 'tesla.reader.sections.v2';
/** Ancien stockage global à l'appareil (avant D223) : purgé, jamais relu. */
const LEGACY_SECTION_KEY = 'tesla.reader.sections';
const MAX_LESSONS = 50;

export type ReaderMode = 'decouverte' | 'integrale';

export function readerMode(): ReaderMode {
  try {
    return window.localStorage.getItem(MODE_KEY) === 'integrale' ? 'integrale' : 'decouverte';
  } catch {
    return 'decouverte';
  }
}

export function saveReaderMode(mode: ReaderMode) {
  try {
    window.localStorage.setItem(MODE_KEY, mode);
  } catch {
    // Stockage indisponible : préférence non conservée.
  }
}

type Stored = Record<string, number>;

function sections(): Stored {
  try {
    window.localStorage.removeItem(LEGACY_SECTION_KEY);
    const value = JSON.parse(window.localStorage.getItem(SECTION_KEY) ?? '{}') as unknown;
    return value && typeof value === 'object' ? (value as Stored) : {};
  } catch {
    return {};
  }
}

const slot = (owner: string, lessonRef: string) => `${owner}:${lessonRef}`;

/** Séquence enregistrée pour ce compte et cette leçon (0 sans compte ou sans enregistrement). */
export function readerSection(owner: string | null, lessonRef: string): number {
  if (!owner) return 0;
  const value = sections()[slot(owner, lessonRef)];
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : 0;
}

export function saveReaderSection(owner: string | null, lessonRef: string, section: number) {
  if (!owner) return;
  try {
    const current = sections();
    const key = slot(owner, lessonRef);
    delete current[key];
    // Les plus récentes en dernier ; on n'en garde qu'un nombre limité.
    const entries = [...Object.entries(current), [key, section] as const].slice(-MAX_LESSONS);
    window.localStorage.setItem(SECTION_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Stockage indisponible.
  }
}
