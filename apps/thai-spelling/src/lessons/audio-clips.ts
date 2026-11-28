import type { AudioClip, Lesson } from './types.ts'

/**
 * Every AudioClip anywhere in `lesson`, in data order, de-duplicated by id.
 * Walks the data generically so clips added by later Steps are picked up
 * by scripts/gen-audio.sh without touching this file.
 */
export function audioClips(lesson: Lesson): AudioClip[] {
  const clips = new Map<string, AudioClip>()
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) return value.forEach(visit)
    if (typeof value !== 'object' || value === null) return
    const { id, text } = value as Partial<AudioClip>
    if (typeof id === 'string' && typeof text === 'string') {
      if (!clips.has(id)) clips.set(id, { id, text })
      return
    }
    Object.values(value).forEach(visit)
  }
  visit(lesson)
  return [...clips.values()]
}

/** One clip to generate: `spelling` holds its parts (ลอ, อิ, งอ, ลิง) for spelling clips. */
export type CatalogClip = AudioClip & { spelling?: readonly string[]; lessonIds: string[] }

/** Every clip of `lessons`, once per id, with the Lessons that use it. */
export function clipCatalog(lessons: readonly Lesson[]): CatalogClip[] {
  const spelling = new Map(
    lessons.flatMap((lesson) => lesson.spotting.sets.flat()).map((w) => [w.spellingAudio.id, w.spelling]),
  )
  const catalog = new Map<string, CatalogClip>()
  for (const lesson of lessons) {
    for (const clip of audioClips(lesson)) {
      const entry = catalog.get(clip.id) ?? { ...clip, spelling: spelling.get(clip.id), lessonIds: [] }
      entry.lessonIds.push(lesson.id)
      catalog.set(clip.id, entry)
    }
  }
  return [...catalog.values()]
}

export const VOICES = ['th-TH-PremwadeeNeural', 'th-TH-NiwatNeural'] as const
export const DEFAULT_VOICE = VOICES[0]
/** Percent faster (+) or slower (-) than the voice's normal pace. */
export const DEFAULT_RATE = -25

/** How to speak one piece of text; every field falls back to the clip's, then the defaults. */
export type VoiceSettings = { text?: string; rate?: number; voice?: string }
/** A fix for one clip (src/lessons/audio-overrides.json), with one entry per part for spelling clips. */
export type ClipOverride = VoiceSettings & { parts?: readonly VoiceSettings[] }
export type AudioOverrides = Readonly<Record<string, ClipOverride>>

export type ResolvedVoice = { text: string; rate: number; voice: string }
export type ResolvedClip = ResolvedVoice & { id: string; parts?: ResolvedVoice[] }

/** What gen-audio.sh speaks for `clip`: the override over the clip's own text and the defaults. */
export function resolveClip(clip: CatalogClip, override: ClipOverride = {}): ResolvedClip {
  const base = {
    text: override.text || clip.text,
    rate: override.rate ?? DEFAULT_RATE,
    voice: override.voice || DEFAULT_VOICE,
  }
  const parts = clip.spelling?.map((text, i) => {
    const part = override.parts?.[i] ?? {}
    return { text: part.text || text, rate: part.rate ?? base.rate, voice: part.voice || base.voice }
  })
  return { id: clip.id, ...base, ...(parts && { parts }) }
}

/** edge-tts's --rate value, e.g. -25 → "-25%". */
export const edgeRate = (rate: number) => `${rate >= 0 ? '+' : ''}${rate}%`
