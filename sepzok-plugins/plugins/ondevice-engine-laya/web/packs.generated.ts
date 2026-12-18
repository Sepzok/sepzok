/** Generated from the laya engine plugin. Do not edit. */
export type LayaPackFileRow = {
  path: string
  role: 'model' | 'agent' | 'tokenizer' | 'tokenizerConfig'
  sha256: string
  sizeBytes: number
}

export type LayaPackRow = {
  id: string
  license: string
  minAvailMb: number
  minTotalRamMb: number
  maxLen: number
  headMaxLen: number
  originalUrl: string
  files: LayaPackFileRow[]
}

export const LAYA_PACK_ROWS: LayaPackRow[] = [
  {
    id: "laya-ondevice-multilingual",
    license: "Apache-2.0",
    minAvailMb: 1200,
    minTotalRamMb: 4500,
    maxLen: 1024,
    headMaxLen: 256,
    originalUrl: "https://huggingface.co/mizchi/laya-multilingual-onnx",
    files: [
      {
        path: "model.onnx",
        role: "model",
        sha256: "0b095e005a4c295cae74d47b7eb6931c369d48f5b720b45278d774165798310c",
        sizeBytes: 646870871,
      },
      {
        path: "rl_agent_config.json",
        role: "agent",
        sha256: "9a669a70961064c3c6cc76d2afb8bc5fb10dcd8349bb66e5f7b9b1afb74440d5",
        sizeBytes: 473,
      },
      {
        path: "tokenizer.json",
        role: "tokenizer",
        sha256: "609d8f4c067cd3950f88594c5a802616cea245823836ef5848ee4fc40aab5b6f",
        sizeBytes: 34363188,
      },
      {
        path: "tokenizer_config.json",
        role: "tokenizerConfig",
        sha256: "6c6b2d8e3c84ce0e671c129cd6b374b235d6f9863042a5836358d00a89bbb5a1",
        sizeBytes: 524,
      },
    ],
  },
]
