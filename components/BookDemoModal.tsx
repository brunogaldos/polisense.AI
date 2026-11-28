'use client'

import { useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { X, Mail, Building2, CheckCircle } from 'lucide-react'
import { collection, addDoc, serverTimestamp } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { useLanguage } from '@/lib/i18n/context'

interface BookDemoModalProps {
  isOpen: boolean
  onClose: () => void
}

// addDoc only settles once the server acknowledges the write. When the browser
// can't reach firestore.googleapis.com — an ad blocker or privacy extension, App
// Check enforcement, a corporate firewall — the SDK queues the write offline and
// the promise stays pending forever, neither resolving nor rejecting. Without a
// bound on the wait the form spins indefinitely and the catch block never runs.
const SUBMIT_TIMEOUT_MS = 15000

class SubmitTimeoutError extends Error {
  constructor() {
    super('Timed out waiting for Firestore to acknowledge the write')
    this.name = 'SubmitTimeoutError'
  }
}

export default function BookDemoModal({ isOpen, onClose }: BookDemoModalProps) {
  const { t } = useLanguage()
  const [email, setEmail] = useState('')
  const [company, setCompany] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isSuccess, setIsSuccess] = useState(false)
  const [error, setError] = useState('')
  const dialogRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!isOpen) return
    const previous = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialogRef.current?.focus({ preventScroll: true })
    return () => {
      document.body.style.overflow = overflow
      const menuButton = document.querySelector<HTMLElement>('nav button[aria-expanded]')
      // The phone menu may finish unmounting after the dialog has closed.
      const fromMenu = previous?.closest('nav') || previous === document.body || !previous?.isConnected
      const target = fromMenu && menuButton?.getClientRects().length ? menuButton : previous
      target?.focus({ preventScroll: true })
    }
  }, [isOpen])

  useEffect(() => {
    if (isSuccess) dialogRef.current?.focus({ preventScroll: true })
  }, [isSuccess])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    // Fail fast when the browser already knows it is offline, rather than making
    // the user sit through the full timeout.
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setError(t.demoModal.errorBlocked)
      return
    }

    setIsSubmitting(true)

    // Add document to Firestore
    const write = addDoc(collection(db, 'demo-requests'), {
      email,
      company,
      timestamp: serverTimestamp(),
      status: 'pending'
    })

    // If the timeout wins the race below, this write is still queued and may land
    // once connectivity returns — so the lead isn't lost. Swallow its eventual
    // outcome here so it can't surface later as an unhandled rejection.
    write.catch(() => {})

    let timer: ReturnType<typeof setTimeout> | undefined

    try {
      await Promise.race([
        write,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new SubmitTimeoutError()), SUBMIT_TIMEOUT_MS)
        })
      ])

      setIsSuccess(true)

      // Reset form after 2 seconds and close modal
      setTimeout(() => {
        setEmail('')
        setCompany('')
        setIsSuccess(false)
        onClose()
      }, 2000)
    } catch (err) {
      console.error('Error submitting form:', err)
      setError(
        err instanceof SubmitTimeoutError
          ? t.demoModal.errorBlocked
          : t.demoModal.errorMessage
      )
    } finally {
      clearTimeout(timer)
      setIsSubmitting(false)
    }
  }

  const handleClose = () => {
    if (!isSubmitting) {
      setEmail('')
      setCompany('')
      setError('')
      setIsSuccess(false)
      onClose()
    }
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleClose}
            className="absolute inset-0 bg-canvas/70 backdrop-blur-sm"
          />

          {/* Modal */}
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="demo-title"
            aria-describedby="demo-description"
            tabIndex={-1}
            onKeyDown={(event) => {
              if (event.key === 'Escape') { event.preventDefault(); handleClose() }
              if (event.key !== 'Tab') return
              const controls = event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)')
              const first = controls[0]
              const last = controls[controls.length - 1]
              if (event.shiftKey && (document.activeElement === first || document.activeElement === event.currentTarget)) {
                event.preventDefault(); last?.focus()
              } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault(); first?.focus()
              }
            }}
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            transition={{ duration: 0.2 }}
            className="relative w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto bg-surface rounded-2xl shadow-2xl border border-line"
          >
            {/* Close button */}
            <button
              onClick={handleClose}
              disabled={isSubmitting}
              aria-label="Close"
              className="absolute top-4 right-4 min-h-11 min-w-11 flex items-center justify-center p-2 text-ink/70 hover:text-ink hover:bg-canvas rounded-full transition-all duration-200 disabled:opacity-50"
            >
              <X size={20} />
            </button>

            {/* Success State */}
            {isSuccess ? (
              <div role="status" className="p-8 text-center">
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ type: 'spring', duration: 0.5 }}
                  className="w-16 h-16 mx-auto mb-4 bg-accent rounded-full flex items-center justify-center"
                >
                  <CheckCircle className="text-canvas" size={32} />
                </motion.div>
                <h3 id="demo-title" className="text-2xl font-bold text-ink mb-2">
                  {t.demoModal.successTitle}
                </h3>
                <p id="demo-description" className="text-ink/70">
                  {t.demoModal.successDescription}
                </p>
              </div>
            ) : (
              <>
                {/* Header */}
                <div className="p-6 pb-4 border-b border-line">
                  <h2 id="demo-title" className="text-2xl font-bold text-ink mb-2 pr-12">
                    {t.demoModal.title}
                  </h2>
                  <p id="demo-description" className="text-ink/70">
                    {t.demoModal.description}
                  </p>
                </div>

                {/* Form */}
                <form onSubmit={handleSubmit} className="p-6 space-y-5">
                  {/* Email Input */}
                  <div>
                    <label htmlFor="email" className="block text-sm font-medium text-ink mb-2">
                      {t.demoModal.emailLabel}
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-ink/40" size={18} />
                      <input
                        type="email"
                        id="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                        placeholder={t.demoModal.emailPlaceholder}
                        className="w-full pl-10 pr-4 py-3 bg-canvas border border-line rounded-xl text-ink placeholder:text-ink/60 focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent transition-all duration-200"
                      />
                    </div>
                  </div>

                  {/* Company Input */}
                  <div>
                    <label htmlFor="company" className="block text-sm font-medium text-ink mb-2">
                      {t.demoModal.organizationLabel}
                    </label>
                    <div className="relative">
                      <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 text-ink/40" size={18} />
                      <input
                        type="text"
                        id="company"
                        value={company}
                        onChange={(e) => setCompany(e.target.value)}
                        required
                        placeholder={t.demoModal.organizationPlaceholder}
                        className="w-full pl-10 pr-4 py-3 bg-canvas border border-line rounded-xl text-ink placeholder:text-ink/60 focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent transition-all duration-200"
                      />
                    </div>
                  </div>

                  {/* Error Message */}
                  {error && (
                    <motion.div
                      role="alert"
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="p-3 bg-red-500/10 border border-red-400/30 rounded-lg text-red-300 text-sm"
                    >
                      {error}
                    </motion.div>
                  )}

                  {/* Submit Button */}
                  <motion.button
                    whileHover={{ scale: isSubmitting ? 1 : 1.02 }}
                    whileTap={{ scale: isSubmitting ? 1 : 0.98 }}
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-3.5 bg-accent text-canvas rounded-xl font-medium shadow-md hover:shadow-lg hover:bg-accent-strong transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isSubmitting ? (
                      <span className="flex items-center justify-center gap-2">
                        <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                          <circle
                            className="opacity-25"
                            cx="12"
                            cy="12"
                            r="10"
                            stroke="currentColor"
                            strokeWidth="4"
                            fill="none"
                          />
                          <path
                            className="opacity-75"
                            fill="currentColor"
                            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                          />
                        </svg>
                        {t.demoModal.submitting}
                      </span>
                    ) : (
                      t.demoModal.submit
                    )}
                  </motion.button>

                  <p className="text-xs text-ink/60 text-center">
                    {t.demoModal.disclaimer}
                  </p>
                </form>
              </>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
