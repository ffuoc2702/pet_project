import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Controller, useForm, useWatch, type Control, type FieldPath } from 'react-hook-form'
import { ActionDock } from '@/components/action-dock'
import { ChoiceGroup } from '@/components/choice'
import { Field, FormError, PendingButton } from '@/components/form'
import { LevelRange } from '@/components/level-range'
import { MoreFields } from '@/components/more-fields'
import { Notice } from '@/components/notice'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { ApiError, showErrors, type Sport } from '@/lib/api'
import {
  formatDay,
  formatDuration,
  formatFee,
  formatLevels,
  formatMoment,
  fromInputs,
  genderOptions,
  levelOptions,
} from '@/lib/format'
import { useSession } from '@/lib/session'
import { dropDraft, readDraft, saveDraft } from './draft'
import { RowContent } from './listing-row'
import { cutoffOf, type ListingValues } from './listing-values'
import { LocationFields } from './location-fields'
import { useSports } from './queries'
import { integer, length } from './rules'

type FieldName = FieldPath<ListingValues>

/** Các ô nằm trong phần gập; có lỗi ở đây thì phải mở ra trước khi focus. */
const optional: FieldName[] = ['feeType', 'feeFemaleVnd', 'gender', 'ballNote', 'courtBooked', 'note']
/** Theo thứ tự trên trang, để focus đúng ô sai đầu tiên. */
const fields: FieldName[] = [
  'formatCode',
  'title',
  'date',
  'time',
  'durationMinutes',
  'cutoffLead',
  'point',
  'venueName',
  'district',
  'city',
  'slots',
  'feeVnd',
  'levelMin',
  'levelMax',
  'contact',
  ...optional,
]
/** Trường của API khác tên ô nhập. */
const aliases: Record<string, FieldName> = {
  startsAt: 'time',
  cutoff: 'cutoffLead',
  latitude: 'point',
  longitude: 'point',
}

const durations = [60, 90, 120, 150, 180]
const cutoffLeads = [0, 30, 60, 180, 1440]
/** Kèo đang sửa có thể mang giá trị ngoài các lựa chọn sẵn. */
const withCurrent = (options: number[], current: string) =>
  [...new Set([...options, Number(current)])].sort((a, b) => a - b)

type Props = {
  initial: ListingValues
  /** Khóa lưu nháp trong tab, để hết phiên hay lỡ rời trang thì không mất nội dung. */
  draftKey: string
  /** Trang sửa: môn và thể thức không đổi được nên chỉ hiện chữ. */
  fixedFormat?: string
  submitLabel: string
  notice?: ReactNode
  onSubmit: (values: ListingValues) => Promise<void>
}

export function ListingForm({ initial, draftKey, fixedFormat, submitLabel, notice, onSubmit }: Props) {
  const sports = useSports()
  const userId = useSession((state) => state.user?.id ?? '')
  const [draft, setDraft] = useState(() => readDraft(userId, draftKey))
  const more = useRef<HTMLDivElement>(null)
  const form = useForm<ListingValues>({ defaultValues: { ...initial, ...draft } })
  const { register, control, handleSubmit, setError, setFocus, setValue, getValues } = form
  const { errors, isSubmitting } = form.formState

  useEffect(
    () =>
      form.subscribe({
        formState: { values: true },
        callback: ({ values }) => saveDraft(userId, draftKey, values),
      }),
    [form, userId, draftKey],
  )

  /** Ô trong phần gập không nhận focus được, nên mở ra trước. */
  function reveal(names: string[]) {
    const details = more.current?.querySelector('details')
    if (details && optional.some((name) => names.includes(name))) details.open = true
  }

  async function submit(values: ListingValues) {
    try {
      await onSubmit(values)
      dropDraft(draftKey)
    } catch (error) {
      if (error instanceof ApiError) reveal(Object.keys(error.fields))
      showErrors(error, setError, fields, aliases)
    }
  }

  function startOver() {
    form.reset(initial)
    dropDraft(draftKey)
    setDraft(undefined)
  }

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <form
        className="min-w-0 space-y-10"
        noValidate
        onSubmit={(event) =>
          void handleSubmit(submit, (invalid) => {
            const names = Object.keys(invalid)
            reveal(names)
            const first = fields.find((name) => names.includes(name))
            if (first) setFocus(first)
          })(event)
        }
      >
        {notice}
        {draft && (
          <Notice
            title="Đã khôi phục nội dung bạn nhập dở"
            action={
              <Button type="button" variant="outline" onClick={startOver}>
                Nhập lại từ đầu
              </Button>
            }
          />
        )}

        <Section title="Buổi chơi">
          {fixedFormat ? (
            <div>
              <p className="text-sm font-medium">Môn và thể thức</p>
              <p className="mt-1 text-lg font-semibold">{fixedFormat}</p>
            </div>
          ) : (
            <Field label="Môn và thể thức" error={errors.formatCode?.message}>
              {(props) => (
                <Controller
                  control={control}
                  name="formatCode"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger {...props} ref={field.ref} className="w-full">
                        <SelectValue placeholder="Chọn môn" />
                      </SelectTrigger>
                      <SelectContent>
                        {sports.data?.map((sport) => (
                          <SelectGroup key={sport.code}>
                            <SelectLabel>{sport.name}</SelectLabel>
                            {sport.formats.map((format) => (
                              <SelectItem key={format.code} value={format.code}>
                                {sport.name} {format.name.toLowerCase()}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              )}
            </Field>
          )}
          <Field label="Tiêu đề" error={errors.title?.message}>
            {(props) => (
              <Input
                {...props}
                {...register('title', length(5, 80, 'Tiêu đề cần từ 5 đến 80 ký tự.'))}
                placeholder="Thiếu 2 người đá tối thứ Bảy…"
              />
            )}
          </Field>
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3">
            <Field label="Ngày" error={errors.date?.message}>
              {(props) => <Input {...props} {...register('date', { required: 'Chọn ngày.' })} type="date" />}
            </Field>
            <Field label="Giờ bắt đầu" error={errors.time?.message}>
              {(props) => <Input {...props} {...register('time', { required: 'Chọn giờ.' })} type="time" />}
            </Field>
            <Field
              label="Thời lượng"
              error={errors.durationMinutes?.message}
              className="col-span-2 sm:col-span-1"
            >
              {(props) => (
                <Options
                  {...props}
                  control={control}
                  name="durationMinutes"
                  options={withCurrent(durations, initial.durationMinutes).map((value) => [
                    String(value),
                    formatDuration(value),
                  ])}
                />
              )}
            </Field>
          </div>
          <CutoffField control={control} initial={initial.cutoffLead} error={errors.cutoffLead?.message} />
        </Section>

        <Section title="Địa điểm">
          <LocationFields form={form} />
        </Section>

        <Section title="Người chơi">
          <div className="grid grid-cols-2 gap-5">
            <Field label="Cần thêm" hint="Số người" error={errors.slots?.message}>
              {(props) => (
                <Input {...props} {...register('slots', integer('Nhập số người.'))} inputMode="numeric" />
              )}
            </Field>
            <FeeField control={control} error={errors.feeVnd?.message}>
              {(props) => (
                <Input
                  {...props}
                  {...register('feeVnd', integer('Nhập số tiền, ví dụ 60000.'))}
                  inputMode="numeric"
                />
              )}
            </FeeField>
          </div>
          <LevelFields
            control={control}
            error={errors.levelMin?.message ?? errors.levelMax?.message}
            onMin={(min) => Number(getValues('levelMax')) < Number(min) && setValue('levelMax', min)}
            onMax={(max) => Number(getValues('levelMin')) > Number(max) && setValue('levelMin', max)}
          />
          <Field
            label="Liên hệ"
            hint="Chỉ người đã có chỗ thấy, sau khi bạn xác nhận trận."
            error={errors.contact?.message}
          >
            {(props) => (
              <Input
                {...props}
                {...register('contact', length(3, 100, 'Cách liên hệ cần từ 3 đến 100 ký tự.'))}
                placeholder="Số Zalo hoặc điện thoại…"
              />
            )}
          </Field>
          <div ref={more}>
            <OptionalFields control={control}>
              <Controller
                control={control}
                name="feeType"
                render={({ field }) => (
                  <ChoiceGroup
                    showLabel
                    label="Cách tính phí"
                    value={field.value}
                    options={[
                      { value: 'fixed', label: 'Mức cố định' },
                      { value: 'split', label: 'Chia đều' },
                    ]}
                    onChange={(value) => value && field.onChange(value)}
                  />
                )}
              />
              <Field label="Phí cho nữ" hint="Để trống là như nhau" error={errors.feeFemaleVnd?.message}>
                {(props) => (
                  <Input
                    {...props}
                    {...register('feeFemaleVnd', {
                      validate: (value) =>
                        /^\d{0,8}$/.test(value.trim()) || 'Nhập số tiền, ví dụ 40000, hoặc để trống.',
                    })}
                    inputMode="numeric"
                  />
                )}
              </Field>
              <Controller
                control={control}
                name="gender"
                render={({ field }) => (
                  <ChoiceGroup
                    showLabel
                    label="Chỉ tìm"
                    value={field.value === 'any' ? undefined : field.value}
                    options={[...genderOptions]}
                    onChange={(value) => field.onChange(value ?? 'any')}
                  />
                )}
              />
              <Field label="Loại cầu hoặc bóng" error={errors.ballNote?.message}>
                {(props) => (
                  <Input
                    {...props}
                    {...register('ballNote', length(0, 60, 'Loại cầu, bóng tối đa 60 ký tự.'))}
                    placeholder="Hải Yến S70…"
                  />
                )}
              </Field>
              <Controller
                control={control}
                name="courtBooked"
                render={({ field }) => (
                  <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4 text-sm font-semibold">
                    Đã đặt sân
                    <Switch checked={field.value} onCheckedChange={field.onChange} ref={field.ref} />
                  </label>
                )}
              />
              <Field label="Ghi chú" error={errors.note?.message}>
                {(props) => (
                  <Textarea
                    {...props}
                    {...register('note', length(0, 500, 'Ghi chú tối đa 500 ký tự.'))}
                    placeholder="Màu áo, chỗ gửi xe, luật chơi…"
                  />
                )}
              </Field>
            </OptionalFields>
          </div>
        </Section>

        <FormError message={errors.root?.message} />
        <ActionDock>
          <PendingButton type="submit" pending={isSubmitting} className="flex-1 lg:flex-none">
            {submitLabel}
          </PendingButton>
        </ActionDock>
      </form>
      <aside className="max-lg:hidden">
        <div className="sign sticky top-6 p-6">
          <h2 className="display text-2xl text-field-title">Xem trước</h2>
          <Preview control={control} sports={sports.data ?? []} />
        </div>
      </aside>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="min-w-0 space-y-5">
      <legend className="display mb-5 w-full border-b-2 border-foreground pb-2 text-2xl">{title}</legend>
      {children}
    </fieldset>
  )
}

type FieldChildren = Parameters<typeof Field>[0]['children']
type FieldControl = Parameters<FieldChildren>[0]

function Options({
  control,
  name,
  options,
  onPick,
  ...trigger
}: FieldControl & {
  control: Control<ListingValues>
  name: 'durationMinutes' | 'cutoffLead' | 'levelMin' | 'levelMax'
  options: [value: string, label: string][]
  onPick?: (value: string) => void
}) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <Select
          value={field.value}
          onValueChange={(value) => {
            field.onChange(value)
            onPick?.(value)
          }}
        >
          <SelectTrigger {...trigger} ref={field.ref} className="w-full min-w-0">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {options.map(([option, label]) => (
              <SelectItem key={option} value={option}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    />
  )
}

function leadLabel(minutes: number): string {
  if (minutes === 0) return 'Đến giờ chơi'
  return minutes === 1440 ? 'Trước 1 ngày' : `Trước ${formatDuration(minutes)}`
}

function CutoffField(props: { control: Control<ListingValues>; initial: string; error?: string }) {
  const [date, time, cutoffLead] = useWatch({
    control: props.control,
    name: ['date', 'time', 'cutoffLead'],
  })
  const cutoff = cutoffOf({ date, time, cutoffLead })
  const known = !Number.isNaN(cutoff.getTime())
  return (
    <Field
      label="Hạn nhận người"
      hint={known ? `Nhận người đến ${formatMoment(cutoff.toISOString())}` : undefined}
      error={props.error}
    >
      {(field) => (
        <Options
          {...field}
          control={props.control}
          name="cutoffLead"
          options={withCurrent(cutoffLeads, props.initial).map((value) => [String(value), leadLabel(value)])}
        />
      )}
    </Field>
  )
}

function FeeField(props: { control: Control<ListingValues>; error?: string; children: FieldChildren }) {
  const feeType = useWatch({ control: props.control, name: 'feeType' })
  return (
    <Field
      label={feeType === 'split' ? 'Mỗi người khoảng' : 'Chi phí mỗi người'}
      hint="Đồng, 0 là miễn phí"
      error={props.error}
    >
      {props.children}
    </Field>
  )
}

function LevelFields(props: {
  control: Control<ListingValues>
  error?: string
  onMin: (value: string) => void
  onMax: (value: string) => void
}) {
  const [min, max] = useWatch({ control: props.control, name: ['levelMin', 'levelMax'] })
  const options = levelOptions.map(({ value, label }): [string, string] => [String(value), label])
  return (
    <div className="grid grid-cols-2 gap-x-2 gap-y-3 sm:gap-x-5">
      <Field label="Trình độ từ" error={props.error}>
        {(field) => (
          <Options
            {...field}
            control={props.control}
            name="levelMin"
            options={options}
            onPick={props.onMin}
          />
        )}
      </Field>
      <Field label="Trình độ đến">
        {(field) => (
          <Options
            {...field}
            control={props.control}
            name="levelMax"
            options={options}
            onPick={props.onMax}
          />
        )}
      </Field>
      <p className="col-span-2 flex items-center gap-2 text-sm text-muted-foreground">
        <LevelRange min={Number(min)} max={Number(max)} />
        Tìm người chơi {formatLevels(Number(min), Number(max)).toLowerCase()}
      </p>
    </div>
  )
}

function OptionalFields(props: { control: Control<ListingValues>; children: ReactNode }) {
  const [feeType, feeFemaleVnd, gender, ballNote, courtBooked, note] = useWatch({
    control: props.control,
    name: ['feeType', 'feeFemaleVnd', 'gender', 'ballNote', 'courtBooked', 'note'],
  })
  const femaleFee = /^\d+$/.test(feeFemaleVnd.trim()) && {
    feeVnd: Number(feeFemaleVnd),
    feeType: 'fixed' as const,
  }
  const entered = [
    feeType === 'split' && 'Chia đều',
    femaleFee && `Nữ ${formatFee(femaleFee).toLowerCase()}`,
    gender !== 'any' && (gender === 'male' ? 'Chỉ nam' : 'Chỉ nữ'),
    ballNote.trim(),
    courtBooked && 'Đã đặt sân',
    note.trim() && 'Có ghi chú',
  ].filter(Boolean)
  return (
    <MoreFields
      title="Chi tiết thêm"
      summary={entered.join(' · ') || 'Phí nữ, giới tính, loại cầu, đã đặt sân, ghi chú'}
    >
      {props.children}
    </MoreFields>
  )
}

/** Người tạo thấy đúng thứ người khác sẽ thấy trong danh sách. */
function Preview({ control, sports }: { control: Control<ListingValues>; sports: Sport[] }) {
  const values = useWatch({ control }) as ListingValues
  const sport = sports.find((item) => item.formats.some((format) => format.code === values.formatCode))
  const format = sport?.formats.find((item) => item.code === values.formatCode)
  const start = fromInputs(values.date, values.time)
  if (Number.isNaN(start.getTime())) return <p className="mt-3">Chọn ngày và giờ để xem trước.</p>
  return (
    <div className="mt-4 rounded-md bg-card p-4 text-card-foreground">
      <p className="mb-3 text-sm font-semibold first-letter:uppercase">{formatDay(start.toISOString())}</p>
      <RowContent
        listing={{
          sportName: sport?.name ?? '',
          formatName: format?.name ?? '',
          title: values.title.trim() || 'Tiêu đề kèo',
          venueName: values.venueName.trim() || 'Tên sân',
          district: values.district.trim() || 'Khu vực',
          city: values.city.trim() || 'Tỉnh/thành',
          startsAt: start.toISOString(),
          durationMinutes: Number(values.durationMinutes),
          levelMin: Number(values.levelMin),
          levelMax: Number(values.levelMax),
          gender: values.gender,
          slots: Math.min(Math.max(Number(values.slots) || 1, 1), 30),
          accepted: 0,
          feeVnd: Number(values.feeVnd) || 0,
          feeFemaleVnd: values.feeFemaleVnd.trim() === '' ? null : Number(values.feeFemaleVnd) || 0,
          feeType: values.feeType,
          status: 'open',
        }}
      />
    </div>
  )
}
