/** Server types that run a mod loader on top of Minecraft, set by the modpack they were created from. */
export const modLoaderTypes = ['fabric', 'forge', 'neoforge'] as const

export function isModLoaderType(type: string): boolean {
  return (modLoaderTypes as readonly string[]).includes(type)
}
