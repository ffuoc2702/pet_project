import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { Field, FormError, PendingButton } from '@/components/form'
import { LocationPicker } from '@/components/map'
import { inServiceArea, type Point } from '@/components/map/geo'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { RADII } from '@/features/listings/filters'
import { useSports } from '@/features/listings/queries'
import { PlaceSearch } from '@/features/places/place-search'
import { reverseGeocode } from '@/features/places/queries'
import { showErrors } from '@/lib/api'
import { formatDistance } from '@/lib/format'
import type { WatchValues } from './watch-values'

const checkPoint = (point: Point | null) => {
  if (!point) return 'Hãy chọn khu vực muốn theo dõi.'
  return inServiceArea(point) || 'Vị trí này ngoài vùng phục vụ. Hãy đặt ghim trong Việt Nam.'
}

export function WatchForm(props: {
  initial: WatchValues
  submitLabel: string
  onSubmit: (values: WatchValues) => Promise<void>
}) {
  const sports = useSports().data ?? []
  const queries = useQueryClient()
  const [search, setSearch] = useState(props.initial.placeName)
  const { register, control, handleSubmit, setValue, getValues, setError, formState } = useForm({
    defaultValues: props.initial,
  })
  const { errors, isSubmitting } = formState
  const [sportCode, radius] = useWatch({ control, name: ['sportCode', 'radius'] })
  const formats = sports.find((sport) => sport.code === sportCode)?.formats ?? []
  // Theo dõi cũ có thể mang bán kính ngoài các mức sẵn.
  const radii = [...new Set([...RADII, Number(props.initial.radius)])].sort((a, b) => a - b)

  function place(point: Point, name: string) {
    setValue('point', point, { shouldValidate: true })
    setValue('placeName', name)
    setSearch(name)
  }

  async function drop(point: Point) {
    place(point, '')
    if (!inServiceArea(point)) return
    try {
      const found = await queries.fetchQuery(reverseGeocode(point))
      // Ghim có thể đã được dời tiếp trong lúc chờ.
      if (getValues('point') === point) place(point, found?.area ?? found?.city ?? '')
    } catch {
      // Tên chỉ để dễ nhận ra; thiếu cũng lưu được.
    }
  }

  const submit = handleSubmit(async (values) => {
    try {
      await props.onSubmit(values)
    } catch (error) {
      showErrors(error, setError, ['sportCode', 'formatCode', 'point', 'radius', 'fromDate', 'toDate'], {
        latitude: 'point',
        longitude: 'point',
        placeName: 'point',
      })
    }
  })

  return (
    <form onSubmit={submit} noValidate className="min-w-0 space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Môn" error={errors.sportCode?.message}>
          {(aria) => (
            <Controller
              control={control}
              name="sportCode"
              rules={{ required: 'Hãy chọn môn.' }}
              render={({ field }) => (
                <Select
                  value={field.value}
                  onValueChange={(value) => {
                    field.onChange(value)
                    setValue('formatCode', 'any')
                  }}
                >
                  <SelectTrigger {...aria} ref={field.ref} className="w-full">
                    <SelectValue placeholder="Chọn môn" />
                  </SelectTrigger>
                  <SelectContent>
                    {sports.map((sport) => (
                      <SelectItem key={sport.code} value={sport.code}>
                        {sport.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          )}
        </Field>
        <Field label="Thể thức" error={errors.formatCode?.message}>
          {(aria) => (
            <Controller
              control={control}
              name="formatCode"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange} disabled={formats.length === 0}>
                  <SelectTrigger {...aria} ref={field.ref} className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="any">Mọi thể thức</SelectItem>
                    {formats.map((format) => (
                      <SelectItem key={format.code} value={format.code}>
                        {format.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          )}
        </Field>
      </div>

      <Controller
        control={control}
        name="point"
        rules={{ validate: checkPoint }}
        render={({ field }) => (
          <>
            <Field label="Khu vực" hint="Tìm tên, hoặc chạm vào bản đồ." error={errors.point?.message}>
              {(aria) => (
                <PlaceSearch
                  {...aria}
                  ref={field.ref}
                  value={search}
                  onChange={setSearch}
                  placeholder="Quận, phường, sân…"
                  onPick={(found) => place({ lat: found.latitude, lng: found.longitude }, found.name)}
                />
              )}
            </Field>
            <LocationPicker
              className="h-56 rounded-lg"
              value={field.value}
              radius={Number(radius)}
              onChange={(point) => void drop(point)}
            />
          </>
        )}
      />

      <div className="grid grid-cols-2 gap-5 sm:grid-cols-3">
        <Field label="Bán kính" error={errors.radius?.message} className="col-span-2 sm:col-span-1">
          {(aria) => (
            <Controller
              control={control}
              name="radius"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger {...aria} ref={field.ref} className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {radii.map((value) => (
                      <SelectItem key={value} value={String(value)}>
                        {formatDistance(value)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          )}
        </Field>
        <Field label="Từ ngày" error={errors.fromDate?.message}>
          {(aria) => <Input {...aria} {...register('fromDate', { required: 'Chọn ngày.' })} type="date" />}
        </Field>
        <Field label="Đến ngày" error={errors.toDate?.message}>
          {(aria) => (
            <Input
              {...aria}
              {...register('toDate', {
                required: 'Chọn ngày.',
                validate: (value, { fromDate }) => value >= fromDate || 'Phải từ ngày bắt đầu trở đi.',
              })}
              type="date"
            />
          )}
        </Field>
      </div>

      <Controller
        control={control}
        name="email"
        render={({ field }) => (
          <label className="flex min-h-11 cursor-pointer items-center gap-3 font-medium">
            <Checkbox
              ref={field.ref}
              checked={field.value}
              onCheckedChange={(checked) => field.onChange(checked === true)}
            />
            Gửi cả email khi có kèo khớp
          </label>
        )}
      />
      <FormError message={errors.root?.message} />
      <PendingButton type="submit" pending={isSubmitting} className="w-full">
        {props.submitLabel}
      </PendingButton>
    </form>
  )
}
