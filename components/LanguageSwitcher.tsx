'use client'

import { useLanguage } from '@/lib/i18n/context'

export default function LanguageSwitcher({ className = '' }: { className?: string }) {
  const { language, setLanguage, t } = useLanguage()
  const toggleLanguage = () => setLanguage(language === 'en' ? 'es' : 'en')

  return (
    <div
      className={`relative isolate grid grid-cols-2 items-center rounded-full border border-line bg-canvas p-0.5 text-sm font-medium ${className}`}
      role="group"
      aria-label={t.nav.languageLabel}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0.5 left-0.5 w-[calc(50%-0.125rem)] rounded-full bg-accent shadow-sm motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out"
        style={{ transform: `translateX(${language === 'es' ? '100%' : '0%'})` }}
      />
      <button
        onClick={toggleLanguage}
        aria-pressed={language === 'en'}
        className={`relative z-10 min-h-11 min-w-11 cursor-pointer px-3 py-1 rounded-full transition-colors duration-200 motion-reduce:transition-none ${
          language === 'en'
            ? 'text-canvas'
            : 'text-ink/60 hover:text-ink'
        }`}
      >
        EN
      </button>
      <button
        onClick={toggleLanguage}
        aria-pressed={language === 'es'}
        className={`relative z-10 min-h-11 min-w-11 cursor-pointer px-3 py-1 rounded-full transition-colors duration-200 motion-reduce:transition-none ${
          language === 'es'
            ? 'text-canvas'
            : 'text-ink/60 hover:text-ink'
        }`}
      >
        ES
      </button>
    </div>
  )
}
