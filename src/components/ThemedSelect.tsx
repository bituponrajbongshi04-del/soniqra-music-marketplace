import { useEffect, useId, useRef, useState } from 'react'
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
  const menuId = useId()
  const selected = options.find(option => option.value === value)

  useEffect(() => {
    if (!open) return
    const close = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false)
    }
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', key)
    }
  }, [open])

  return <div className={`soniqra-select ${className}`} ref={root}>
    {name && <input type="hidden" name={name} value={value} />}
    {required && <input className="soniqra-select-required" tabIndex={-1} aria-hidden="true" value={value} required readOnly />}
    <button type="button" className="soniqra-select-trigger" aria-label={ariaLabel} aria-haspopup="listbox" aria-expanded={open} aria-controls={menuId} disabled={disabled} onClick={() => setOpen(current => !current)}>
      <span className={selected ? '' : 'soniqra-select-placeholder'}>{selected?.label || placeholder}</span>
      <ChevronDown size={15} className={open ? 'soniqra-select-chevron is-open' : 'soniqra-select-chevron'} />
    </button>
    {open && <div className="soniqra-select-menu" id={menuId} role="listbox" aria-label={ariaLabel || placeholder}>
      {options.map(option => <button type="button" role="option" aria-selected={option.value === value} key={option.value} disabled={option.disabled} className={`soniqra-select-option ${option.value === value ? 'is-selected' : ''}`} onClick={() => { onChange(option.value); setOpen(false) }}>
        <span>{option.label}</span>{option.value === value && <Check size={15}/>}
      </button>)}
    </div>}
  </div>
}
