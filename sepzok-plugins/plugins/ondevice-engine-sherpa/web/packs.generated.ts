/** Generated from the speech engine plugin. Do not edit. */
export type SpeechPackRow = {
  id: string
  kind: 'asr' | 'tts'
  fileName: string
  sha256: string
  sizeBytes: number
  license: string
  url: string
  upstreamModelScopeId: string
  inferReady: boolean
  firstSlice: boolean
  dependsOnSpeechEngine: boolean
  nativeLayout: string
  nativeDirs: string[]
  nativeModel: string
  defaultSpeaker: string
  emotions: boolean
  speakers: Array<{ id: string; group?: string; sid?: number; labelKey?: string; file?: string }>
  nativeFiles: Array<{
    role: string
    names: string[]
    required: boolean
    pick: 'first' | 'all' | 'present'
    kind: 'file' | 'dir'
    marker: boolean
    under: string
  }>
  minAvailMb: number
}

export const SPEECH_PACK_ROWS: SpeechPackRow[] = [
  {
    id: "speech-asr-ondevice-light",
    kind: "asr",
    fileName: "sherpa-onnx-whisper-tiny.tar.bz2",
    sha256: "c46116994e539aa165266d96b325252728429c12535eb9d8b6a2b10f129e66b1",
    sizeBytes: 116204861,
    license: "MIT",
    url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-whisper-tiny.tar.bz2",
    upstreamModelScopeId: "",
    inferReady: true,
    firstSlice: false,
    dependsOnSpeechEngine: true,
    nativeLayout: "whisper",
    nativeDirs: ["sherpa-onnx-whisper-tiny"],
    nativeModel: "",
    defaultSpeaker: "",
    emotions: false,
    speakers: [],
    nativeFiles: [{"role":"encoder","names":["tiny-encoder.int8.onnx","tiny-encoder.onnx"],"required":true,"pick":"first","kind":"file","marker":true,"under":""},{"role":"decoder","names":["tiny-decoder.int8.onnx","tiny-decoder.onnx"],"required":true,"pick":"first","kind":"file","marker":false,"under":""},{"role":"tokens","names":["tiny-tokens.txt","tokens.txt"],"required":true,"pick":"first","kind":"file","marker":false,"under":""}],
    minAvailMb: 400,
  },
  {
    id: "speech-asr-ondevice-zh",
    kind: "asr",
    fileName: "sherpa-onnx-paraformer-zh-small-2024-03-09.tar.bz2",
    sha256: "da92b3db5218c5be53aad53e57d1b6e63e7fc98a0e054fbdd6dbe18e9c6b1450",
    sizeBytes: 77920048,
    license: "Apache-2.0",
    url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-paraformer-zh-small-2024-03-09.tar.bz2",
    upstreamModelScopeId: "iic/speech_paraformer-large_asr_nat-zh-cn-16k-common-vocab8404-onnx",
    inferReady: true,
    firstSlice: true,
    dependsOnSpeechEngine: true,
    nativeLayout: "paraformer",
    nativeDirs: ["sherpa-onnx-paraformer-zh-small-2024-03-09","sherpa-onnx-paraformer-zh-2024-03-09","sherpa-onnx-paraformer-zh-2023-09-14"],
    nativeModel: "",
    defaultSpeaker: "",
    emotions: false,
    speakers: [],
    nativeFiles: [{"role":"model","names":["model.int8.onnx","model.onnx"],"required":true,"pick":"first","kind":"file","marker":true,"under":""},{"role":"tokens","names":["tokens.txt"],"required":true,"pick":"first","kind":"file","marker":false,"under":""},{"role":"am","names":["am.mvn"],"required":false,"pick":"first","kind":"file","marker":false,"under":""}],
    minAvailMb: 400,
  },
  {
    id: "speech-asr-ondevice-multilang",
    kind: "asr",
    fileName: "sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17.tar.bz2",
    sha256: "7d1efa2138a65b0b488df37f8b89e3d91a60676e416f515b952358d83dfd347e",
    sizeBytes: 163002883,
    license: "Apache-2.0",
    url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17.tar.bz2",
    upstreamModelScopeId: "iic/SenseVoiceSmall",
    inferReady: true,
    firstSlice: false,
    dependsOnSpeechEngine: true,
    nativeLayout: "sense-voice",
    nativeDirs: ["sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17"],
    nativeModel: "",
    defaultSpeaker: "",
    emotions: false,
    speakers: [],
    nativeFiles: [{"role":"model","names":["model.int8.onnx","model.onnx"],"required":true,"pick":"first","kind":"file","marker":true,"under":""},{"role":"tokens","names":["tokens.txt"],"required":true,"pick":"first","kind":"file","marker":false,"under":""}],
    minAvailMb: 500,
  },
  {
    id: "speech-tts-ondevice-xiaoya",
    kind: "tts",
    fileName: "vits-piper-zh_CN-xiao_ya-medium.tar.bz2",
    sha256: "9396a3dffbb95b037acaa18094500f58d0db9a7c4f2689554e2539717cf0db65",
    sizeBytes: 60462944,
    license: "MIT",
    url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-zh_CN-xiao_ya-medium.tar.bz2",
    upstreamModelScopeId: "",
    inferReady: true,
    firstSlice: true,
    dependsOnSpeechEngine: true,
    nativeLayout: "piper",
    nativeDirs: ["vits-piper-zh_CN-xiao_ya-medium"],
    nativeModel: "zh_CN-xiao_ya-medium.onnx",
    defaultSpeaker: "xiaoya",
    emotions: false,
    speakers: [{"id":"xiaoya","group":"zh-female","sid":0,"labelKey":"settings.speech.voice.xiaoya"}],
    nativeFiles: [{"role":"model","names":["zh_CN-xiao_ya-medium.onnx"],"required":true,"pick":"first","kind":"file","marker":true,"under":""},{"role":"tokens","names":["tokens.txt"],"required":true,"pick":"first","kind":"file","marker":false,"under":""},{"role":"lexicon","names":["lexicon.txt"],"required":true,"pick":"first","kind":"file","marker":false,"under":""},{"role":"rules","names":["phone.fst","date.fst","number.fst"],"required":true,"pick":"all","kind":"file","marker":false,"under":""}],
    minAvailMb: 300,
  },
  {
    id: "speech-tts-ondevice-quality",
    kind: "tts",
    fileName: "kokoro-multi-lang-v1_1.tar.bz2",
    sha256: "a3f4c73d043860e3fd2e5b06f36795eb81de0fc8e8de6df703245edddd87dbad",
    sizeBytes: 364816464,
    license: "Apache-2.0",
    url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-multi-lang-v1_1.tar.bz2",
    upstreamModelScopeId: "",
    inferReady: true,
    firstSlice: false,
    dependsOnSpeechEngine: true,
    nativeLayout: "kokoro",
    nativeDirs: ["kokoro-multi-lang-v1_1"],
    nativeModel: "",
    defaultSpeaker: "zf_001",
    emotions: false,
    speakers: [{"id":"af_maple","sid":0},{"id":"af_sol","sid":1},{"id":"bf_vale","sid":2},{"id":"zf_001","sid":3},{"id":"zf_002","sid":4},{"id":"zf_003","sid":5},{"id":"zf_004","sid":6},{"id":"zf_005","sid":7},{"id":"zf_006","sid":8},{"id":"zf_007","sid":9},{"id":"zf_008","sid":10},{"id":"zf_017","sid":11},{"id":"zf_018","sid":12},{"id":"zf_019","sid":13},{"id":"zf_021","sid":14},{"id":"zf_022","sid":15},{"id":"zf_023","sid":16},{"id":"zf_024","sid":17},{"id":"zf_026","sid":18},{"id":"zf_027","sid":19},{"id":"zf_028","sid":20},{"id":"zf_032","sid":21},{"id":"zf_036","sid":22},{"id":"zf_038","sid":23},{"id":"zf_039","sid":24},{"id":"zf_040","sid":25},{"id":"zf_042","sid":26},{"id":"zf_043","sid":27},{"id":"zf_044","sid":28},{"id":"zf_046","sid":29},{"id":"zf_047","sid":30},{"id":"zf_048","sid":31},{"id":"zf_049","sid":32},{"id":"zf_051","sid":33},{"id":"zf_059","sid":34},{"id":"zf_060","sid":35},{"id":"zf_067","sid":36},{"id":"zf_070","sid":37},{"id":"zf_071","sid":38},{"id":"zf_072","sid":39},{"id":"zf_073","sid":40},{"id":"zf_074","sid":41},{"id":"zf_075","sid":42},{"id":"zf_076","sid":43},{"id":"zf_077","sid":44},{"id":"zf_078","sid":45},{"id":"zf_079","sid":46},{"id":"zf_083","sid":47},{"id":"zf_084","sid":48},{"id":"zf_085","sid":49},{"id":"zf_086","sid":50},{"id":"zf_087","sid":51},{"id":"zf_088","sid":52},{"id":"zf_090","sid":53},{"id":"zf_092","sid":54},{"id":"zf_093","sid":55},{"id":"zf_094","sid":56},{"id":"zf_099","sid":57},{"id":"zm_009","sid":58},{"id":"zm_010","sid":59},{"id":"zm_011","sid":60},{"id":"zm_012","sid":61},{"id":"zm_013","sid":62},{"id":"zm_014","sid":63},{"id":"zm_015","sid":64},{"id":"zm_016","sid":65},{"id":"zm_020","sid":66},{"id":"zm_025","sid":67},{"id":"zm_029","sid":68},{"id":"zm_030","sid":69},{"id":"zm_031","sid":70},{"id":"zm_033","sid":71},{"id":"zm_034","sid":72},{"id":"zm_035","sid":73},{"id":"zm_037","sid":74},{"id":"zm_041","sid":75},{"id":"zm_045","sid":76},{"id":"zm_050","sid":77},{"id":"zm_052","sid":78},{"id":"zm_053","sid":79},{"id":"zm_054","sid":80},{"id":"zm_055","sid":81},{"id":"zm_056","sid":82},{"id":"zm_057","sid":83},{"id":"zm_058","sid":84},{"id":"zm_061","sid":85},{"id":"zm_062","sid":86},{"id":"zm_063","sid":87},{"id":"zm_064","sid":88},{"id":"zm_065","sid":89},{"id":"zm_066","sid":90},{"id":"zm_068","sid":91},{"id":"zm_069","sid":92},{"id":"zm_080","sid":93},{"id":"zm_081","sid":94},{"id":"zm_082","sid":95},{"id":"zm_089","sid":96},{"id":"zm_091","sid":97},{"id":"zm_095","sid":98},{"id":"zm_096","sid":99},{"id":"zm_097","sid":100},{"id":"zm_098","sid":101},{"id":"zm_100","sid":102}],
    nativeFiles: [{"role":"model","names":["model.onnx"],"required":true,"pick":"first","kind":"file","marker":true,"under":""},{"role":"voices","names":["voices.bin"],"required":true,"pick":"first","kind":"file","marker":true,"under":""},{"role":"tokens","names":["tokens.txt"],"required":true,"pick":"first","kind":"file","marker":false,"under":""},{"role":"espeak","names":["espeak-ng-data"],"required":true,"pick":"first","kind":"dir","marker":false,"under":""},{"role":"lexicon","names":["lexicon-us-en.txt","lexicon-zh.txt","lexicon-gb-en.txt"],"required":false,"pick":"present","kind":"file","marker":false,"under":""}],
    minAvailMb: 1800,
  },
  {
    id: "speech-tts-ondevice-express",
    kind: "tts",
    fileName: "zipvoice-distill-int8-zh-en-emilia-vocos.tar.bz2",
    sha256: "37ad870a54c1046a1e8e14f0732a445dadbf4d41a46a2be9c477139c014d8e99",
    sizeBytes: 160824917,
    license: "Apache-2.0",
    url: "hosted",
    upstreamModelScopeId: "",
    inferReady: true,
    firstSlice: false,
    dependsOnSpeechEngine: true,
    nativeLayout: "zipvoice",
    nativeDirs: ["sherpa-onnx-zipvoice-distill-int8-zh-en-emilia"],
    nativeModel: "",
    defaultSpeaker: "news-female",
    emotions: false,
    speakers: [{"id":"news-female","group":"prompt","labelKey":"settings.speech.voice.expressA","file":"news-female.wav"},{"id":"news-female-2","group":"prompt","labelKey":"settings.speech.voice.expressB","file":"news-female-2.wav"},{"id":"prompt","group":"prompt","labelKey":"settings.speech.voice.expressC","file":"leijun-1.wav"}],
    nativeFiles: [{"role":"encoder","names":["encoder.int8.onnx"],"required":true,"pick":"first","kind":"file","marker":true,"under":""},{"role":"decoder","names":["decoder.int8.onnx"],"required":true,"pick":"first","kind":"file","marker":true,"under":""},{"role":"vocoder","names":["vocos_24khz.onnx"],"required":true,"pick":"first","kind":"file","marker":true,"under":""},{"role":"tokens","names":["tokens.txt"],"required":true,"pick":"first","kind":"file","marker":false,"under":""},{"role":"lexicon","names":["lexicon.txt"],"required":true,"pick":"first","kind":"file","marker":false,"under":""},{"role":"espeak","names":["espeak-ng-data"],"required":true,"pick":"first","kind":"dir","marker":false,"under":""},{"role":"refs","names":["test_wavs"],"required":true,"pick":"first","kind":"dir","marker":false,"under":""},{"role":"prompt","names":["prompt.txt"],"required":true,"pick":"first","kind":"file","marker":false,"under":"refs"}],
    minAvailMb: 800,
  },
  {
    id: "speech-tts-ondevice-instruct",
    kind: "tts",
    fileName: "cosyvoice3-mnn-0.5b.zip",
    sha256: "9396aa8ea8d5cb319167906fde004f2f1619046639d06da9999bdf3de5986089",
    sizeBytes: 1417637812,
    license: "Apache-2.0",
    url: "hosted",
    upstreamModelScopeId: "",
    inferReady: true,
    firstSlice: false,
    dependsOnSpeechEngine: false,
    nativeLayout: "cosyvoice",
    nativeDirs: ["model","cosyvoice3-mnn","cosyvoice3-mnn/model"],
    nativeModel: "",
    defaultSpeaker: "builtin",
    emotions: true,
    speakers: [{"id":"builtin","group":"zh-female","labelKey":"settings.speech.voice.instructDefault"}],
    nativeFiles: [{"role":"model","names":["config-cpu-cosyvoice-ras.json","llm_config.json","llm.mnn","llm.mnn.weight","embeddings_bf16.bin","tokenizer.mtok","flow.cfg-student-2step.batch1.fp16.mnn","flow.cfg-student-2step.batch1.fp16.mnn.weight","flow-conditioner.fp32.mnn","prompt-speech-tokens.csv","prompt-cond.bin","spks.bin","rand-noise.bin","hift-f0.fp32.mnn","hift-core.fp32.mnn","source-linear-weight.bin","source-linear-bias.bin"],"required":true,"pick":"all","kind":"file","marker":true,"under":""},{"role":"libs","names":["libc++_shared.so","libMNN.so","libMNN_Express.so","libllm.so","libcosy_llm_jni.so","libcosy_flow_jni.so","libcosy_hift_jni.so","libcosy_conditioner_exec.so"],"required":true,"pick":"all","kind":"file","marker":false,"under":""},{"role":"libDirs","names":["lib","lib/arm64-v8a","parent:lib","model:lib"],"required":false,"pick":"all","kind":"dir","marker":false,"under":""},{"role":"load","names":["libc++_shared.so","libMNN.so","libMNN_Express.so","libMNN_CL.so","libmnncore.so","libllm.so","libcosy_llm_jni.so","libcosy_flow_jni.so","libcosy_hift_jni.so"],"required":true,"pick":"all","kind":"file","marker":false,"under":""},{"role":"loadOptional","names":["libMNN_CL.so","libmnncore.so"],"required":false,"pick":"present","kind":"file","marker":false,"under":""},{"role":"llmWeight","names":["llm.mnn.weight"],"required":true,"pick":"first","kind":"file","marker":false,"under":""},{"role":"llmConfig","names":["config-cpu-cosyvoice-ras.json"],"required":true,"pick":"first","kind":"file","marker":false,"under":""},{"role":"promptTokens","names":["prompt-speech-tokens.csv"],"required":true,"pick":"first","kind":"file","marker":false,"under":""},{"role":"flow","names":["flow.cfg-student-2step.batch1.fp16.mnn"],"required":true,"pick":"first","kind":"file","marker":false,"under":""},{"role":"conditioner","names":["flow-conditioner.fp32.mnn"],"required":true,"pick":"first","kind":"file","marker":false,"under":""},{"role":"conditionerLib","names":["libcosy_conditioner_exec.so"],"required":true,"pick":"first","kind":"file","marker":false,"under":""},{"role":"sourceWeight","names":["source-linear-weight.bin"],"required":true,"pick":"first","kind":"file","marker":false,"under":""},{"role":"sourceBias","names":["source-linear-bias.bin"],"required":true,"pick":"first","kind":"file","marker":false,"under":""},{"role":"hiftF0","names":["hift-f0.fp32.mnn"],"required":true,"pick":"first","kind":"file","marker":false,"under":""},{"role":"hiftCore","names":["hift-core.fp32.mnn"],"required":true,"pick":"first","kind":"file","marker":false,"under":""}],
    minAvailMb: 2500,
  },
]
