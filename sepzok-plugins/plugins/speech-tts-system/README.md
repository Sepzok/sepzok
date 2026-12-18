# speech-tts-system

系统朗读：用设备自带的语音合成，无需下载模型或登录账号。渠道装配本插件并开启 `speech.synthesis` 后，会登记朗读能力，并把朗读后端路由到 WebView 的 `speechSynthesis`（Android 上走系统 TTS）。