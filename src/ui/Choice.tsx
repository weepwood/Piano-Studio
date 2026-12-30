import { memo, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Select } from '@base-ui/react/select'
import { Check, ChevronDown } from 'lucide-react'
import './choice.css'

type Option = { value: string; label: string; detail?: string; swatch?: string }
type Props = {
  label: string
  value: string
  options: Option[]
  onSelect: (value: string) => void
  className?: string
  icon?: ReactNode
  dark?: boolean
}
export const namedOptions = (all: string, names: string[]) => [
  { value: '', label: all },
  ...names.map((label) => ({ label, value: label })),
]

// Keep the portal in the dialog's top layer, above its scrolling library.
export const Choice = memo(function Choice({
  label,
  value,
  options,
  onSelect,
  className = '',
  icon,
  dark,
}: Props) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const [container, setContainer] = useState<HTMLElement | null>(null)
  useLayoutEffect(() => setContainer(trigger.current?.closest('dialog') ?? document.body), [])
  useLayoutEffect(() => {
    if (!open) return
    // Dismiss only this list. The browser would also cancel a containing dialog.
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      setOpen(false)
      trigger.current?.focus({ preventScroll: true })
    }
    document.addEventListener('keydown', escape, true)
    return () => document.removeEventListener('keydown', escape, true)
  }, [open])
  return (
    <Select.Root<string>
      open={open}
      onOpenChange={setOpen}
      items={options}
      value={value}
      modal={false}
      onValueChange={(v) => {
        if (v !== null && v !== value) onSelect(v)
      }}
    >
      <Select.Trigger
        ref={trigger}
        aria-label={label}
        title={label}
        className={'choice ' + className}
        data-dark={dark || undefined}
      >
        {icon}
        <Select.Value className="choiceValue" />
        <Select.Icon className="caret">
          <ChevronDown />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal container={container}>
        <Select.Positioner
          className="choicePos"
          positionMethod="fixed"
          alignItemWithTrigger={false}
          align={dark ? 'end' : 'start'}
          sideOffset={6}
          collisionPadding={10}
        >
          <Select.Popup className="choiceMenu" data-dark={dark || undefined}>
            <div className="choiceTitle" aria-hidden>
              {label}
            </div>
            <Select.List className="choiceList">
              {options.map((item) => (
                <Select.Item key={item.value} className="choiceRow" value={item.value} label={item.label}>
                  {item.swatch && <i style={{ background: item.swatch }} aria-hidden />}
                  <Select.ItemText>{item.label}</Select.ItemText>
                  {item.detail && <small aria-hidden>{item.detail}</small>}
                  <Select.ItemIndicator className="tick">
                    <Check />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  )
})

const speeds = [0.25, 0.5, 0.6, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2].map((n) => ({
  label: (n === 1 ? '1.0' : n) + '×',
  value: String(n),
  detail: n === 1 ? '原速' : n === 0.5 ? '半速' : n === 2 ? '倍速' : '',
}))
export const Speed = memo(function Speed({ value, change }: { value: number; change: (v: number) => void }) {
  return (
    <Choice
      label="演奏速度"
      dark
      className="speed"
      value={String(value)}
      options={speeds}
      onSelect={(v) => change(+v)}
    />
  )
})
