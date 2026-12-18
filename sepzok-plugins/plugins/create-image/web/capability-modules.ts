/** Settings row for on-device image creation. Hidden unless this plugin's capability is on. */
export const capabilityModules = [
  {
    id: 'image-ondevice-fast',
    slot: 'image',
    titleKey: 'settings.page.ai.ondeviceImage',
    install: 'pack',
    packId: 'image-ondevice-fast',
    dependsOnPackIds: ['image-engine-ondevice'],
    capability: 'create.image',
    whenOnDeviceSettings: true,
  },
] as const
