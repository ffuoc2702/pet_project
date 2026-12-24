import { DropPin } from '@/components/map-pin'
import type { Point } from './geo'
import { MapView, Pin } from './map-view'

/** Bản đồ nhỏ chỉ vị trí một sân. */
export default function VenueMap({ point, name }: { point: Point; name: string }) {
  return (
    <MapView label={`Vị trí ${name}`} center={point} zoom={15} embedded>
      <Pin point={point}>
        <DropPin />
      </Pin>
    </MapView>
  )
}
