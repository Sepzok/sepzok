/** Settings row for on-device video editing. Hidden unless this plugin's capability is on. */
export const capabilityModules = [
  {
    id: 'video-edit-ondevice',
    slot: 'video',
    titleKey: 'settings.page.ai.ondeviceVideo',
    install: 'none',
    capability: 'create.video',
  },
] as const
