export const COLLAB_ORIGINS = {
  local: 'local',
  remote: 'remote',
} as const

export type CollabOrigin = (typeof COLLAB_ORIGINS)[keyof typeof COLLAB_ORIGINS]
