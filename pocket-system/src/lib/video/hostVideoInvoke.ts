import { HOST_SLOTS } from '../capability/slots.ts'
import { invokeHostSlot } from '../capability/slotRouter.ts'

export async function invokePocketVideoCapability(
  name: string,
  args: unknown,
): Promise<unknown> {
  const method = name === 'edit' || name === 'video_edit' ? 'edit' : name
  return invokeHostSlot(HOST_SLOTS.videoEdit, method, args, {
    preferredProviderId: 'video-edit-media3',
  })
}