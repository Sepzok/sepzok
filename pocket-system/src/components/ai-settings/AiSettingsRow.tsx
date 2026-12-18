import { SettingsNavRow } from '../SettingsNavRow.tsx'

const paths: Record<string, string> = {
  mic: 'M9 5a3 3 0 1 1 6 0v6a3 3 0 0 1-6 0Z M5 10v1a7 7 0 0 0 14 0v-1M12 18v4M9 22h6',
  text: 'M21 11a9 9 0 0 1-9 9H4l1.4-3.6A9 9 0 1 1 21 11Z M8 10h8M8 14h5',
  speech_synthesis: 'M3 10v4M7 6v12M12 3v18M17 7v10M21 10v4',
  image_generation: 'M6 3h12q3 0 3 3v12q0 3-3 3H6q-3 0-3-3V6q0-3 3-3Z M4 18l5-5 3 3 4-5 5 6 M10 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0',
  video_generation: 'M5 5h10q2 0 2 2v10q0 2-2 2H5q-2 0-2-2V7q0-2 2-2Z M17 10l5-3v10l-5-3',
  mesh_3d: 'M12 2 3 7v10l9 5 9-5V7L12 2ZM3 7l9 5 9-5M12 12v10',
  official: 'M7 19a5 5 0 0 1-1-10 7 7 0 0 1 13 2 4 4 0 0 1-1 8Z',
  byok: 'M13 14a6 6 0 1 0-3-3l-7 7v3h4v-3h3Z M16 8h.1',
  ondevice: 'M8 2h8q2 0 2 2v16q0 2-2 2H8q-2 0-2-2V4q0-2 2-2Z M11 18h2',
  subscribe: 'M3 5h18v14H3z M3 10h18 M7 15h4',
}

export function AiSettingsRow({ icon, title, value, source, action, disabled, onClick, testId }: {
  icon: string
  title: string
  value: string
  source?: string
  action?: boolean
  disabled?: boolean
  onClick: () => void
  testId?: string
}) {
  return (
    <SettingsNavRow
      className={source === undefined ? 'ai-service-row' : 'ai-model-row'}
      leading={
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d={paths[icon] ?? paths.text} />
        </svg>
      }
      title={title}
      testId={testId}
      onClick={onClick}
      disabled={disabled}
      trailing={
        <>
          <span className={action ? 'ai-row-value is-action' : 'ai-row-value'}>
            <span>{value}</span>
            {source ? <small>{source}</small> : null}
          </span>
          {disabled ? null : <span className="settings-section-chevron settings-nav-chevron" aria-hidden="true" />}
        </>
      }
    />
  )
}
