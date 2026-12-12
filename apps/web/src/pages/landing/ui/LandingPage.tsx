import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Button, Icon, LanguageToggle, Logo, ThemeToggle } from '@/shared/components/ui'
import type { IconName } from '@/shared/components/ui'
import { routes } from '@/shared/config/routes'

interface Benefit {
  icon: IconName
  titleKey: string
  descriptionKey: string
}

const BENEFITS: Benefit[] = [
  {
    icon: 'users',
    titleKey: 'landing.benefits.collaborationTitle',
    descriptionKey: 'landing.benefits.collaborationDescription',
  },
  {
    icon: 'sticky-note',
    titleKey: 'landing.benefits.elementsTitle',
    descriptionKey: 'landing.benefits.elementsDescription',
  },
  {
    icon: 'check-circle',
    titleKey: 'landing.benefits.autosaveTitle',
    descriptionKey: 'landing.benefits.autosaveDescription',
  },
]

const STEPS = [
  {
    titleKey: 'landing.steps.createTitle',
    descriptionKey: 'landing.steps.createDescription',
  },
  {
    titleKey: 'landing.steps.addTitle',
    descriptionKey: 'landing.steps.addDescription',
  },
  {
    titleKey: 'landing.steps.inviteTitle',
    descriptionKey: 'landing.steps.inviteDescription',
  },
] as const

const PREVIEW_STICKIES = [
  { colorClass: 'bg-sticky-yellow', textKey: 'landing.previewStickyIdea' },
  { colorClass: 'bg-sticky-pink', textKey: 'landing.previewStickyPlan' },
  { colorClass: 'bg-sticky-green', textKey: 'landing.previewStickyDone' },
] as const

export function LandingPage() {
  const { t } = useTranslation('ui')

  return (
    <div className="bg-background text-foreground flex min-h-dvh flex-col">
      <header className="border-border gap-3 px-4 py-3 md:px-6 flex flex-wrap items-center justify-between border-b">
        <Logo size={24} kind="lockup" />
        <div className="gap-3 flex flex-wrap items-center">
          <LanguageToggle />
          <ThemeToggle />
          <Button variant="primary" size="m" render={<Link to={routes.register} />}>
            {t('landing.ctaRegister')}
          </Button>
        </div>
      </header>

      <main className="max-w-6xl gap-16 px-4 py-12 md:px-6 md:py-16 mx-auto flex w-full flex-1 flex-col">
        <section className="max-w-2xl gap-6 flex flex-col items-start">
          <h1 className="text-display font-bold">{t('landing.heroTitle')}</h1>
          <p className="text-muted-foreground text-subhead">{t('landing.heroDescription')}</p>
          <div className="gap-3 flex flex-wrap">
            <Button variant="primary" size="l" render={<Link to={routes.register} />}>
              {t('landing.ctaRegister')}
            </Button>
            <Button variant="outline" size="l" render={<Link to={routes.login} />}>
              {t('landing.ctaSignIn')}
            </Button>
          </div>
        </section>

        <section className="gap-6 flex flex-col" aria-labelledby="landing-benefits-title">
          <h2 id="landing-benefits-title" className="text-page font-semibold">
            {t('landing.benefitsTitle')}
          </h2>
          <ul className="gap-4 md:grid-cols-3 grid">
            {BENEFITS.map((benefit) => (
              <li
                key={benefit.titleKey}
                className="border-border bg-card gap-3 rounded-lg p-6 flex flex-col border"
              >
                <span className="bg-accent text-accent-ink size-10 rounded-md inline-flex items-center justify-center">
                  <Icon name={benefit.icon} size="m" />
                </span>
                <h3 className="text-subhead font-semibold">{t(benefit.titleKey)}</h3>
                <p className="text-muted-foreground text-body">{t(benefit.descriptionKey)}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="gap-6 flex flex-col" aria-labelledby="landing-steps-title">
          <h2 id="landing-steps-title" className="text-page font-semibold">
            {t('landing.stepsTitle')}
          </h2>
          <ol className="gap-4 md:grid-cols-3 grid">
            {STEPS.map((step, index) => (
              <li key={step.titleKey} className="gap-3 flex flex-col">
                <span
                  aria-hidden="true"
                  className="bg-accent text-accent-ink text-body size-8 font-semibold inline-flex items-center justify-center rounded-full"
                >
                  {index + 1}
                </span>
                <h3 className="text-subhead font-semibold">{t(step.titleKey)}</h3>
                <p className="text-muted-foreground text-body">{t(step.descriptionKey)}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="gap-6 flex flex-col" aria-labelledby="landing-preview-title">
          <h2 id="landing-preview-title" className="text-page font-semibold">
            {t('landing.previewTitle')}
          </h2>
          <div className="border-border bg-canvas gap-4 rounded-lg p-6 flex flex-col border">
            <p className="text-subhead font-semibold">{t('landing.previewBoardTitle')}</p>
            <div className="gap-4 flex flex-wrap">
              {PREVIEW_STICKIES.map((sticky) => (
                <span
                  key={sticky.textKey}
                  className={`${sticky.colorClass} text-sticky-ink text-body min-h-24 min-w-36 rounded-md p-3 font-medium inline-flex items-center justify-center`}
                >
                  {t(sticky.textKey)}
                </span>
              ))}
              <span
                aria-hidden="true"
                className="border-object-outline min-h-24 min-w-36 inline-flex items-center justify-center rounded-full border-2"
              />
            </div>
          </div>
        </section>

        <section
          className="border-border bg-card gap-4 rounded-lg p-6 md:p-8 flex flex-col items-start border"
          aria-labelledby="landing-final-title"
        >
          <h2 id="landing-final-title" className="text-section font-semibold">
            {t('landing.finalTitle')}
          </h2>
          <p className="text-muted-foreground text-body">{t('landing.finalDescription')}</p>
          <Button variant="primary" size="l" render={<Link to={routes.register} />}>
            {t('landing.ctaRegister')}
          </Button>
        </section>
      </main>

      <footer className="border-border gap-3 px-4 py-4 md:px-6 flex flex-wrap items-center justify-between border-t">
        <Logo size={24} kind="lockup" />
        <nav className="gap-4 flex items-center">
          <Link className="text-primary text-sm underline" to={routes.login}>
            {t('landing.ctaSignIn')}
          </Link>
          <Link className="text-primary text-sm underline" to={routes.register}>
            {t('landing.ctaRegister')}
          </Link>
        </nav>
      </footer>
    </div>
  )
}
