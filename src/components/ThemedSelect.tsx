import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { Check, ChevronDown } from 'lucide-react'

export type SelectOption = { value: string; label: string; disabled?: boolean }

type Props = {
  value: string
  options: SelectOption[]
  onChange: (value: string) => void
  placeholder?: string
  ariaLabel?: string
  className?: string
  disabled?: boolean
  required?: boolean
  name?: string
}

export default function ThemedSelect({ value, options, onChange, placeholder = 'Choose an option', ariaLabel, className = '', disabled = false, required = false, name }: Props) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const menuId = useId()
  const typeahead = useRef({ value: '', at: 0 })
  const selected = options.find(option => option.value === value)
  const enabledOptions = () => Array.from(root.current?.querySelectorAll<HTMLButtonElement>('.soniqra-select-option:not(:disabled)') ?? [])

  const closeMenu = (restoreFocus = false) => {
    setOpen(false)
    if (restoreFocus) requestAnimationFrame(() => trigger.current?.focus())
  }

  const focusOption = (index: number) => {
    const items = enabledOptions()
    if (!items.length) return
    items[Math.max(0, Math.min(index, items.length - 1))]?.focus()
  }

  const openMenu = (edge: 'selected' | 'first' | 'last' = 'selected') => {
    if (disabled) return
    setOpen(true)
    requestAnimationFrame(() => {
      const items = enabledOptions()
      if (!items.length) return
      const selectedIndex = items.findIndex(item => item.getAttribute('aria-selected') === 'true')
      focusOption(edge === 'first' ? 0 : edge === 'last' ? items.length - 1 : Math.max(0, selectedIndex))
    })
  }

  useEffect(() => {
    if (!open) return
    const close = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false)
    }
    const key = (event: globalThis.KeyboardEvent) => { if (event.key === 'Escape') closeMenu(true) }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', key)
    }
  }, [open])

  const handleMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const items = enabledOptions()
    const current = items.indexOf(document.activeElement as HTMLButtonElement)
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      if (event.key === 'Home') focusOption(0)
      else if (event.key === 'End') focusOption(items.length - 1)
      else focusOption(current < 0 ? 0 : (current + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length)
      return
    }
    if (event.key === 'Tab') { setOpen(false); return }
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const now = Date.now()
      const prefix = (now - typeahead.current.at > 700 ? '' : typeahead.current.value) + event.key.toLowerCase()
      typeahead.current = { value: prefix, at: now }
      const start = Math.max(0, current + 1)
      const ordered = [...items.slice(start), ...items.slice(0, start)]
      const match = ordered.find(item => (item.textContent || '').trim().toLowerCase().startsWith(prefix))
      if (match) { event.preventDefault(); match.focus() }
    }
  }

  return <div className={`soniqra-select ${className}`} ref={root}>
    {name && <input type="hidden" name={name} value={value} />}
    {required && <input className="soniqra-select-required" tabIndex={-1} aria-hidden="true" value={value} required readOnly />}
    <button ref={trigger} type="button" className="soniqra-select-trigger" aria-label={ariaLabel} aria-haspopup="listbox" aria-expanded={open} aria-controls={menuId} aria-required={required || undefined} disabled={disabled} onClick={() => open ? closeMenu() : openMenu()}>
      <span className={selected ? '' : 'soniqra-select-placeholder'}>{selected?.label || placeholder}</span>
      <ChevronDown size={15} className={open ? 'soniqra-select-chevron is-open' : 'soniqra-select-chevron'} />
    </button>
    {open && <div className="soniqra-select-menu" id={menuId} role="listbox" aria-label={ariaLabel || placeholder} onKeyDown={handleMenuKeyDown}>
      {options.map(option => <button type="button" role="option" aria-selected={option.value === value} key={option.value} disabled={option.disabled} className={`soniqra-select-option ${option.value === value ? 'is-selected' : ''}`} onClick={() => { onChange(option.value); closeMenu(true) }}>
        <span>{option.label}</span>{option.value === value && <Check size={15}/>}
      </button>)}
    </div>}
  </div>
}
