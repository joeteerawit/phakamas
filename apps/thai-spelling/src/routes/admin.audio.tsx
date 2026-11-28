import { createFileRoute, redirect } from '@tanstack/react-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import { allLessons } from '../lessons'
import {
  clipCatalog,
  DEFAULT_RATE,
  DEFAULT_VOICE,
  VOICES,
  type AudioOverrides,
  type CatalogClip,
  type ClipOverride,
  type VoiceSettings,
} from '../lessons/audio-clips'

// Dev-only tool to fix a wrong-sounding clip: change its text, rate or voice (per part for spelling
// clips), regenerate it with scripts/gen-audio.sh and keep the fix in src/lessons/audio-overrides.json.
// The API lives in the dev server (scripts/admin-audio.ts), so the deployed site redirects to /.
export const Route = createFileRoute('/admin/audio')({
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw redirect({ to: '/', replace: true })
  },
  component: AdminAudio,
})

const API = '/__admin/audio'
const catalog = clipCatalog(allLessons)

function AdminAudio() {
  const [overrides, setOverrides] = useState<AudioOverrides | null>(null)
  const [query, setQuery] = useState('')
  const [lessonId, setLessonId] = useState('')
  const [onlyFixed, setOnlyFixed] = useState(false)

  useEffect(() => {
    fetch(API).then(async (res) => setOverrides(await res.json()))
  }, [])

  const clips = useMemo(
    () =>
      catalog.filter(
        (clip) =>
          (!lessonId || clip.lessonIds.includes(lessonId)) &&
          (!onlyFixed || overrides?.[clip.id]) &&
          (!query ||
            clip.id.includes(query) ||
            clip.text.includes(query) ||
            Boolean(overrides?.[clip.id]?.text?.includes(query))),
      ),
    [query, lessonId, onlyFixed, overrides],
  )

  if (!overrides) return <p className="p-(--space-lg)">กำลังโหลด…</p>

  return (
    <main className="h-dvh overflow-auto bg-card px-(--space-md) py-(--space-lg) text-foreground">
      <div className="mx-auto flex max-w-5xl flex-col gap-(--space-md)">
        <h1 className="font-heading text-heading-lg font-bold text-primary">แก้เสียง</h1>
        <div className="flex flex-wrap gap-(--space-sm)">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ค้นหา id หรือข้อความ"
            aria-label="ค้นหา"
            className="min-h-[44px] flex-1 rounded border-2 border-border px-(--space-sm)"
          />
          <select
            value={lessonId}
            onChange={(e) => setLessonId(e.target.value)}
            aria-label="บทเรียน"
            className="min-h-[44px] rounded border-2 border-border px-(--space-sm)"
          >
            <option value="">ทุกบทเรียน</option>
            {allLessons.map((lesson) => (
              <option key={lesson.id} value={lesson.id}>
                {lesson.finalGroup}
              </option>
            ))}
          </select>
          <label className="flex min-h-[44px] items-center gap-(--space-xs)">
            <input type="checkbox" checked={onlyFixed} onChange={(e) => setOnlyFixed(e.target.checked)} />
            เฉพาะที่แก้แล้ว
          </label>
        </div>
        <p className="text-muted-foreground">{clips.length} คลิป</p>
        <ul className="flex list-none flex-col gap-(--space-sm) p-0">
          {clips.map((clip) => (
            <li key={clip.id}>
              <ClipRow clip={clip} saved={overrides[clip.id]} onSaved={setOverrides} />
            </li>
          ))}
        </ul>
      </div>
    </main>
  )
}

function ClipRow({
  clip,
  saved,
  onSaved,
}: {
  clip: CatalogClip
  saved: ClipOverride | undefined
  onSaved: (overrides: AudioOverrides) => void
}) {
  const [draft, setDraft] = useState<ClipOverride>(saved ?? {})
  const [status, setStatus] = useState<string>('')
  const [busy, setBusy] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  // A timestamp, not a counter: a counter restarts at each page load and would hit the cached old mp3.
  const [version, setVersion] = useState(() => Date.now())
  const player = useRef<HTMLAudioElement>(null)

  useEffect(() => {
    if (!busy) return
    const started = Date.now()
    const tick = setInterval(() => setElapsed(Math.round((Date.now() - started) / 1000)), 1000)
    return () => clearInterval(tick)
  }, [busy])

  const save = async (override: ClipOverride | null) => {
    setBusy(true)
    setElapsed(0)
    setStatus('')
    try {
      const res = await fetch(API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: clip.id, override: override && clean(override) }),
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error)
      onSaved(body)
      if (!override) setDraft({})
      setVersion(Date.now())
      setStatus('สร้างแล้ว')
      // Play the new sound straight away; the <audio> picks up the new src on the next render.
      requestAnimationFrame(() => void player.current?.play().catch(() => {}))
    } catch (error) {
      setStatus(`ผิดพลาด: ${error instanceof Error ? error.message : error}`)
    } finally {
      setBusy(false)
    }
  }

  const setPart = (i: number, part: VoiceSettings) =>
    setDraft((d) => {
      const parts = clip.spelling!.map((_, j) => d.parts?.[j] ?? {})
      parts[i] = part
      return { ...d, parts }
    })

  return (
    <article className="flex flex-col gap-(--space-xs) rounded border-2 border-border p-(--space-sm)">
      <header className="flex flex-wrap items-baseline gap-x-(--space-sm)">
        <strong className="text-body-lg">{clip.text}</strong>
        <code className="text-muted-foreground">{clip.id}</code>
        <span className="text-muted-foreground">{clip.lessonIds.join(', ')}</span>
        {saved && <span className="font-bold text-primary">แก้แล้ว</span>}
      </header>
      {/* ?v= skips the browser's cached mp3 after a regenerate. */}
      <audio ref={player} controls preload="none" src={`/assets/audio/${clip.id}.mp3?v=${version}`} className="w-full" />
      {/* A spelling clip is spoken part by part, so its own rate and voice only set the parts' defaults. */}
      <VoiceFields value={draft} onChange={setDraft} placeholderText={clip.spelling ? undefined : clip.text} />
      {clip.spelling?.map((text, i) => (
        <div key={i} className="flex items-center gap-(--space-xs) pl-(--space-md)">
          <span className="w-16 shrink-0 text-muted-foreground">ส่วน {i + 1}</span>
          <VoiceFields
            value={draft.parts?.[i] ?? {}}
            onChange={(part) => setPart(i, part)}
            placeholderText={text}
            placeholderRate={draft.rate}
          />
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-(--space-sm)">
        <button
          type="button"
          disabled={busy}
          onClick={() => save(draft)}
          className="min-h-[44px] rounded bg-primary px-(--space-md) font-bold text-on-primary disabled:opacity-50"
        >
          สร้างเสียงใหม่
        </button>
        <button
          type="button"
          disabled={busy || !saved}
          onClick={() => save(null)}
          className="min-h-[44px] rounded border-2 border-border px-(--space-md) disabled:opacity-50"
        >
          กลับเป็นค่าเริ่มต้น
        </button>
        {/* edge-tts sometimes returns no audio and gen-audio.sh retries, so show that it is still working. */}
        <span role="status">{busy ? `กำลังสร้าง… ${elapsed} วิ` : status}</span>
      </div>
    </article>
  )
}

/** Text, rate and voice inputs; an empty input means "use the clip's or the default". */
function VoiceFields({
  value,
  onChange,
  placeholderText,
  placeholderRate = DEFAULT_RATE,
}: {
  value: VoiceSettings
  onChange: (value: VoiceSettings) => void
  /** The text this field speaks by default; leave out to hide the text input. */
  placeholderText?: string
  placeholderRate?: number
}) {
  return (
    <div className="flex flex-1 flex-wrap justify-end gap-(--space-xs)">
      {placeholderText !== undefined && (
        // Filled with what is actually read, so a wrong word can be respelled in place (แม่กม → แม่กลม).
        // Typing it back to the original drops the override; an empty field saves as the original too.
        <label className="flex basis-full items-start gap-(--space-xs)">
          <span className="shrink-0 pt-(--space-xs)">คำอ่าน</span>
          <textarea
            rows={placeholderText.length > 40 ? 2 : 1}
            value={value.text ?? placeholderText}
            onChange={(e) => {
              const text = e.target.value
              onChange({ ...value, text: text === placeholderText ? undefined : text })
            }}
            className={`min-h-[44px] flex-1 resize-y rounded border-2 px-(--space-sm) py-(--space-xs) ${value.text ? 'border-primary' : 'border-border'}`}
          />
        </label>
      )}
      <label className="flex items-center gap-(--space-xs)">
        ความเร็ว %
        <input
          type="number"
          step={5}
          min={-60}
          max={100}
          value={value.rate ?? ''}
          onChange={(e) => onChange({ ...value, rate: e.target.value === '' ? undefined : Number(e.target.value) })}
          placeholder={String(placeholderRate)}
          className="min-h-[44px] w-20 rounded border-2 border-border px-(--space-sm)"
        />
      </label>
      <select
        value={value.voice ?? ''}
        onChange={(e) => onChange({ ...value, voice: e.target.value || undefined })}
        aria-label="เสียง"
        className="min-h-[44px] rounded border-2 border-border px-(--space-sm)"
      >
        <option value="">ค่าเริ่มต้น ({short(DEFAULT_VOICE)})</option>
        {VOICES.map((voice) => (
          <option key={voice} value={voice}>
            {short(voice)}
          </option>
        ))}
      </select>
    </div>
  )
}

const short = (voice: string) => voice.replace(/^th-TH-|Neural$/g, '')

/** Drops empty fields and all-empty parts so the JSON only holds real fixes. */
function clean(override: ClipOverride): ClipOverride {
  const pick = (v: VoiceSettings) =>
    Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined && x !== '')) as VoiceSettings
  const parts = override.parts?.map(pick)
  const { parts: _, ...rest } = override
  return { ...pick(rest), ...(parts?.some((p) => Object.keys(p).length) && { parts }) }
}
