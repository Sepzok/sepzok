import { useLayoutEffect, useRef } from 'react'
import { TextArea } from '../../../components/Field'
import { fitTextareaToContent } from '../../../components/composer/fitTextareaToContent.ts'
import { isFieldSubmitEnter } from '../../../lib/studio/imeConfirmEnter.ts'

export function PlanWrapField({
  value,
  ariaLabel,
  placeholder,
  disabled,
  onChange,
  onCommit,
  commitOnBlur = true,
  className = '',
}: {
  value: string
  ariaLabel: string
  placeholder?: string
  disabled?: boolean
  onChange: (next: string) => void
  onCommit: () => void
  commitOnBlur?: boolean
  className?: string
}) {
  const areaRef = useRef<HTMLTextAreaElement>(null)

  useLayoutEffect(() => {
    fitTextareaToContent(areaRef.current)
  }, [value])

  return (
    <TextArea
      ref={areaRef}
      rows={1}
      className={className}
      value={value}
      disabled={disabled}
      placeholder={placeholder}
      aria-label={ariaLabel}
      enterKeyHint="enter"
      onChange={(event) => onChange(event.target.value)}
      onBlur={commitOnBlur ? onCommit : undefined}
      onKeyDown={(event) => {
        if (!isFieldSubmitEnter(event)) return
        event.preventDefault()
        onCommit()
      }}
    />
  )
}
