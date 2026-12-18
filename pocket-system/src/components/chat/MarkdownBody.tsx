import { memo, useMemo, type ReactElement } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeSanitize from 'rehype-sanitize'
import { openExternalUrl } from '../../lib/openExternalUrl.ts'

const REMARK_PLUGINS = [remarkGfm]
const REHYPE_PLUGINS = [rehypeSanitize]

/**
 * Markdown rendering for assistant chat bubbles only.
 * Raw HTML is deliberately not passed through: without rehype-raw the
 * parser escapes it, then the sanitizer keeps the safe element subset.
 * User bubbles never use this component.
 */
export const MarkdownBody = memo(function MarkdownBody({
  content,
}: {
  content: string
}): ReactElement {
  const tree = useMemo(
    () => (
      <ReactMarkdown
        remarkPlugins={REMARK_PLUGINS}
        rehypePlugins={REHYPE_PLUGINS}
        components={{
          a: ({ href, children }) => {
            const url = href ?? ''
            const isWeb = /^https?:\/\//i.test(url)
            if (!isWeb) return <a href={url}>{children}</a>
            return (
              <a
                href={url}
                target="_blank"
                rel="noreferrer noopener"
                onClick={(event) => {
                  if (openExternalUrl(url).ok) event.preventDefault()
                }}
              >
                {children}
              </a>
            )
          },
          table: ({ children }) => (
            <div className="chat-md-table-wrap">
              <table className="chat-md-table">{children}</table>
            </div>
          ),
          img: ({ src, alt }) => (
            // eslint-disable-next-line jsx-a11y/alt-text
            <img src={src} alt={alt ?? ''} loading="lazy" />
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    ),
    [content],
  )
  return <div className="chat-md">{tree}</div>
})
