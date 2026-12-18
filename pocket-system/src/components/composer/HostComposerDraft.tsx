import { forwardRef, type TextareaHTMLAttributes } from 'react'
import { TextArea } from '../Field'

type Shared = {
  value: string
  onValue: (value: string) => void
  placeholder?: string
  ariaLabel?: string
  disabled?: boolean
  className?: string
  testId?: string
}

type AreaProps = Shared &
    Omit<
    TextareaHTMLAttributes<HTMLTextAreaElement>,
    | 'value'
    | 'placeholder'
    | 'disabled'
    | 'className'
    | 'aria-label'
    | 'inputMode'
  > & {
    inputMode: 'area'
  }

export type HostComposerDraftProps = AreaProps

/**
 * Conversation draft field. The home dock does not compose in place.
 */
export const HostComposerDraft = forwardRef<
  HTMLTextAreaElement,
  HostComposerDraftProps
>(function HostComposerDraft(props, ref) {
  const {
    inputMode: _mode,
    value,
    onValue,
    placeholder,
    ariaLabel,
    disabled,
    className,
    testId,
    ...areaProps
  } = props
  void _mode
  return (
    <TextArea
      {...areaProps}
      ref={ref}
      className={className}
      data-testid={testId}
      value={value}
      disabled={disabled}
      placeholder={placeholder}
      aria-label={ariaLabel}
      onChange={(event) => {
        onValue(event.target.value)
        areaProps.onChange?.(event)
      }}
    />
  )
})
