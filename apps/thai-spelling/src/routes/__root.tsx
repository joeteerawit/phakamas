import { createRootRoute, Outlet, useRouterState } from '@tanstack/react-router'
import { Analytics } from '@vercel/analytics/react'
import { MotionConfig } from 'motion/react'
import { useEffect } from 'react'
import { setInLesson } from '../audio/music'

export const Route = createRootRoute({
  component: RootLayout,
})

function RootLayout() {
  // Background music plays only inside a Lesson (cover, Map and Steps), never on the picker or /admin.
  const inLesson = useRouterState({ select: (s) => s.location.pathname.startsWith('/lesson/') })
  useEffect(() => setInLesson(inLesson), [inLesson])

  return (
    <MotionConfig reducedMotion="user">
      <Outlet />
      <Analytics />
    </MotionConfig>
  )
}
