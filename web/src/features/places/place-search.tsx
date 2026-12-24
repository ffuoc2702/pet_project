import { cn } from 'cn'
import { MapPin, Search } from 'lucide-react'
import { useId, useState, type ComponentProps, type KeyboardEvent } from 'react'
import { Input } from '@/components/ui/input'
import { messageOf, type Place } from '@/lib/api'
import { usePlaces } from './queries'

type Props = Omit<ComponentProps<typeof Input>, 'value' | 'onChange' | 'onSelect'> & {
  value: string
  onChange: (text: string) => void
  onPick: (place: Place) => void
  /** Có thì dòng đầu danh sách là tìm theo chữ, dùng cho trang tìm kèo. */
  onSearchText?: (text: string) => void
}

/** Ô gõ có gợi ý địa điểm. Mũi tên để chọn, Enter để lấy, Esc để đóng. */
export function PlaceSearch({ value, onChange, onPick, onSearchText, className, ...input }: Props) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const listId = useId()
  const text = value.trim()
  const places = usePlaces(value, open)
  const found = text.length >= 2 ? (places.data ?? []) : []

  type Option = { key: string; label: string; detail?: string; icon: typeof MapPin; choose: () => void }
  const options: Option[] = found.map((place) => ({
    key: `${place.latitude},${place.longitude},${place.name}`,
    label: place.name,
    detail: [place.address, place.area, place.city].filter((part) => part && part !== place.name).join(', '),
    icon: MapPin,
    choose: () => onPick(place),
  }))
  if (onSearchText && text) {
    options.unshift({
      key: 'text',
      label: `Kèo có chữ “${text}”`,
      icon: Search,
      choose: () => onSearchText(text),
    })
  }

  const note = places.isError
    ? messageOf(places.error)
    : places.isSuccess && !places.isPlaceholderData && text.length >= 2 && found.length === 0
      ? 'Không thấy địa điểm này. Hãy thử tên khác hoặc chọn trên bản đồ.'
      : undefined
  const expanded = open && (options.length > 0 || note !== undefined)

  function choose(option: Option) {
    option.choose()
    setOpen(false)
    setActive(-1)
  }

  function keyDown(event: KeyboardEvent) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      setOpen(true)
      const step = event.key === 'ArrowDown' ? 1 : -1
      if (options.length > 0) setActive((active + step + options.length) % options.length)
    } else if (event.key === 'Enter') {
      const option = options[active] ?? (onSearchText ? undefined : options[0])
      if (expanded && option) {
        event.preventDefault()
        choose(option)
      } else {
        setOpen(false)
      }
    } else if (event.key === 'Escape' && expanded) {
      event.preventDefault()
      setOpen(false)
    }
  }

  return (
    <div className="relative">
      <Input
        {...input}
        className={className}
        role="combobox"
        aria-expanded={expanded}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={expanded && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        value={value}
        onChange={(event) => {
          onChange(event.target.value)
          setOpen(true)
          setActive(-1)
        }}
        onFocus={() => text && setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={keyDown}
      />
      {expanded && (
        <div className="absolute inset-x-0 top-full z-40 mt-1.5 overflow-hidden rounded-md border bg-popover text-popover-foreground shadow-float">
          <ul id={listId} role="listbox" aria-label="Gợi ý" className="max-h-80 overflow-y-auto">
            {options.map((option, index) => (
              <li
                key={option.key}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                // Giữ focus ở ô nhập, nếu không danh sách đóng trước khi nhận được cú bấm.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(option)}
                onMouseMove={() => setActive(index)}
                className={cn(
                  'flex min-h-11 cursor-pointer items-start gap-3 px-3 py-2.5 text-sm',
                  index === active && 'bg-accent text-accent-foreground',
                )}
              >
                <option.icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block font-medium break-words">{option.label}</span>
                  {option.detail && (
                    <span className="block break-words text-muted-foreground">{option.detail}</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
          {note && (
            <p role="status" className="px-3 py-2.5 text-sm text-muted-foreground">
              {note}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
