import {
  forwardRef,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from 'react'
import { SettingsHint } from './SettingsHint'

interface FieldProps {
  label: string
  hint?: string
  error?: string
  /** One action for this field only (usually Save). Sits on the input's row, not a separate list row. */
  action?: ReactNode
  children: ReactNode
}

export function Field({ label, hint, error, action, children }: FieldProps) {
  return (
    <div className="field">
      <div className="field-label-row">
        <label>{label}</label>
        {hint ? <SettingsHint label={label}>{hint}</SettingsHint> : null}
      </div>
      {action ? (
        <div className="field-action-row">
          {children}
          {action}
        </div>
      ) : (
        children
      )}
      {error ? <div className="field-error">{error}</div> : null}
    </div>
  )
}

export function TextInput({
  className = '',
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={['field-input', className].filter(Boolean).join(' ')}
      {...props}
    />
  )
}

export const TextArea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement>
>(function TextArea({ className = '', ...props }, ref) {
  return (
    <textarea
      ref={ref}
      className={['field-textarea', className].filter(Boolean).join(' ')}
      {...props}
    />
  )
})
