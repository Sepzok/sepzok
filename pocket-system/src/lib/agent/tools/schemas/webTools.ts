
export const WEB_TOOLS = [
  {
    type: 'function' as const,
    function: {
      name: 'fetch_web_page',
      description:
        '读取公开 http(s) 网页或 JSON/YAML 接口的正文（经随造云，须已登录）。用户给了链接或公开接口时先用此工具再写轻应用。不要做成只打开原网页的外壳。不能读内网/本机。不要把密钥写进 URL。不要用 method/headers/body。',
      parameters: {
        type: 'object',
        properties: {
          url: {
            type: 'string',
            description: 'http 或 https 链接',
          },
        },
        required: ['url'],
        additionalProperties: false,
      },
    },
  },
]
