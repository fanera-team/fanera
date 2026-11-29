import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { RegisterForm } from '@/features/auth'

export function RegisterPage() {
  const { t } = useTranslation('ui')
  return (
    <main className="bg-background text-foreground p-4 grid min-h-screen place-items-center">
      <div className="max-w-sm gap-6 grid w-full">
        <h1 className="text-2xl font-semibold">{t('auth.registerTitle')}</h1>
        <RegisterForm />
        <Link className="text-primary text-sm underline" to="/login">
          {t('auth.signIn')}
        </Link>
      </div>
    </main>
  )
}
