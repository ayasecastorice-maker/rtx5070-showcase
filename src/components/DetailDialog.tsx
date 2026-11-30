import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { motion, useReducedMotion } from 'framer-motion'

export function DetailDialog({
  title,
  eyebrow,
  onClose,
  children,
}: {
  title: string
  eyebrow?: string
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const heading = useId()
  const reduced = useReducedMotion()
  useEffect(() => {
    const dialog = ref.current
    const previous = document.activeElement as HTMLElement | null
    dialog?.showModal()
    const previousOverflow = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'
    return () => {
      dialog?.close()
      document.documentElement.style.overflow = previousOverflow
      previous?.focus({ preventScroll: true })
    }
  }, [])
  return createPortal(
    <dialog
      className="detail-dialog"
      ref={ref}
      aria-labelledby={heading}
      data-lenis-prevent
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <motion.article
        initial={reduced ? false : { opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 280, damping: 28 }}
      >
        <button className="dialog-close" type="button" aria-label="关闭详情" onClick={onClose}>
          ×
        </button>
        {eyebrow && <p className="dialog-eyebrow">{eyebrow}</p>}
        <h2 id={heading}>{title}</h2>
        <div className="dialog-content">{children}</div>
      </motion.article>
    </dialog>,
    document.body,
  )
}
export default DetailDialog
