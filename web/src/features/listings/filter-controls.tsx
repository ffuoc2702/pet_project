import { ChoiceGroup } from '@/components/choice'
import { FilterDrawer } from '@/components/filter-drawer'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { Sport } from '@/lib/api'
import { formatDistance, genderOptions, levelOptions } from '@/lib/format'
import { days, RADII, type useFilters } from './filters'

type Props = { search: ReturnType<typeof useFilters>; sports: Sport[] }

const radiusOptions = RADII.map((value) => ({ value, label: formatDistance(value) }))
const toOptions = (items: { code: string; name: string }[] = []) =>
  items.map(({ code, name }) => ({ value: code, label: name }))
const formatsOf = (sports: Sport[], sport?: string) =>
  toOptions(sports.find((item) => item.code === sport)?.formats)

/** Điện thoại: nút Lọc mở ngăn kéo, bên ngoài chỉ giữ ngày vì đổi nhiều nhất. */
export function CompactFilters({ search, sports, resultLabel }: Props & { resultLabel: string }) {
  const { filters, change, searchNear } = search
  const formats = formatsOf(sports, filters.sport)
  return (
    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 py-2 [scrollbar-width:none] sm:-mx-6 sm:px-6">
      <FilterDrawer activeCount={search.activeCount} resultLabel={resultLabel} onReset={search.reset}>
        <ChoiceGroup
          showLabel
          label="Môn"
          value={filters.sport}
          options={toOptions(sports)}
          onChange={(sport) => change({ sport })}
        />
        {formats.length > 1 && (
          <ChoiceGroup
            showLabel
            label="Thể thức"
            value={filters.format}
            options={formats}
            onChange={(format) => change({ format })}
          />
        )}
        <ChoiceGroup
          showLabel
          label="Ngày"
          value={filters.day}
          options={days}
          onChange={(day) => change({ day })}
        />
        <ChoiceGroup
          showLabel
          label="Trình độ của bạn"
          value={filters.level}
          options={levelOptions}
          onChange={(level) => change({ level })}
        />
        <ChoiceGroup
          showLabel
          label="Kèo nhận"
          value={filters.gender}
          options={[...genderOptions]}
          onChange={(gender) => change({ gender })}
        />
        {filters.area && (
          <ChoiceGroup
            showLabel
            label="Bán kính"
            value={filters.area.radius}
            options={radiusOptions}
            onChange={(radius) => radius && filters.area && searchNear({ ...filters.area, radius })}
          />
        )}
      </FilterDrawer>
      <ChoiceGroup label="Ngày" value={filters.day} options={days} onChange={(day) => change({ day })} />
    </div>
  )
}

/** Máy tính: mọi bộ lọc nằm trên một hàng. */
export function WideFilters({ search, sports }: Props) {
  const { filters, change, searchNear } = search
  const formats = formatsOf(sports, filters.sport)
  return (
    <div className="flex flex-wrap items-center gap-2 py-3">
      <Choice
        label="Môn"
        any="Mọi môn"
        value={filters.sport}
        options={toOptions(sports)}
        onChange={(sport) => change({ sport })}
      />
      {formats.length > 1 && (
        <Choice
          label="Thể thức"
          any="Mọi thể thức"
          value={filters.format}
          options={formats}
          onChange={(format) => change({ format })}
        />
      )}
      <Choice
        label="Ngày"
        any="Mọi ngày"
        value={filters.day}
        options={days}
        onChange={(day) => change({ day })}
      />
      <Choice
        label="Trình độ của bạn"
        any="Mọi trình độ"
        value={filters.level?.toString()}
        options={levelOptions.map(({ value, label }) => ({ value: String(value), label }))}
        onChange={(level) => change({ level })}
      />
      <Choice
        label="Kèo nhận nam hay nữ"
        any="Nam và nữ"
        value={filters.gender}
        options={[...genderOptions]}
        onChange={(gender) => change({ gender })}
      />
      {filters.area && (
        <Choice
          label="Bán kính"
          value={String(filters.area.radius)}
          options={radiusOptions.map(({ value, label }) => ({
            value: String(value),
            label: `Trong ${label}`,
          }))}
          onChange={(radius) => filters.area && searchNear({ ...filters.area, radius: Number(radius) })}
        />
      )}
      {search.activeCount > 0 && (
        <Button variant="ghost" onClick={search.reset} className="ml-auto">
          Bỏ bộ lọc
        </Button>
      )}
    </div>
  )
}

/** Radix Select không cho giá trị rỗng, nên "tất cả" cần một mã riêng. */
const ANY = 'any'

function Choice(props: {
  label: string
  /** Chữ cho lựa chọn "tất cả"; không có thì luôn phải chọn một giá trị. */
  any?: string
  value: string | undefined
  options: { value: string; label: string }[]
  onChange: (value: string | undefined) => void
}) {
  return (
    <Select
      value={props.value ?? ANY}
      onValueChange={(value) => props.onChange(value === ANY ? undefined : value)}
    >
      <SelectTrigger
        aria-label={props.label}
        className={props.value ? 'border-primary bg-secondary font-semibold' : undefined}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {props.any && <SelectItem value={ANY}>{props.any}</SelectItem>}
        {props.options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
