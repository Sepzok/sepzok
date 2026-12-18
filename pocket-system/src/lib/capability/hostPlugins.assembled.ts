import type { HostPlugin } from './hostPluginTypes.ts'
import type { HostUnitRegistration } from './hostUnitRegistration.ts'
import { hostPlugin as lightAppRuntime, hostRegistration as lightAppRuntimeRegistration } from './kernel-host-units/light-app-runtime.ts'
import { hostPlugin as llmLocal, hostRegistration as llmLocalRegistration } from '../../../plugins/ai-access-byok/web/host-units/llm-local.ts'
import { hostPlugin as llmChatFacade, hostRegistration as llmChatFacadeRegistration } from './kernel-host-units/llm-chat-facade.ts'
import { hostPlugin as slmChatFacade, hostRegistration as slmChatFacadeRegistration } from '../../../plugins/slm-reply/web/host-units/slm-chat-facade.ts'
import { hostPlugin as imageOndeviceFacade, hostRegistration as imageOndeviceFacadeRegistration } from './kernel-host-units/image-ondevice-facade.ts'
import { hostPlugin as imageOndeviceSdcpp, hostRegistration as imageOndeviceSdcppRegistration } from '../../../plugins/ondevice-engine-sdcpp/web/host-units/image-ondevice-sdcpp.ts'
import { hostPlugin as ocrOndeviceFacade, hostRegistration as ocrOndeviceFacadeRegistration } from './kernel-host-units/ocr-ondevice-facade.ts'
import { hostPlugin as ocrOndeviceRapid, hostRegistration as ocrOndeviceRapidRegistration } from '../../../plugins/ondevice-engine-ort/web/host-units/ocr-ondevice-rapid.ts'
import { hostPlugin as videoEditFacade, hostRegistration as videoEditFacadeRegistration } from '../../../plugins/create-video/web/host-units/video-edit-facade.ts'
import { hostPlugin as videoEditMedia3, hostRegistration as videoEditMedia3Registration } from '../../../plugins/create-video/web/host-units/video-edit-media3.ts'
import { hostPlugin as createImage, hostRegistration as createImageRegistration } from '../../../plugins/create-image/web/host-units/create-image.ts'
import { hostPlugin as createVideo, hostRegistration as createVideoRegistration } from '../../../plugins/create-video/web/host-units/create-video.ts'
import { hostPlugin as create3d, hostRegistration as create3dRegistration } from '../../../plugins/create-3d/web/host-units/create-3d.ts'
import { hostPlugin as createGameAssets, hostRegistration as createGameAssetsRegistration } from '../../../plugins/create-game-assets/web/host-units/create-game-assets.ts'
import { hostPlugin as detectOndeviceFacade, hostRegistration as detectOndeviceFacadeRegistration } from './kernel-host-units/detect-ondevice-facade.ts'
import { hostPlugin as detectOndeviceOrt, hostRegistration as detectOndeviceOrtRegistration } from '../../../plugins/ondevice-engine-ort/web/host-units/detect-ondevice-ort.ts'
import { hostPlugin as decisionOndeviceFacade, hostRegistration as decisionOndeviceFacadeRegistration } from './kernel-host-units/decision-ondevice-facade.ts'
import { hostPlugin as decisionOndeviceOrt, hostRegistration as decisionOndeviceOrtRegistration } from '../../../plugins/ondevice-engine-laya/web/host-units/decision-ondevice-ort.ts'
import { hostPlugin as llmOndeviceLlamacpp, hostRegistration as llmOndeviceLlamacppRegistration } from '../../../plugins/ondevice-engine-llamacpp/web/host-units/llm-ondevice-llamacpp.ts'
import { hostPlugin as cloudApiFacade, hostRegistration as cloudApiFacadeRegistration } from './kernel-host-units/cloud-api-facade.ts'
import { hostPlugin as cloudSelfhost, hostRegistration as cloudSelfhostRegistration } from '../../../plugins/cloud-api/web/host-units/cloud-selfhost.ts'
import { hostPlugin as speechMic, hostRegistration as speechMicRegistration } from '../../../plugins/speech-capture/web/host-units/speech-mic.ts'
import { hostPlugin as speechCapture, hostRegistration as speechCaptureRegistration } from '../../../plugins/speech-capture/web/host-units/speech-capture.ts'
import { hostPlugin as speechIme, hostRegistration as speechImeRegistration } from '../../../plugins/composition-input/web/host-units/speech-ime.ts'
import { hostPlugin as imePinyin, hostRegistration as imePinyinRegistration } from '../../../plugins/composition-input/web/host-units/ime-pinyin.ts'
import { hostPlugin as speechAsrFacade, hostRegistration as speechAsrFacadeRegistration } from '../../../plugins/speech-capture/web/host-units/speech-asr-facade.ts'
import { hostPlugin as speechAsrOndeviceLight, hostRegistration as speechAsrOndeviceLightRegistration } from '../../../plugins/ondevice-engine-sherpa/web/host-units/speech-asr-ondevice-light.ts'
import { hostPlugin as speechAsrOndeviceZh, hostRegistration as speechAsrOndeviceZhRegistration } from '../../../plugins/ondevice-engine-sherpa/web/host-units/speech-asr-ondevice-zh.ts'
import { hostPlugin as speechAsrOndeviceMultilang, hostRegistration as speechAsrOndeviceMultilangRegistration } from '../../../plugins/ondevice-engine-sherpa/web/host-units/speech-asr-ondevice-multilang.ts'
import { hostPlugin as speechTtsFacade, hostRegistration as speechTtsFacadeRegistration } from '../../../plugins/speech-synthesis/web/host-units/speech-tts-facade.ts'
import { hostPlugin as speechSynthesis, hostRegistration as speechSynthesisRegistration } from '../../../plugins/speech-synthesis/web/host-units/speech-synthesis.ts'
import { hostPlugin as speechTtsSystem, hostRegistration as speechTtsSystemRegistration } from '../../../plugins/speech-tts-system/web/host-units/speech-tts-system.ts'
import { hostPlugin as speechTtsOndeviceXiaoya, hostRegistration as speechTtsOndeviceXiaoyaRegistration } from '../../../plugins/ondevice-engine-sherpa/web/host-units/speech-tts-ondevice-xiaoya.ts'
import { hostPlugin as speechTtsOndeviceQuality, hostRegistration as speechTtsOndeviceQualityRegistration } from '../../../plugins/ondevice-engine-sherpa/web/host-units/speech-tts-ondevice-quality.ts'
import { hostPlugin as speechTtsOndeviceExpress, hostRegistration as speechTtsOndeviceExpressRegistration } from '../../../plugins/ondevice-engine-sherpa/web/host-units/speech-tts-ondevice-express.ts'
import { hostPlugin as speechTtsOndeviceInstruct, hostRegistration as speechTtsOndeviceInstructRegistration } from '../../../plugins/ondevice-engine-sherpa/web/host-units/speech-tts-ondevice-instruct.ts'
import { hostPlugin as webSearch, hostRegistration as webSearchRegistration } from '../../../plugins/web-search/web/host-units/web-search.ts'
import { hostPlugin as connHttp, hostRegistration as connHttpRegistration } from './kernel-host-units/conn-http.ts'
import { hostPlugin as connMcp, hostRegistration as connMcpRegistration } from './kernel-host-units/conn-mcp.ts'
import { hostPlugin as moduleDraw, hostRegistration as moduleDrawRegistration } from '../../../plugins/module-draw/web/host-units/module-draw.ts'
import { hostPlugin as moduleVoxel, hostRegistration as moduleVoxelRegistration } from '../../../plugins/module-voxel/web/host-units/module-voxel.ts'
import { hostPlugin as deviceOrientation, hostRegistration as deviceOrientationRegistration } from './kernel-host-units/device-orientation.ts'
import { hostPlugin as deviceWake, hostRegistration as deviceWakeRegistration } from './kernel-host-units/device-wake.ts'
import { hostPlugin as deviceHaptic, hostRegistration as deviceHapticRegistration } from './kernel-host-units/device-haptic.ts'
import { hostPlugin as deviceMedia, hostRegistration as deviceMediaRegistration } from './kernel-host-units/device-media.ts'
import { hostPlugin as deviceActivity, hostRegistration as deviceActivityRegistration } from './kernel-host-units/device-activity.ts'
import { hostPlugin as deviceMotion, hostRegistration as deviceMotionRegistration } from './kernel-host-units/device-motion.ts'
import { hostPlugin as deviceGamepad, hostRegistration as deviceGamepadRegistration } from './kernel-host-units/device-gamepad.ts'
import { hostPlugin as deviceBridge, hostRegistration as deviceBridgeRegistration } from '../../../plugins/device-bridge/web/host-units/device-bridge.ts'
import { hostPlugin as notifyRemind, hostRegistration as notifyRemindRegistration } from '../../../plugins/alarm-exact/web/host-units/notify-remind.ts'
import { hostPlugin as lanCore, hostRegistration as lanCoreRegistration } from '../../../plugins/lan-core/web/host-units/lan-core.ts'
import { hostPlugin as nodeBase, hostRegistration as nodeBaseRegistration } from '../../../plugins/node-base/web/host-units/node-base.ts'
import { hostPlugin as nodeNearby, hostRegistration as nodeNearbyRegistration } from '../../../plugins/node-nearby/web/host-units/node-nearby.ts'
import { hostPlugin as nodeMine, hostRegistration as nodeMineRegistration } from '../../../plugins/node-mine/web/host-units/node-mine.ts'
import { hostPlugin as nodeMesh, hostRegistration as nodeMeshRegistration } from '../../../plugins/node-mesh/web/host-units/node-mesh.ts'
import { hostPlugin as nodeMeshCompute, hostRegistration as nodeMeshComputeRegistration } from '../../../plugins/node-mesh-compute/web/host-units/node-mesh-compute.ts'
import { hostPlugin as nodeMeshSensor, hostRegistration as nodeMeshSensorRegistration } from '../../../plugins/node-mesh-sensor/web/host-units/node-mesh-sensor.ts'
import { hostPlugin as nodeMeshData, hostRegistration as nodeMeshDataRegistration } from '../../../plugins/node-mesh-data/web/host-units/node-mesh-data.ts'
import { hostPlugin as nodeMeshActions, hostRegistration as nodeMeshActionsRegistration } from '../../../plugins/node-mesh-actions/web/host-units/node-mesh-actions.ts'
import { hostPlugin as nodeLinked, hostRegistration as nodeLinkedRegistration } from '../../../plugins/node-linked/web/host-units/node-linked.ts'
import { hostPlugin as nodeHosted, hostRegistration as nodeHostedRegistration } from '../../../plugins/node-hosted/web/host-units/node-hosted.ts'
import { hostPlugin as castDisplay, hostRegistration as castDisplayRegistration } from '../../../plugins/cast-display/web/host-units/cast-display.ts'
import { hostPlugin as nearbyTransfer, hostRegistration as nearbyTransferRegistration } from '../../../plugins/nearby-transfer/web/host-units/nearby-transfer.ts'
import { hostPlugin as shareSend, hostRegistration as shareSendRegistration } from './kernel-host-units/share-send.ts'
import { hostPlugin as homeInUse, hostRegistration as homeInUseRegistration } from './kernel-host-units/home-in-use.ts'
import { hostPlugin as storageManager, hostRegistration as storageManagerRegistration } from '../../../plugins/storage-manager/web/host-units/storage-manager.ts'
import { hostPlugin as helpDocs, hostRegistration as helpDocsRegistration } from '../../../plugins/help-docs/web/host-units/help-docs.ts'
/** Open host units. Commercial units are assembled from the private plugin roots. */
export const HOST_PLUGIN_UNITS: { plugin: HostPlugin, registration: HostUnitRegistration }[] = [
  { plugin: lightAppRuntime, registration: lightAppRuntimeRegistration },
  { plugin: llmLocal, registration: llmLocalRegistration },
  { plugin: llmChatFacade, registration: llmChatFacadeRegistration },
  { plugin: slmChatFacade, registration: slmChatFacadeRegistration },
  { plugin: imageOndeviceFacade, registration: imageOndeviceFacadeRegistration },
  { plugin: imageOndeviceSdcpp, registration: imageOndeviceSdcppRegistration },
  { plugin: ocrOndeviceFacade, registration: ocrOndeviceFacadeRegistration },
  { plugin: ocrOndeviceRapid, registration: ocrOndeviceRapidRegistration },
  { plugin: videoEditFacade, registration: videoEditFacadeRegistration },
  { plugin: videoEditMedia3, registration: videoEditMedia3Registration },
  { plugin: createImage, registration: createImageRegistration },
  { plugin: createVideo, registration: createVideoRegistration },
  { plugin: create3d, registration: create3dRegistration },
  { plugin: createGameAssets, registration: createGameAssetsRegistration },
  { plugin: detectOndeviceFacade, registration: detectOndeviceFacadeRegistration },
  { plugin: detectOndeviceOrt, registration: detectOndeviceOrtRegistration },
  { plugin: decisionOndeviceFacade, registration: decisionOndeviceFacadeRegistration },
  { plugin: decisionOndeviceOrt, registration: decisionOndeviceOrtRegistration },
  { plugin: llmOndeviceLlamacpp, registration: llmOndeviceLlamacppRegistration },
  { plugin: cloudApiFacade, registration: cloudApiFacadeRegistration },
  { plugin: cloudSelfhost, registration: cloudSelfhostRegistration },
  { plugin: speechMic, registration: speechMicRegistration },
  { plugin: speechCapture, registration: speechCaptureRegistration },
  { plugin: speechIme, registration: speechImeRegistration },
  { plugin: imePinyin, registration: imePinyinRegistration },
  { plugin: speechAsrFacade, registration: speechAsrFacadeRegistration },
  { plugin: speechAsrOndeviceLight, registration: speechAsrOndeviceLightRegistration },
  { plugin: speechAsrOndeviceZh, registration: speechAsrOndeviceZhRegistration },
  { plugin: speechAsrOndeviceMultilang, registration: speechAsrOndeviceMultilangRegistration },
  { plugin: speechTtsFacade, registration: speechTtsFacadeRegistration },
  { plugin: speechSynthesis, registration: speechSynthesisRegistration },
  { plugin: speechTtsSystem, registration: speechTtsSystemRegistration },
  { plugin: speechTtsOndeviceXiaoya, registration: speechTtsOndeviceXiaoyaRegistration },
  { plugin: speechTtsOndeviceQuality, registration: speechTtsOndeviceQualityRegistration },
  { plugin: speechTtsOndeviceExpress, registration: speechTtsOndeviceExpressRegistration },
  { plugin: speechTtsOndeviceInstruct, registration: speechTtsOndeviceInstructRegistration },
  { plugin: webSearch, registration: webSearchRegistration },
  { plugin: connHttp, registration: connHttpRegistration },
  { plugin: connMcp, registration: connMcpRegistration },
  { plugin: moduleDraw, registration: moduleDrawRegistration },
  { plugin: moduleVoxel, registration: moduleVoxelRegistration },
  { plugin: deviceOrientation, registration: deviceOrientationRegistration },
  { plugin: deviceWake, registration: deviceWakeRegistration },
  { plugin: deviceHaptic, registration: deviceHapticRegistration },
  { plugin: deviceMedia, registration: deviceMediaRegistration },
  { plugin: deviceActivity, registration: deviceActivityRegistration },
  { plugin: deviceMotion, registration: deviceMotionRegistration },
  { plugin: deviceGamepad, registration: deviceGamepadRegistration },
  { plugin: deviceBridge, registration: deviceBridgeRegistration },
  { plugin: notifyRemind, registration: notifyRemindRegistration },
  { plugin: lanCore, registration: lanCoreRegistration },
  { plugin: nodeBase, registration: nodeBaseRegistration },
  { plugin: nodeNearby, registration: nodeNearbyRegistration },
  { plugin: nodeMine, registration: nodeMineRegistration },
  { plugin: nodeMesh, registration: nodeMeshRegistration },
  { plugin: nodeMeshCompute, registration: nodeMeshComputeRegistration },
  { plugin: nodeMeshSensor, registration: nodeMeshSensorRegistration },
  { plugin: nodeMeshData, registration: nodeMeshDataRegistration },
  { plugin: nodeMeshActions, registration: nodeMeshActionsRegistration },
  { plugin: nodeLinked, registration: nodeLinkedRegistration },
  { plugin: nodeHosted, registration: nodeHostedRegistration },
  { plugin: castDisplay, registration: castDisplayRegistration },
  { plugin: nearbyTransfer, registration: nearbyTransferRegistration },
  { plugin: shareSend, registration: shareSendRegistration },
  { plugin: homeInUse, registration: homeInUseRegistration },
  { plugin: storageManager, registration: storageManagerRegistration },
  { plugin: helpDocs, registration: helpDocsRegistration },
]
export const HOST_PLUGINS: HostPlugin[] = HOST_PLUGIN_UNITS.map((unit) => unit.plugin)
/** Null on the full index. Android asset bundles list the channel plugins they include. */
export const BUNDLED_CHANNEL_PLUGINS: readonly string[] | null = null
