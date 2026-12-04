import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

interface ModalProps {
  isOpen: boolean
  onClose: () => void
  children: ReactNode
  label: string
}

export function Modal({ isOpen, onClose, children, label }: ModalProps) {
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!isOpen) return
    const prev = document.activeElement as HTMLElement | null
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
      prev?.focus()
    }
  }, [isOpen, onClose])

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-3 sm:p-8" role="dialog" aria-modal aria-label={label}>
      <div className="absolute inset-0 bg-black/85 backdrop-blur-sm page-enter" onClick={onClose} aria-hidden />
      <div className="relative w-full max-w-5xl swap-enter">
        <button
          ref={closeRef}
          onClick={onClose}
          className="absolute -top-12 right-0 h-10 px-4 inline-flex items-center gap-2 rounded-full text-[14px] font-semibold text-white bg-white/10 hover:bg-white/20 transition-colors"
        >
          <X size={18} /> Close
        </button>
        <div className="rounded-[var(--r-panel)] overflow-hidden bg-black shadow-[0_40px_100px_rgba(0,0,0,0.8)]">{children}</div>
      </div>
    </div>
  )
}

export function TrailerModal({ videoKey, title, onClose }: { videoKey: string | null; title: string; onClose: () => void }) {
  return (
    <Modal isOpen={!!videoKey} onClose={onClose} label={`${title} trailer`}>
      {videoKey && (
        <div className="relative aspect-video">
          <iframe
            className="absolute inset-0 w-full h-full"
            src={`https://www.youtube-nocookie.com/embed/${videoKey}?autoplay=1&rel=0`}
            title={`${title} trailer`}
            allow="autoplay; encrypted-media; picture-in-picture"
            allowFullScreen
          />
        </div>
      )}
    </Modal>
  )
}
