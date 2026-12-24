import { useQueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useBlocker, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { Field, FormError, PendingButton } from '@/components/form'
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
import { Textarea } from '@/components/ui/textarea'
import { api, showErrors, unwrap, type Sport } from '@/lib/api'
import { formatDay, formatDuration, formatLevels, startOfDay } from '@/lib/format'
import { useSession } from '@/lib/session'
import { RowContent } from './listing-row'
import { useSports } from './queries'

type Values = {
  formatCode: string
  title: string
  note: string
  contact: string
  venueName: string
  district: string
  city: string
  date: string
  time: string
  durationMinutes: string
  levels: string
  slots: string
  feeVnd: string
}

const fields: (keyof Values)[] = [
  'formatCode',
  'title',
  'venueName',
  'district',
  'city',
  'date',
  'time',
  'durationMinutes',
  'levels',
  'slots',
  'feeVnd',
  'note',
  'contact',
]
const durations = [60, 90, 120, 150, 180]
const levelRanges = ['1-3', '1-1', '1-2', '2-2', '2-3', '3-3']
const splitLevels = (levels: string) => levels.split('-').map(Number) as [number, number]
/** `Date` không kèm múi giờ được hiểu theo giờ máy người dùng, đúng ý người nhập. */
const startOf = (values: Pick<Values, 'date' | 'time'>) => new Date(`${values.date}T${values.time}`)

function tomorrow(): string {
  const date = startOfDay(new Date(), 1)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function CreateListingPage() {
  const sports = useSports()
  const queries = useQueryClient()
  const navigate = useNavigate()
  const { register, control, handleSubmit, setError, formState } = useForm<Values>({
    defaultValues: {
      formatCode: 'football-5',
      title: '',
      note: '',
      contact: '',
      venueName: '',
      district: '',
      city: '',
      date: tomorrow(),
      time: '19:00',
      durationMinutes: '90',
      levels: '1-3',
      slots: '2',
      feeVnd: '0',
    },
  })
  const { errors, isSubmitting, isDirty, isSubmitSuccessful } = formState
  // Hỏi lại trước khi rời trang nếu đã nhập dở; gửi thành công thì đi thẳng.
  useBlocker(() => isDirty && !isSubmitting && !isSubmitSuccessful && !window.confirm('Bỏ kèo đang nhập dở?'))

  async function submit({ date, time, levels, ...values }: Values) {
    const [levelMin, levelMax] = splitLevels(levels)
    try {
      const { id } = await unwrap(
        api.POST('/api/listings', {
          body: {
            ...values,
            startsAt: startOf({ date, time }).toISOString(),
            durationMinutes: Number(values.durationMinutes),
            levelMin,
            levelMax,
            slots: Number(values.slots),
            feeVnd: Number(values.feeVnd),
          },
        }),
      )
      toast.success('Đã đăng kèo.')
      void queries.invalidateQueries({ queryKey: ['listings'] })
      navigate(`/listings/${id}`)
    } catch (error) {
      showErrors(error, setError, fields)
    }
  }

  const integer = (message: string) => ({
    validate: (value: string) => /^\d{1,8}$/.test(value.trim()) || message,
  })

  return (
    <div className="gutter py-10">
      <title>Tạo kèo · Matching Sports</title>
      <h1 className="display text-4xl text-field-title">Tạo kèo</h1>
      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <form onSubmit={handleSubmit(submit)} noValidate className="space-y-10">
          <Section title="Buổi chơi">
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
            <Field label="Tiêu đề" error={errors.title?.message}>
              {(props) => (
                <Input {...props} {...register('title')} placeholder="Thiếu 2 người đá tối thứ Bảy…" />
              )}
            </Field>
            <div className="grid gap-5 sm:grid-cols-3">
              <Field label="Ngày" error={errors.date?.message}>
                {(props) => (
                  <Input {...props} {...register('date', { required: 'Chọn ngày.' })} type="date" />
                )}
              </Field>
              <Field label="Giờ bắt đầu" error={errors.time?.message}>
                {(props) => <Input {...props} {...register('time', { required: 'Chọn giờ.' })} type="time" />}
              </Field>
              <Field label="Thời lượng" error={errors.durationMinutes?.message}>
                {(props) => (
                  <Controller
                    control={control}
                    name="durationMinutes"
                    render={({ field }) => (
                      <Options
                        {...props}
                        value={field.value}
                        onChange={field.onChange}
                        options={durations.map((value) => [String(value), formatDuration(value)])}
                      />
                    )}
                  />
                )}
              </Field>
            </div>
          </Section>

          <Section title="Địa điểm">
            <Field label="Tên sân" error={errors.venueName?.message}>
              {(props) => <Input {...props} {...register('venueName')} />}
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Khu vực" error={errors.district?.message}>
                {(props) => <Input {...props} {...register('district')} placeholder="Quận 7…" />}
              </Field>
              <Field label="Tỉnh/thành" error={errors.city?.message}>
                {(props) => <Input {...props} {...register('city')} autoComplete="address-level1" />}
              </Field>
            </div>
          </Section>

          <Section title="Người chơi">
            <div className="grid gap-5 sm:grid-cols-3">
              <Field label="Cần thêm" hint="Số người" error={errors.slots?.message}>
                {(props) => (
                  <Input {...props} {...register('slots', integer('Nhập số người.'))} inputMode="numeric" />
                )}
              </Field>
              <Field label="Chi phí mỗi người" hint="Đồng, 0 là miễn phí" error={errors.feeVnd?.message}>
                {(props) => (
                  <Input
                    {...props}
                    {...register('feeVnd', integer('Nhập số tiền, ví dụ 60000.'))}
                    inputMode="numeric"
                  />
                )}
              </Field>
              <Field label="Trình độ" error={errors.levels?.message}>
                {(props) => (
                  <Controller
                    control={control}
                    name="levels"
                    render={({ field }) => (
                      <Options
                        {...props}
                        value={field.value}
                        onChange={field.onChange}
                        options={levelRanges.map((value) => [value, formatLevels(...splitLevels(value))])}
                      />
                    )}
                  />
                )}
              </Field>
            </div>
            <Field label="Ghi chú (không bắt buộc)" error={errors.note?.message}>
              {(props) => (
                <Textarea {...props} {...register('note')} placeholder="Màu áo, chỗ gửi xe, luật chơi…" />
              )}
            </Field>
            <Field label="Liên hệ" hint="Chỉ người bạn đã nhận mới thấy." error={errors.contact?.message}>
              {(props) => (
                <Input {...props} {...register('contact')} placeholder="Số Zalo hoặc điện thoại…" />
              )}
            </Field>
          </Section>

          <FormError message={errors.root?.message} />
          <PendingButton type="submit" pending={isSubmitting} className="w-full sm:w-auto">
            Đăng kèo
          </PendingButton>
        </form>
        <aside className="hidden lg:block">
          <div className="sticky top-6 rounded-lg bg-field p-6 text-field-foreground">
            <h2 className="display text-xl">Xem trước</h2>
            <Preview control={control} sports={sports.data ?? []} />
          </div>
        </aside>
      </div>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-5">
      <legend className="display mb-5 w-full border-b-2 border-foreground pb-2 text-2xl">{title}</legend>
      {children}
    </fieldset>
  )
}

function Options({
  value,
  onChange,
  options,
  ...trigger
}: {
  id: string
  value: string
  onChange: (value: string) => void
  options: [value: string, label: string][]
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger {...trigger} className="w-full">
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
  )
}

/** Người tạo thấy đúng thứ người khác sẽ thấy trong danh sách. */
function Preview({
  control,
  sports,
}: {
  control: ReturnType<typeof useForm<Values>>['control']
  sports: Sport[]
}) {
  const values = useWatch({ control }) as Values
  const hostName = useSession((state) => state.user?.displayName ?? '')
  const sport = sports.find((item) => item.formats.some((format) => format.code === values.formatCode))
  const format = sport?.formats.find((item) => item.code === values.formatCode)
  const start = startOf(values)
  const [levelMin, levelMax] = splitLevels(values.levels)
  const slots = Math.min(Math.max(Number(values.slots) || 1, 1), 30)
  if (Number.isNaN(start.getTime())) return <p className="mt-3">Chọn ngày và giờ để xem trước.</p>

  return (
    <div className="mt-4 rounded-lg bg-card p-4 text-card-foreground">
      <p className="mb-3 text-sm font-semibold first-letter:uppercase">{formatDay(start.toISOString())}</p>
      <RowContent
        listing={{
          hostName,
          sportName: sport?.name ?? '',
          formatName: format?.name ?? '',
          title: values.title.trim() || 'Tiêu đề kèo',
          venueName: values.venueName.trim() || 'Tên sân',
          district: values.district.trim() || 'Khu vực',
          city: values.city.trim() || 'Tỉnh/thành',
          startsAt: start.toISOString(),
          durationMinutes: Number(values.durationMinutes),
          levelMin,
          levelMax,
          slots,
          accepted: 0,
          feeVnd: Number(values.feeVnd) || 0,
          cancelled: false,
        }}
      />
    </div>
  )
}
