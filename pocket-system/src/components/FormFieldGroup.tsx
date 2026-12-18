import {
  Children,
  cloneElement,
  isValidElement,
  useId,
  type ReactNode,
} from 'react'
import { EyeIcon, EyeOffIcon } from './icons'
import { useT } from '../lib/i18n/react'

export function FormFieldGroup({
  children,
  hint,
}: {
  children: ReactNode
  hint?: string
}) {
  return (
    <div className="form-field-group-wrap">
      <div className="form-field-group">{children}</div>
      {hint ? <p className="field-hint form-field-group-hint">{hint}</p> : null}
    </div>
  )
}

export function FormFieldRow({
  label,
  trailing,
  children,
}: {
  label: string
  trailing?: ReactNode
  children: ReactNode
}) {
  const autoId = useId()
  const child = Children.only(children)
  const control = isValidElement<{ id?: string }>(child)
    ? cloneElement(child, { id: child.props.id ?? autoId })
    : child
  const inputId = isValidElement<{ id?: string }>(control)
    ? (control.props.id ?? autoId)
    : autoId

  return (
    <div className={trailing ? 'form-field-row has-trailing' : 'form-field-row'}>
      <label className="form-field-row-label" htmlFor={inputId}>
        {label}
      </label>
      <div className="form-field-row-control">{control}</div>
      {trailing ? (
        <div className="form-field-row-trailing">{trailing}</div>
      ) : null}
    </div>
  )
}

export function PasswordVisibilityToggle({
  visible,
  onToggle,
  disabled,
}: {
  visible: boolean
  onToggle: () => void
  disabled?: boolean
}) {
  const t = useT()
  return (
    <button
      type="button"
      className="form-field-row-action"
      disabled={disabled}
      aria-label={
        visible
          ? t('settings.cloud.account.hidePassword')
          : t('settings.cloud.account.showPassword')
      }
      onClick={onToggle}
    >
      {visible ? <EyeOffIcon size={20} /> : <EyeIcon size={20} />}
    </button>
  )
}
