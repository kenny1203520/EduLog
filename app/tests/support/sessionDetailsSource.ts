import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

// The class page is split into the view, its composables and its section components.
// The contract covers the page as a whole, so it reads all of them.
const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8')
const SESSION_DETAILS_FILES = [
    'src/views/SessionDetailsView.vue',
    'src/composables/session/useSessionWorkspace.ts',
    'src/composables/session/useSessionReportEditor.ts',
    'src/composables/session/useSessionRealtime.ts',
    'src/composables/session/useStudentProgress.ts',
    'src/composables/session/useSessionCalendar.ts',
    'src/components/classroom/SessionHeader.vue',
    'src/components/classroom/OccurrenceNavigatorCard.vue',
]
export const source = SESSION_DETAILS_FILES.map(read).join('\n')
