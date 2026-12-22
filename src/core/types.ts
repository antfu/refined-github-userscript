export type CleanupFn = () => void

export interface OptionRef<T> {
  value: T
}

export interface UseOptionConfig {
  reload?: boolean
  onChange?: (value: boolean) => void
}

interface FeatureContext {
  url: URL
  previousUrl?: URL
}

export interface FeatureDefinition {
  id: string
  name: string
  description: string
  optionKey: string
  match: (url: URL) => boolean
  registerOptions?: () => void
  setup: (ctx: FeatureContext) => CleanupFn | void
}

export interface FeatureManager {
  run: () => void
  start: () => CleanupFn
  stop: () => void
}
