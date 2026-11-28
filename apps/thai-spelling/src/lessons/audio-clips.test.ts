import { describe, expect, it } from 'vitest'
import {
  audioClips,
  clipCatalog,
  DEFAULT_RATE,
  DEFAULT_VOICE,
  edgeRate,
  resolveClip,
  VOICES,
  type AudioOverrides,
} from './audio-clips'
import overrides from './audio-overrides.json'
import { allLessons } from './index'
import { maeKom } from './mae-kom'
import { maeKop } from './mae-kop'
import { maeKong } from './mae-kong'

// Keys look like /public/assets/audio/intro.mp3.
// Background music (#20) is not an AudioClip.
const mp3s = Object.keys(import.meta.glob(['/public/assets/audio/**/*.mp3', '!/public/assets/audio/music/**']))
const everyClip = allLessons.flatMap(audioClips)

describe('audioClips', () => {
  it('finds every AudioClip in the Lesson data, once each', () => {
    expect(audioClips(maeKong).map((clip) => clip.id)).toEqual([
      'intro',
      'vocabulary/ling',
      'vocabulary/chang',
      'vocabulary/dang',
      'vocabulary/rang',
      'vocabulary/khang',
      'vocabulary/phueng',
      'explanations/mae-kong',
      'spelling/ling',
      'spelling/chang',
      'spelling/dang',
      'spelling/rang',
      'spelling/khang',
      'spelling/phueng',
      'vocabulary/ngu',
      'vocabulary/ban',
      'vocabulary/kom',
      'vocabulary/sung',
      'vocabulary/lung',
      'vocabulary/ngao',
      'feedback/keng-mak',
      'vocabulary/mong',
      'vocabulary/fang',
      'vocabulary/rong',
      'feedback/correct',
      'rhyme/line-01',
      'rhyme/line-02',
      'rhyme/line-03',
      'rhyme/line-04',
      'sentences/sentence-01',
      'sentences/sentence-02',
    ])
  })

  it('finds every แม่กม AudioClip, reusing the shared word and feedback clips', () => {
    expect(audioClips(maeKom).map((clip) => clip.id)).toEqual([
      'explanations/mae-kom-intro',
      'vocabulary/rom',
      'vocabulary/lom',
      'vocabulary/som',
      'vocabulary/nom',
      'vocabulary/phom',
      'vocabulary/cham',
      'explanations/mae-kom',
      'spelling/rom',
      'spelling/lom',
      'spelling/som',
      'spelling/nom',
      'spelling/phom',
      'spelling/cham',
      'vocabulary/maeo',
      'vocabulary/yim',
      'vocabulary/ma',
      'vocabulary/ling',
      'vocabulary/kaem',
      'vocabulary/mue',
      'feedback/keng-mak',
      'vocabulary/kam',
      'vocabulary/chom',
      'feedback/correct',
      'rhyme/mae-kom/line-01',
      'rhyme/mae-kom/line-02',
      'rhyme/mae-kom/line-03',
      'rhyme/mae-kom/line-04',
      'sentences/mae-kom/sentence-01',
      'sentences/mae-kom/sentence-02',
    ])
  })

  it('finds every แม่กบ AudioClip, reusing the shared word and feedback clips', () => {
    expect(audioClips(maeKop).map((clip) => clip.id)).toEqual([
      'explanations/mae-kop-intro',
      'vocabulary/kop',
      'vocabulary/phap-fold',
      'vocabulary/chap',
      'vocabulary/phap',
      'vocabulary/chep',
      'vocabulary/ap',
      'explanations/mae-kop',
      'spelling/kop',
      'spelling/phap-fold',
      'spelling/chap',
      'spelling/phap',
      'spelling/chep',
      'spelling/ap',
      'vocabulary/bai-mai',
      'vocabulary/chup',
      'vocabulary/pu',
      'vocabulary/rom',
      'vocabulary/dap',
      'vocabulary/ban',
      'feedback/keng-mak',
      'vocabulary/rap',
      'vocabulary/chop',
      'feedback/correct',
      'rhyme/mae-kop/line-01',
      'rhyme/mae-kop/line-02',
      'rhyme/mae-kop/line-03',
      'rhyme/mae-kop/line-04',
      'sentences/mae-kop/sentence-01',
      'sentences/mae-kop/sentence-02',
    ])
  })

  it('gives an id the same text in every Lesson, so one mp3 fits all of them', () => {
    const texts = new Map<string, Set<string>>()
    for (const { id, text } of everyClip) texts.set(id, (texts.get(id) ?? new Set()).add(text))
    expect([...texts].filter(([, set]) => set.size > 1)).toEqual([])
  })

  it('has a committed mp3 for every audio ID of every Lesson (run scripts/gen-audio.sh if this fails)', () => {
    const missing = everyClip
      .map((clip) => `/public/assets/audio/${clip.id}.mp3`)
      .filter((path) => !mp3s.includes(path))
    expect([...new Set(missing)]).toEqual([])
  })

  it('has no orphan mp3 that no Lesson AudioClip uses', () => {
    const used = everyClip.map((clip) => `/public/assets/audio/${clip.id}.mp3`)
    expect(mp3s.filter((path) => !used.includes(path))).toEqual([])
  })
})

describe('audio overrides', () => {
  const catalog = new Map(clipCatalog(allLessons).map((clip) => [clip.id, clip]))

  it('fixes only clips that exist, with one part entry per spelling part', () => {
    const bad = Object.entries(overrides as AudioOverrides).filter(([id, override]) => {
      const clip = catalog.get(id)
      if (!clip) return true
      return override.parts !== undefined && override.parts.length !== (clip.spelling?.length ?? -1)
    })
    expect(bad.map(([id]) => id)).toEqual([])
  })

  it('layers a part over its clip over the defaults', () => {
    const clip = catalog.get('spelling/ling')!
    const resolved = resolveClip(clip, { rate: -40, parts: [{ rate: -10 }, {}, { voice: VOICES[1], text: 'งอ' }, {}] })
    expect(resolved.parts).toEqual([
      { text: 'ลอ', rate: -10, voice: DEFAULT_VOICE },
      { text: 'อิ', rate: -40, voice: DEFAULT_VOICE },
      { text: 'งอ', rate: -40, voice: VOICES[1] },
      { text: 'ลิง', rate: -40, voice: DEFAULT_VOICE },
    ])
    const intro = catalog.get('intro')!
    expect(resolveClip(intro)).toEqual({ id: 'intro', text: intro.text, rate: DEFAULT_RATE, voice: DEFAULT_VOICE })
    expect(edgeRate(-25)).toBe('-25%')
    expect(edgeRate(10)).toBe('+10%')
  })
})
