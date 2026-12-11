import { createDemoData, type DemoData } from './demoSeed'

const DATA_KEY = 'edulog.tutorial.data'

function storage(): Storage | null {
  try { return typeof sessionStorage === 'undefined' ? null : sessionStorage } catch { return null }
}

/**
 * The demo data the sandbox serves. Changes are kept in sessionStorage, so a
 * reload in the middle of a lesson keeps what the user already did; starting
 * or leaving a lesson resets it.
 */
export class SandboxData {
  readonly data: DemoData

  constructor(data: DemoData) { this.data = data }

  static load(today = new Date()): SandboxData {
    try {
      const saved = storage()?.getItem(DATA_KEY)
      // Fields added to the demo data later are filled from a fresh copy.
      if (saved) return new SandboxData({ ...createDemoData(today), ...JSON.parse(saved) as DemoData })
    } catch { /* fall back to fresh demo data */ }
    return new SandboxData(createDemoData(today))
  }

  save() {
    try { storage()?.setItem(DATA_KEY, JSON.stringify(this.data)) } catch { /* the lesson still works without reload safety */ }
  }
}

export function resetSandboxData() {
  storage()?.removeItem(DATA_KEY)
}
