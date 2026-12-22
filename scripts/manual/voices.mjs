/**
 * The voices that narrate the manual's videos (ADR 0033): Piper models, chosen by the owner by ear on 2026-12-22 —
 * female where Piper has one, free to use and to redistribute the audio. Piper (`piper-tts`, GPL-3.0) is a developer
 * tool only: it makes the audio, which ships inside the videos; the app neither bundles nor runs it.
 *
 * `credit` is written to THIRD_PARTY_NOTICES.md by `npm run notices` (Settings → About in the app).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const VOICES = {
  en: {
    model: 'en_US-ljspeech-medium',
    credit:
      'English: Piper voice `en_US-ljspeech-medium`, trained from scratch on the LJ Speech dataset (keithito.com) — public domain.',
  },
  es: {
    model: 'es_MX-claude-high',
    credit:
      'Spanish: Piper voice `es_MX-claude-high` (HirCoir, Piper-TTS-Spanish) — Apache License 2.0, as stated in its model card.',
  },
  pt: {
    model: 'pt_BR-faber-medium',
    credit:
      'Portuguese: Piper voice `pt_BR-faber-medium`, recordings CC0 (OHF-Voice voice-datasets), fine-tuned from the ' +
      'Piper base model `en_US-hifi_tts_92-medium` (the voice of Cori Samuel, reader 92 of the Hi-Fi TTS dataset by ' +
      'E. Bakhturina, V. Lavrukhin, B. Ginsburg and Y. Zhang, NVIDIA) — Creative ' +
      'Commons Attribution 4.0 (https://creativecommons.org/licenses/by/4.0/).',
  },
};

/**
 * Where Piper is: `PIPER_PYTHON`, a Python with `piper-tts` installed, and `PIPER_VOICES`, a folder holding the models
 * (`python -m piper_tts.download_voices --download-dir <folder> <model>…`). Returns a reason when something is
 * missing, so the video script can say what to do.
 */
export function piperProblem() {
  const python = process.env.PIPER_PYTHON;
  const voices = process.env.PIPER_VOICES;
  if (!python || !voices)
    return 'Set PIPER_PYTHON (a Python with piper-tts) and PIPER_VOICES (the models folder).';
  try {
    execFileSync(python, ['-c', 'import piper_tts'], { stdio: 'ignore' });
  } catch {
    return `${python} cannot import piper_tts: run "${python} -m pip install piper-tts".`;
  }
  const missing = Object.values(VOICES)
    .map((v) => v.model)
    .filter((m) => !existsSync(join(voices, `${m}.onnx`)));
  return missing.length > 0
    ? `Missing voices in ${voices}: run "${python} -m piper_tts.download_voices --download-dir ${voices} ${missing.join(' ')}".`
    : null;
}

/** Speaks `text` in `lang` into a WAV file; returns its length in seconds. */
export function synthesize(lang, text, wav) {
  const voice = VOICES[lang];
  if (!voice) throw new Error(`No voice for ${lang}.`);
  const model = join(process.env.PIPER_VOICES ?? '', `${voice.model}.onnx`);
  // The text goes in on stdin, as UTF-8: accents survive whatever the console's code page is.
  execFileSync(process.env.PIPER_PYTHON ?? 'python', ['-m', 'piper_tts', '-m', model, '-f', wav], {
    input: text,
    stdio: ['pipe', 'ignore', 'pipe'],
    env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' },
  });
  return wavSeconds(wav);
}

/** Length of a PCM WAV file (reads its header). */
export function wavSeconds(wav) {
  const b = readFileSync(wav);
  const byteRate = b.readUInt32LE(28);
  // Find the "data" chunk (Piper writes a plain header, but do not assume its size).
  let at = 12;
  while (at < b.length - 8) {
    const id = b.toString('ascii', at, at + 4);
    const size = b.readUInt32LE(at + 4);
    if (id === 'data') return size / byteRate;
    at += 8 + size;
  }
  throw new Error(`${wav}: no data chunk.`);
}
