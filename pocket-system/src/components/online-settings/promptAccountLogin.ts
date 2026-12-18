import { createContext, useContext } from 'react'
import { useT } from '../../lib/i18n/react'
import { requestHostConfirm } from '../../lib/hostDialog.ts'

export const AccountNavigation = createContext<((page: 'online-account') => void) | null>(null)

export function usePromptAccountLogin() {
  const navigate = useContext(AccountNavigation)
  const t = useT()
  return async (body: string) => {
    if (!navigate) throw new Error(body)
    if (await requestHostConfirm({
      title: t('settings.cloud.account.login'),
      body,
      confirmLabel: t('settings.userFeedback.goLogin'),
    })) navigate('online-account')
  }
}
