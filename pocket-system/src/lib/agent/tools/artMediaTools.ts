/** Loose Ops art tools. Split out of schemas.ts so that file does not grow. */
export const ART_MEDIA_TOOLS = [
  {
    type: 'function' as const,
    function: {
      name: 'list_art_media',
      description:
        '列出 Ops/Admin 策展的散美术资源（图/音/模型，非 asset-kit UMD）。须联网云 API。已知 id 直接 ensure_art_media；否则先 list。写入 assets/{id}.{ext}（data URL；srcdoc 禁相对 ./assets/*.png）。示例 art-media-ensure。',
      parameters: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'ensure_art_media',
      description:
        '下载一条 Ops 散美术资源，写入 assets/{id}.{ext}（data URL，不改 HTML 脚本顺序）。id 来自 list_art_media。srcdoc 里先 read_file，再把 data URL 赋给 img.src / TextureLoader / GLTFLoader，不要用相对路径。',
      parameters: {
        type: 'object',
        properties: {
          id: {
            type: 'string',
            description: '资源 id（Ops 上传时确定）',
          },
          overwrite: {
            type: 'boolean',
            description: '为 true 时覆盖已有工作区文件',
          },
        },
        required: ['id'],
        additionalProperties: false,
      },
    },
  },
]
