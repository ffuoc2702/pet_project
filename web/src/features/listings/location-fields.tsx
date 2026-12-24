import { useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { Controller, type UseFormReturn } from 'react-hook-form'
import { Field } from '@/components/form'
import { LocationPicker } from '@/components/map'
import { inServiceArea, type Point } from '@/components/map/geo'
import { Input } from '@/components/ui/input'
import { PlaceSearch } from '@/features/places/place-search'
import { reverseGeocode } from '@/features/places/queries'
import type { ListingValues } from './listing-values'
import { length } from './rules'

const checkPoint = (point: Point | null) => {
  if (!point) return 'Hãy chọn vị trí sân trên bản đồ.'
  return inServiceArea(point) || 'Vị trí này ngoài vùng phục vụ. Hãy đặt ghim trong Việt Nam.'
}

/** Tìm sân thì điền sẵn chữ; không thấy sân thì thả ghim. Sửa chữ không làm mất ghim. */
export function LocationFields({ form }: { form: UseFormReturn<ListingValues> }) {
  const { register, control, setValue, getValues, formState } = form
  const { errors, isSubmitted } = formState
  const queries = useQueryClient()
  const [search, setSearch] = useState('')
  // Khu vực do hệ thống tự điền thì được điền lại khi dời ghim; chữ người dùng gõ thì giữ.
  const filled = useRef<Partial<Record<'district' | 'city', string>>>({})

  function fill(name: 'district' | 'city', value: string | null | undefined, replace = false) {
    const current = getValues(name).trim()
    if (!value || !(replace || current === '' || current === filled.current[name])) return
    filled.current[name] = value
    setValue(name, value, { shouldValidate: isSubmitted })
  }

  const setPoint = (point: Point) => setValue('point', point, { shouldValidate: true })

  async function drop(point: Point) {
    setPoint(point)
    if (!inServiceArea(point)) return
    try {
      const place = await queries.fetchQuery(reverseGeocode(point))
      // Người dùng có thể đã dời ghim tiếp trong lúc chờ.
      if (getValues('point') !== point) return
      fill('district', place?.area)
      fill('city', place?.city)
    } catch {
      // Chỉ là điền giúp; không được thì người dùng tự gõ khu vực.
    }
  }

  return (
    <>
      <Controller
        control={control}
        name="point"
        rules={{ validate: checkPoint }}
        render={({ field }) => (
          <>
            <Field
              label="Tìm sân"
              hint={
                field.value
                  ? 'Đã đặt ghim. Kéo ghim để chỉnh cho đúng cổng sân.'
                  : 'Không thấy sân thì chạm vào bản đồ để thả ghim.'
              }
              error={errors.point?.message}
            >
              {(props) => (
                <PlaceSearch
                  {...props}
                  ref={field.ref}
                  value={search}
                  onChange={setSearch}
                  placeholder="Tên sân, đường, phường…"
                  onPick={(place) => {
                    setSearch(place.name)
                    setPoint({ lat: place.latitude, lng: place.longitude })
                    setValue('venueName', place.name, { shouldValidate: isSubmitted })
                    fill('district', place.area, true)
                    fill('city', place.city, true)
                  }}
                />
              )}
            </Field>
            <LocationPicker
              className="h-72 rounded-lg"
              value={field.value}
              onChange={(point) => void drop(point)}
            />
          </>
        )}
      />
      <Field label="Tên sân" error={errors.venueName?.message}>
        {(props) => (
          <Input {...props} {...register('venueName', length(2, 100, 'Tên sân cần từ 2 đến 100 ký tự.'))} />
        )}
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Khu vực" error={errors.district?.message}>
          {(props) => (
            <Input
              {...props}
              {...register('district', length(2, 60, 'Khu vực cần từ 2 đến 60 ký tự.'))}
              placeholder="Quận 7, phường Tân Hưng…"
            />
          )}
        </Field>
        <Field label="Tỉnh/thành" error={errors.city?.message}>
          {(props) => (
            <Input
              {...props}
              {...register('city', length(2, 60, 'Tỉnh/thành cần từ 2 đến 60 ký tự.'))}
              autoComplete="address-level1"
            />
          )}
        </Field>
      </div>
    </>
  )
}
