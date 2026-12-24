const modLoaderTypes = ['fabric', 'forge', 'neoforge'] as const

/** Server types that run a mod loader on top of Minecraft, set by the modpack they were created from. */
export type ModLoader = (typeof modLoaderTypes)[number]

export function isModLoaderType(type: string): type is ModLoader {
  return (modLoaderTypes as readonly string[]).includes(type)
}

/** Only Paper runs Bukkit-family plugins. */
export function hasPlugins(serverType: string): boolean {
  return serverType === 'paper'
}
