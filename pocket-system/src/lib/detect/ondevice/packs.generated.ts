/** Generated from the detect engine plugin. Do not edit. */
export const DETECT_ZOO_TAG = "4.10.0"

export type DetectPackFileRow = {
  path: string
  sha256: string
  sizeBytes: number
  modelDir: string
}

export type DetectPackRow = {
  id: string
  kind: string
  license: string
  minAvailMb: number
  files: DetectPackFileRow[]
}

export const DETECT_PACK_ROWS: DetectPackRow[] = [
  {
    id: "detect-ondevice-face",
    kind: "face",
    license: "Apache-2.0",
    minAvailMb: 80,
    files: [
      {
        path: "face_detection_yunet_2023mar.onnx",
        sha256: "8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4",
        sizeBytes: 232589,
        modelDir: "face_detection_yunet",
      },
    ],
  },
  {
    id: "detect-ondevice-object",
    kind: "object",
    license: "Apache-2.0",
    minAvailMb: 80,
    files: [
      {
        path: "object_detection_nanodet_2022nov.onnx",
        sha256: "4b82da9944b88577175ee23a459dce2e26e6e4be573def65b1055dc2d9720186",
        sizeBytes: 3800954,
        modelDir: "object_detection_nanodet",
      },
    ],
  },
]
