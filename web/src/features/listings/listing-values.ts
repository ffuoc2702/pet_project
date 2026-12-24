import type { Point } from '@/components/map/geo'
import type { ListingDetail } from '@/lib/api'
import type { components } from '@/lib/api-schema'
import { dateInput, fromInputs, startOfDay, timeInput } from '@/lib/format'

type EditBody = components['schemas']['EditListing']

/** Giá trị đúng như trên ô nhập; số để dạng chữ cho tới lúc gửi. */
export type ListingValues = {
  formatCode: string
  title: string
  note: string
  contact: string
  venueName: string
  district: string
  city: string
  point: Point | null
  date: string
  time: string
  durationMinutes: string
  /** Số phút trước giờ chơi thì ngừng nhận người. */
  cutoffLead: string
  levelMin: string
  levelMax: string
  slots: string
  feeVnd: string
  feeFemaleVnd: string
  feeType: 'fixed' | 'split'
  gender: 'any' | 'male' | 'female'
  ballNote: string
  courtBooked: boolean
}

export const newListing = (): ListingValues => ({
  formatCode: 'football-5',
  title: '',
  note: '',
  contact: '',
  venueName: '',
  district: '',
  city: '',
  point: null,
  date: dateInput(startOfDay(new Date(), 1)),
  time: '19:00',
  durationMinutes: '90',
  cutoffLead: '0',
  levelMin: '1',
  levelMax: '5',
  slots: '2',
  feeVnd: '0',
  feeFemaleVnd: '',
  feeType: 'fixed',
  gender: 'any',
  ballNote: '',
  courtBooked: false,
})

export function valuesOf(listing: ListingDetail): ListingValues {
  const start = new Date(listing.startsAt)
  return {
    formatCode: listing.formatCode,
    title: listing.title,
    note: listing.note ?? '',
    contact: listing.contact ?? '',
    venueName: listing.venueName,
    district: listing.district,
    city: listing.city,
    point: { lat: listing.latitude, lng: listing.longitude },
    date: dateInput(start),
    time: timeInput(start),
    durationMinutes: String(listing.durationMinutes),
    cutoffLead: String(Math.round((start.getTime() - new Date(listing.cutoff).getTime()) / 60_000)),
    levelMin: String(listing.levelMin),
    levelMax: String(listing.levelMax),
    slots: String(listing.slots),
    feeVnd: String(listing.feeVnd),
    feeFemaleVnd: listing.feeFemaleVnd == null ? '' : String(listing.feeFemaleVnd),
    feeType: listing.feeType,
    gender: listing.gender,
    ballNote: listing.ballNote ?? '',
    courtBooked: listing.courtBooked,
  }
}

export const cutoffOf = (values: Pick<ListingValues, 'date' | 'time' | 'cutoffLead'>) =>
  new Date(fromInputs(values.date, values.time).getTime() - Number(values.cutoffLead) * 60_000)

/** Phần chung của tạo và sửa. Form đã bảo đảm `point` có giá trị. */
export function bodyOf(values: ListingValues) {
  if (!values.point) throw new Error('Thiếu vị trí sân')
  return {
    title: values.title,
    note: values.note,
    contact: values.contact,
    venueName: values.venueName,
    district: values.district,
    city: values.city,
    latitude: values.point.lat,
    longitude: values.point.lng,
    startsAt: fromInputs(values.date, values.time).toISOString(),
    cutoff: cutoffOf(values).toISOString(),
    durationMinutes: Number(values.durationMinutes),
    levelMin: Number(values.levelMin),
    levelMax: Number(values.levelMax),
    slots: Number(values.slots),
    feeVnd: Number(values.feeVnd),
    feeFemaleVnd: values.feeFemaleVnd.trim() === '' ? null : Number(values.feeFemaleVnd),
    feeType: values.feeType,
    gender: values.gender,
    ballNote: values.ballNote,
    courtBooked: values.courtBooked,
  } satisfies EditBody
}
