declare global {
  function GM_getValue<T>(key: string, defaultValue: T): T
  function GM_setValue<T>(key: string, value: T): void
  function GM_registerMenuCommand(name: string, listener: () => void): string | number | void
  function GM_unregisterMenuCommand(id: string | number): void
}

export {}
