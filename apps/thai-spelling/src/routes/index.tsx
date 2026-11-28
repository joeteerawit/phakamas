import { createFileRoute, Link } from '@tanstack/react-router'
import { allLessons } from '../lessons'
import type { Lesson } from '../lessons'
import { getTheme } from '../themes'
import { useLessonSession } from '../session/lessonSession'

// Spec §3 / #43: `/` is the Lesson picker, one card per registered Lesson. The picker belongs to no Lesson, so it
// wears a neutral look of its own (docs/game-concept.md, ADR-0002), never a Lesson's UI Kit. Shared
// `/lesson/<id>/1` links still open a Lesson directly.
export const Route = createFileRoute('/')({
  component: LessonPicker,
})

function LessonPicker() {
  // One Session at a time (session/lessonSession.ts): at most one Lesson shows เรียนต่อ.
  const session = useLessonSession((state) => state.session)
  const resumeStep = (lesson: Lesson) =>
    session?.lessonId === lesson.id && session.currentStep > 1 ? session.currentStep : null

  return (
    <main className="h-dvh overflow-auto bg-card px-(--space-md) py-(--space-xl) text-foreground">
      <div className="mx-auto flex max-w-5xl flex-col gap-(--space-xl)">
        <header className="flex flex-col gap-(--space-xs) text-center">
          <h1 className="font-heading text-heading-lg font-bold text-primary">เลือกบทเรียน</h1>
          <p className="text-body-lg text-muted-foreground">แตะบทเรียนที่อยากเล่น</p>
        </header>

        <ul className="grid list-none grid-cols-1 gap-(--space-lg) p-0 sm:grid-cols-2 lg:grid-cols-3">
          {allLessons.map((lesson) => (
            <li key={lesson.id}>
              <LessonCard lesson={lesson} resumeStep={resumeStep(lesson)} />
            </li>
          ))}
        </ul>
      </div>
    </main>
  )
}

function LessonCard({ lesson, resumeStep }: { lesson: Lesson; resumeStep: number | null }) {
  const { mascot } = getTheme(lesson.theme)
  // The accessible name carries everything the card shows: มาตรา, setting, Mascot, and whether it can be resumed.
  const label = resumeStep
    ? `${lesson.finalGroup} ${lesson.title} มี${mascot.name}นำทาง เรียนต่อ (ขั้น ${resumeStep})`
    : `${lesson.finalGroup} ${lesson.title} มี${mascot.name}นำทาง`

  return (
    <Link
      to="/lesson/$lessonId/$step"
      params={{ lessonId: lesson.id, step: '1' }}
      aria-label={label}
      className="flex h-full min-h-[44px] flex-col gap-(--space-md) rounded-storybook border-2 border-border bg-card p-(--space-lg) text-center no-underline shadow-comic transition-transform hover:-translate-y-1 focus-visible:-translate-y-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:focus-visible:translate-y-0"
    >
      <span aria-hidden="true" className="flex flex-col items-center gap-(--space-sm)">
        <span className="flex size-[140px] items-center justify-center">
          <img src={mascot.poses.cover} alt="" draggable={false} className="max-h-full max-w-full object-contain" />
        </span>
        <span className="font-heading text-heading-lg font-bold text-primary">{lesson.finalGroup}</span>
        <span className="text-body-lg font-bold text-foreground">{lesson.title}</span>
        <span className="text-body text-muted-foreground">มี{mascot.name}นำทาง</span>
        {resumeStep && (
          <span className="mt-(--space-xs) inline-flex items-center rounded-clay bg-primary px-(--space-md) py-(--space-xs) text-button font-bold text-on-primary">
            เรียนต่อ (ขั้น {resumeStep})
          </span>
        )}
      </span>
    </Link>
  )
}
