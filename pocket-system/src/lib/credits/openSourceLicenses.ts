/** Direct runtime / native OSS 随造 ships. Keep LICENSES.md in sync. */

import type { CreditCopy } from './thirdPartyCredits.ts'
import { SPEECH_ENGINE_LICENSE } from '../speech/engineManifest.generated.ts'

export type LicenseGroupId = 'web' | 'vendor' | 'android'

export type OpenSourceLicense = {
  id: string
  name: string
  license: 'MIT' | 'Apache-2.0' | 'ISC'
  licenseUrl: string
  homepage: string
  group: LicenseGroupId
  usedIn: CreditCopy
  /** `package.json` dependency name when this is a direct npm dep. */
  npmName?: string
  /** Gradle `group:artifact` without version. */
  androidCoords?: string[]
}

export const FIRST_PARTY_NPM_DEPS = ['sepzok-draw'] as const

export const LICENSE_GROUPS: {
  id: LicenseGroupId
  title: CreditCopy
}[] = [
  { id: 'web', title: { zh: '网页运行时', en: 'Web runtime' } },
  { id: 'vendor', title: { zh: '本机引擎', en: 'On-device engines' } },
  {
    id: 'android',
    title: { zh: '安装版 Android', en: 'Installed Android app' },
  },
]

const MIT = 'https://opensource.org/license/mit'
const APACHE = 'https://www.apache.org/licenses/LICENSE-2.0'
const ISC = 'https://opensource.org/license/isc'

export const OPEN_SOURCE_LICENSES: OpenSourceLicense[] = [
  {
    id: 'react-three-drei',
    name: '@react-three/drei',
    license: 'MIT',
    licenseUrl: MIT,
    homepage: 'https://github.com/pmndrs/drei',
    group: 'web',
    npmName: '@react-three/drei',
    usedIn: { zh: 'Studio 三维辅助', en: 'Studio 3D helpers' },
  },
  {
    id: 'react-three-fiber',
    name: '@react-three/fiber',
    license: 'MIT',
    licenseUrl: MIT,
    homepage: 'https://github.com/pmndrs/react-three-fiber',
    group: 'web',
    npmName: '@react-three/fiber',
    usedIn: { zh: 'Studio 三维渲染', en: 'Studio 3D renderer' },
  },
  {
    id: 'supabase-js',
    name: '@supabase/supabase-js',
    license: 'MIT',
    licenseUrl: MIT,
    homepage: 'https://github.com/supabase/supabase-js',
    group: 'web',
    npmName: '@supabase/supabase-js',
    usedIn: { zh: '线上数据', en: 'Online data' },
  },
  {
    id: 'acorn',
    name: 'acorn',
    license: 'MIT',
    licenseUrl: MIT,
    homepage: 'https://github.com/acornjs/acorn',
    group: 'web',
    npmName: 'acorn',
    usedIn: { zh: '轻应用脚本解析', en: 'Light-app script parsing' },
  },
  {
    id: 'fflate',
    name: 'fflate',
    license: 'MIT',
    licenseUrl: MIT,
    homepage: 'https://github.com/101arrowz/fflate',
    group: 'web',
    npmName: 'fflate',
    usedIn: { zh: '压缩与解包', en: 'Compression and archives' },
  },
  {
    id: 'idb',
    name: 'idb',
    license: 'ISC',
    licenseUrl: ISC,
    homepage: 'https://github.com/jakearchibald/idb',
    group: 'web',
    npmName: 'idb',
    usedIn: { zh: '本机存储', en: 'On-device storage' },
  },
  {
    id: 'jsqr',
    name: 'jsqr',
    license: 'Apache-2.0',
    licenseUrl: APACHE,
    homepage: 'https://github.com/cozmo/jsQR',
    group: 'web',
    npmName: 'jsqr',
    usedIn: { zh: '宿主实时扫码', en: 'Host live QR scan' },
  },
  {
    id: 'lucide-react',
    name: 'lucide-react',
    license: 'ISC',
    licenseUrl: ISC,
    homepage: 'https://lucide.dev',
    group: 'web',
    npmName: 'lucide-react',
    usedIn: { zh: '界面图标', en: 'UI icons' },
  },
  {
    id: 'rapier2d-compat',
    name: '@dimforge/rapier2d-compat',
    license: 'Apache-2.0',
    licenseUrl: APACHE,
    homepage: 'https://github.com/dimforge/rapier',
    group: 'web',
    npmName: '@dimforge/rapier2d-compat',
    usedIn: { zh: '2D 物理', en: '2D physics' },
  },
  {
    id: 'rapier3d-compat',
    name: '@dimforge/rapier3d-compat',
    license: 'Apache-2.0',
    licenseUrl: APACHE,
    homepage: 'https://github.com/dimforge/rapier',
    group: 'web',
    npmName: '@dimforge/rapier3d-compat',
    usedIn: { zh: '3D 物理', en: '3D physics' },
  },
  {
    id: 'react',
    name: 'react',
    license: 'MIT',
    licenseUrl: MIT,
    homepage: 'https://react.dev/',
    group: 'web',
    npmName: 'react',
    usedIn: { zh: '界面', en: 'User interface' },
  },
  {
    id: 'react-dom',
    name: 'react-dom',
    license: 'MIT',
    licenseUrl: MIT,
    homepage: 'https://react.dev/',
    group: 'web',
    npmName: 'react-dom',
    usedIn: { zh: '界面', en: 'User interface' },
  },
  {
    id: 'three',
    name: 'three',
    license: 'MIT',
    licenseUrl: MIT,
    homepage: 'https://threejs.org/',
    group: 'web',
    npmName: 'three',
    usedIn: { zh: '轻应用三维场景', en: 'Light-app 3D scenes' },
  },
  {
    id: 'react-markdown',
    name: 'react-markdown',
    license: 'MIT',
    licenseUrl: MIT,
    homepage: 'https://github.com/remarkjs/react-markdown',
    group: 'web',
    npmName: 'react-markdown',
    usedIn: { zh: '渲染 Markdown 内容', en: 'Markdown rendering' },
  },
  {
    id: 'rehype-sanitize',
    name: 'rehype-sanitize',
    license: 'MIT',
    licenseUrl: MIT,
    homepage: 'https://github.com/rehypejs/rehype-sanitize',
    group: 'web',
    npmName: 'rehype-sanitize',
    usedIn: { zh: '过滤不安全的 HTML 内容', en: 'HTML sanitization' },
  },
  {
    id: 'remark-gfm',
    name: 'remark-gfm',
    license: 'MIT',
    licenseUrl: MIT,
    homepage: 'https://github.com/remarkjs/remark-gfm',
    group: 'web',
    npmName: 'remark-gfm',
    usedIn: { zh: 'Markdown 表格和任务列表', en: 'Markdown tables and task lists' },
  },
  {
    id: 'three-bvh-csg',
    name: 'three-bvh-csg',
    license: 'MIT',
    licenseUrl: MIT,
    homepage: 'https://github.com/gkjohnson/three-bvh-csg',
    group: 'web',
    npmName: 'three-bvh-csg',
    usedIn: { zh: '三维布尔运算', en: '3D boolean operations' },
  },
  {
    id: 'three-mesh-bvh',
    name: 'three-mesh-bvh',
    license: 'MIT',
    licenseUrl: MIT,
    homepage: 'https://github.com/gkjohnson/three-mesh-bvh',
    group: 'web',
    npmName: 'three-mesh-bvh',
    usedIn: { zh: '三维加速结构', en: '3D acceleration structures' },
  },
  {
    id: 'seek-bzip',
    name: 'seek-bzip',
    license: 'MIT',
    licenseUrl: MIT,
    homepage: 'https://github.com/cscott/seek-bzip',
    group: 'web',
    npmName: 'seek-bzip',
    usedIn: { zh: '压缩包随机读', en: 'Random-access bzip' },
  },
  {
    id: 'uqr',
    name: 'uqr',
    license: 'MIT',
    licenseUrl: MIT,
    homepage: 'https://github.com/unjs/uqr',
    group: 'web',
    npmName: 'uqr',
    usedIn: { zh: '生成二维码', en: 'QR code generation' },
  },
  {
    id: 'zustand',
    name: 'zustand',
    license: 'MIT',
    licenseUrl: MIT,
    homepage: 'https://github.com/pmndrs/zustand',
    group: 'web',
    npmName: 'zustand',
    usedIn: { zh: '界面状态', en: 'UI state' },
  },
  {
    id: 'llama-cpp',
    name: 'llama.cpp',
    license: 'MIT',
    licenseUrl: MIT,
    homepage: 'https://github.com/ggml-org/llama.cpp',
    group: 'vendor',
    usedIn: { zh: '本机模型推理', en: 'On-device LLM inference' },
  },
  {
    id: 'stable-diffusion-cpp',
    name: 'stable-diffusion.cpp',
    license: 'MIT',
    licenseUrl: MIT,
    homepage: 'https://github.com/leejet/stable-diffusion.cpp',
    group: 'vendor',
    usedIn: {
      zh: '本机出图推理（库是 MIT；模型权重另有许可，运行时下载）',
      en: 'On-device image generation (library MIT; model weights licensed separately, downloaded at runtime)',
    },
  },
  SPEECH_ENGINE_LICENSE,
  {
    id: 'onnxruntime',
    name: 'ONNX Runtime',
    license: 'MIT',
    licenseUrl: MIT,
    homepage: 'https://github.com/microsoft/onnxruntime',
    group: 'android',
    usedIn: { zh: '本机识字与识别推理', en: 'On-device text and detect inference' },
  },
  {
    id: 'laya',
    name: 'Laya (receptron / Convai System-1)',
    license: 'Apache-2.0',
    licenseUrl: APACHE,
    homepage: 'https://github.com/receptron/laya',
    group: 'android',
    usedIn: { zh: '本机决策模型与组包', en: 'On-device decision model and sequence' },
  },
  {
    id: 'djl-tokenizers',
    name: 'DJL HuggingFace Tokenizers',
    license: 'Apache-2.0',
    licenseUrl: APACHE,
    homepage: 'https://github.com/deepjavalibrary/djl',
    group: 'android',
    usedIn: { zh: '本机决策分词', en: 'On-device decision tokenization' },
    androidCoords: ['ai.djl.huggingface:tokenizers', 'ai.djl.android:tokenizer-native'],
  },
  {
    id: 'yunet',
    name: 'YuNet',
    license: 'Apache-2.0',
    licenseUrl: APACHE,
    homepage: 'https://github.com/opencv/opencv_zoo',
    group: 'android',
    usedIn: { zh: '本机找脸模型', en: 'On-device face detection model' },
  },
  {
    id: 'nanodet',
    name: 'NanoDet',
    license: 'Apache-2.0',
    licenseUrl: APACHE,
    homepage: 'https://github.com/opencv/opencv_zoo',
    group: 'android',
    usedIn: { zh: '本机物体检测模型', en: 'On-device object detection model' },
  },
  {
    id: 'rapidocr',
    name: 'RapidOCR',
    license: 'Apache-2.0',
    licenseUrl: APACHE,
    homepage: 'https://github.com/RapidAI/RapidOCR',
    group: 'android',
    usedIn: { zh: '本机识字模型', en: 'On-device text recognition models' },
  },
  {
    id: 'cosyvoice3',
    name: 'CosyVoice3',
    license: 'Apache-2.0',
    licenseUrl: APACHE,
    homepage: 'https://github.com/FunAudioLLM/CosyVoice',
    group: 'android',
    usedIn: { zh: '本机情感朗读（可选包）', en: 'Optional on-device emotional TTS' },
  },
  {
    id: 'cosyvoice3-mnn',
    name: 'CosyVoice3-MNN',
    license: 'Apache-2.0',
    licenseUrl: APACHE,
    homepage: 'https://github.com/Nian27/CosyVoice3-MNN',
    group: 'android',
    usedIn: { zh: '本机情感朗读运行库', en: 'On-device emotional TTS runtime' },
  },
  {
    id: 'mnn',
    name: 'MNN',
    license: 'Apache-2.0',
    licenseUrl: APACHE,
    homepage: 'https://github.com/alibaba/MNN',
    group: 'android',
    usedIn: { zh: 'CosyVoice3 本机推理', en: 'CosyVoice3 on-device inference' },
  },
  {
    id: 'androidx',
    name: 'AndroidX',
    license: 'Apache-2.0',
    licenseUrl: APACHE,
    homepage: 'https://developer.android.com/jetpack/androidx',
    group: 'android',
    androidCoords: [
      'androidx.core:core-ktx',
      'androidx.appcompat:appcompat',
      'androidx.activity:activity-ktx',
      'androidx.webkit:webkit',
      'androidx.documentfile:documentfile',
    ],
    usedIn: { zh: '安装版系统组件', en: 'Installed-app system components' },
  },
  {
    id: 'okhttp',
    name: 'OkHttp',
    license: 'Apache-2.0',
    licenseUrl: APACHE,
    homepage: 'https://square.github.io/okhttp/',
    group: 'android',
    androidCoords: ['com.squareup.okhttp3:okhttp'],
    usedIn: { zh: '安装版网络请求', en: 'Installed-app networking' },
  },
  {
    id: 'commons-compress',
    name: 'Apache Commons Compress',
    license: 'Apache-2.0',
    licenseUrl: APACHE,
    homepage: 'https://commons.apache.org/proper/commons-compress/',
    group: 'android',
    androidCoords: ['org.apache.commons:commons-compress'],
    usedIn: { zh: '安装版解压', en: 'Installed-app archives' },
  },
  {
    id: 'apksig',
    name: 'apksig',
    license: 'Apache-2.0',
    licenseUrl: APACHE,
    homepage: 'https://android.googlesource.com/platform/tools/apksig',
    group: 'android',
    androidCoords: ['com.android.tools.build:apksig'],
    usedIn: { zh: '安装包签名校验', en: 'APK signature verification' },
  },
]

export function licensesInGroup(group: LicenseGroupId): OpenSourceLicense[] {
  return OPEN_SOURCE_LICENSES.filter((item) => item.group === group)
}

export function allLicenseUrls(): string[] {
  return OPEN_SOURCE_LICENSES.flatMap((item) => [item.homepage, item.licenseUrl])
}
