import { createElement, Fragment, type ReactNode } from 'react'

export type ContributedSettingsPack = {
  id: string
  title: string
  preview: string
  pocket: string
  original: string
  installed: boolean
  downloading: boolean
}

export type ContributedSettingsProps = {
  title: string
  hint: string
  engineHint: string
  cancelLabel: string
  installedLabel: string
  removeTitle: (name: string) => string
  error: string
  packs: readonly ContributedSettingsPack[]
  onAction: (id: string) => void
  Group: (props: { title?: string; footer?: ReactNode; children?: ReactNode }) => ReactNode
  Row: (props: {
    title: string
    preview: string
    busy: boolean
    busyLabel: string
    danger: boolean
    onClick: () => void
  }) => ReactNode
  Links: (props: { pocket: string; original: string }) => ReactNode
}

/** Settings body for the decision pack. Host chrome and actions arrive as props. */
export function LayaSettingsPanel(props: ContributedSettingsProps) {
  const removable = props.packs.filter((pack) => pack.installed && !pack.downloading)
  return createElement(
    Fragment,
    null,
    createElement(
      props.Group,
      {
        title: props.title,
        footer: createElement(
          Fragment,
          null,
          createElement('p', null, props.hint),
          createElement('p', null, props.engineHint),
        ),
      },
      ...props.packs.map((pack) =>
        createElement(
          'div',
          { key: pack.id },
          pack.installed && !pack.downloading
            ? createElement(
                'div',
                { className: 'settings-status-block' },
                createElement('span', { className: 'settings-section-title' }, pack.title),
                createElement(
                  'span',
                  { className: 'settings-section-preview' },
                  `${props.installedLabel} · ${pack.preview}`,
                ),
              )
            : createElement(props.Row, {
                title: pack.title,
                preview: pack.preview,
                busy: pack.downloading,
                busyLabel: props.cancelLabel,
                danger: false,
                onClick: () => props.onAction(pack.id),
              }),
          createElement(props.Links, { pocket: pack.pocket, original: pack.original }),
        ),
      ),
      props.error ? createElement('p', { className: 'settings-error' }, props.error) : null,
    ),
    removable.length
      ? createElement(
          props.Group,
          null,
          ...removable.map((pack) =>
            createElement(props.Row, {
              key: pack.id,
              title: props.removeTitle(pack.title),
              preview: '',
              busy: false,
              busyLabel: props.cancelLabel,
              danger: true,
              onClick: () => props.onAction(pack.id),
            }),
          ),
        )
      : null,
  )
}
