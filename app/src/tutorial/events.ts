/** Fired by the tutorial sandbox for every write it accepts. */
export const TUTORIAL_WRITE_EVENT = 'edulog:tutorial-write'
export type TutorialWriteDetail = { method: string; path: string }
