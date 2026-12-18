/**
 * Eng-id constants after open-source purge — write and read only sepzok.
 * Mirror of the assembly checkout eng-id leftovers module — keep in sync.
 */

export const DURABLE_LEAF_NEXT = 'sepzok-data' as const
/** Tip does not read prior identity leaves. */
export const DURABLE_LEAF_LEFTOVERS = [] as const

export const NATIVE_LIB_LLM = ['libsepzok_llm.so'] as const
export const NATIVE_LIB_IMAGE = ['libsepzok_image.so'] as const

export const SHIPPING_PACKAGE_LEFTOVER_IDS = [] as const

export const DRAW_FORMAT_NEXT = 'sepzok-draw' as const
export const DRAW_FORMAT_LEFTOVERS = [] as const
export const DRAW_PACKAGE_PREFIX_NEXT = 'sepzok-draw.doc:' as const
export const DRAW_PACKAGE_PREFIX_LEFTOVERS = [] as const
export const DRAW_MIME_NEXT = 'application/vnd.sepzok-draw+json' as const
export const DRAW_MIME_LEFTOVERS = [] as const
export const DRAW_STORAGE_PREFIX_NEXT = 'sepzok-draw.' as const
export const DRAW_STORAGE_PREFIX_LEFTOVERS = [] as const

export const VOXEL_MIME_NEXT = 'application/vnd.sepzok-voxel' as const
export const VOXEL_MIME_LEFTOVERS = [] as const
export const VOXEL_CONNECTION_NEXT = 'sepzok-voxel' as const
export const VOXEL_CONNECTION_LEFTOVERS = [] as const

export const VENDOR_PATH_LEFTOVERS = [] as const
