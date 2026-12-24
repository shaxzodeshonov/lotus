import '@fontsource/cormorant-garamond/600.css'
import '@fontsource/cormorant-garamond/500-italic.css'
import '@fontsource/noto-serif/500.css'
import '@fontsource/noto-naskh-arabic/500.css'
import '@fontsource/noto-nastaliq-urdu/500.css'
import '@fontsource/noto-serif-hebrew/500.css'
import '@fontsource/noto-serif-devanagari/500.css'
import '@fontsource/noto-serif-bengali/500.css'
import '@fontsource/noto-serif-gurmukhi/500.css'
import '@fontsource/noto-serif-gujarati/500.css'
import '@fontsource/noto-serif-oriya/500.css'
import '@fontsource/noto-serif-tamil/500.css'
import '@fontsource/noto-serif-telugu/500.css'
import '@fontsource/noto-serif-kannada/500.css'
import '@fontsource/noto-serif-malayalam/500.css'
import '@fontsource/noto-serif-sinhala/500.css'
import '@fontsource/noto-serif-thai/500.css'
import '@fontsource/noto-serif-lao/500.css'
import '@fontsource/noto-serif-khmer/500.css'
import '@fontsource/noto-serif-myanmar/500.css'
import '@fontsource/noto-serif-tibetan/500.css'
import '@fontsource/noto-serif-ethiopic/500.css'
import '@fontsource/noto-serif-georgian/500.css'
import '@fontsource/noto-serif-armenian/500.css'
import '@fontsource/noto-serif-jp/500.css'
import '@fontsource/noto-serif-kr/500.css'
import '@fontsource/noto-serif-sc/500.css'
import '@fontsource/noto-serif-tc/500.css'
import type { Phrase } from '../data/phrases'

/** Noto is sturdier than Cormorant, so it is set one step lighter to keep an even tone. */
const weightOf = (family: string) => (family.startsWith('Noto') ? 500 : 600)

const byLanguage: Record<string, string> = {
  Urdu: 'Noto Nastaliq Urdu',
  Cantonese: 'Noto Serif TC',
  'Mandarin Chinese': 'Noto Serif SC',
}

const byScript: [RegExp, string][] = [
  [/\p{Script=Arabic}/u, 'Noto Naskh Arabic'],
  [/\p{Script=Hebrew}/u, 'Noto Serif Hebrew'],
  [/\p{Script=Devanagari}/u, 'Noto Serif Devanagari'],
  [/\p{Script=Bengali}/u, 'Noto Serif Bengali'],
  [/\p{Script=Gurmukhi}/u, 'Noto Serif Gurmukhi'],
  [/\p{Script=Gujarati}/u, 'Noto Serif Gujarati'],
  [/\p{Script=Oriya}/u, 'Noto Serif Oriya'],
  [/\p{Script=Tamil}/u, 'Noto Serif Tamil'],
  [/\p{Script=Telugu}/u, 'Noto Serif Telugu'],
  [/\p{Script=Kannada}/u, 'Noto Serif Kannada'],
  [/\p{Script=Malayalam}/u, 'Noto Serif Malayalam'],
  [/\p{Script=Sinhala}/u, 'Noto Serif Sinhala'],
  [/\p{Script=Thai}/u, 'Noto Serif Thai'],
  [/\p{Script=Lao}/u, 'Noto Serif Lao'],
  [/\p{Script=Khmer}/u, 'Noto Serif Khmer'],
  [/\p{Script=Myanmar}/u, 'Noto Serif Myanmar'],
  [/\p{Script=Tibetan}/u, 'Noto Serif Tibetan'],
  [/\p{Script=Ethiopic}/u, 'Noto Serif Ethiopic'],
  [/\p{Script=Georgian}/u, 'Noto Serif Georgian'],
  [/\p{Script=Armenian}/u, 'Noto Serif Armenian'],
  [/\p{Script=Hangul}/u, 'Noto Serif KR'],
  [/[\p{Script=Hiragana}\p{Script=Han}]/u, 'Noto Serif JP'],
  // Cormorant has no Greek and lacks these letters. One font per phrase, never a mix.
  [/[\p{Script=Greek}ɔɛ]/u, 'Noto Serif'],
]

export function familyFor(p: Phrase): string {
  return byLanguage[p.lang] ?? byScript.find(([re]) => re.test(p.text))?.[1] ?? 'Cormorant Garamond'
}

export const fontFor = (p: Phrase, px: number) =>
  `${weightOf(familyFor(p))} ${px}px "${familyFor(p)}", "Cormorant Garamond", "Noto Serif", serif`

/** Resolves once every face needed by the phrases (and the caption) is usable by canvas. */
export async function loadFonts(phrases: Phrase[]) {
  const jobs = phrases.map((p) => document.fonts.load(`${weightOf(familyFor(p))} 64px "${familyFor(p)}"`, p.text))
  jobs.push(document.fonts.load('italic 500 64px "Cormorant Garamond"', 'Said a hundred ways'))
  const loaded = await Promise.all(jobs)
  loaded.forEach((faces, i) => {
    if (!faces.length && phrases[i]) console.error(`No font face loaded for ${phrases[i].lang}`)
  })
  await document.fonts.ready
}
