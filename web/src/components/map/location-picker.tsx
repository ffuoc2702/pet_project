import { Crosshair } from 'lucide-react'
import { DropPin } from '@/components/map-pin'
import { Button } from '@/components/ui/button'
import { HO_CHI_MINH_CITY, type Point } from './geo'
import { FitView, PanTo, RadiusCircle } from './map-layers'
import { MapView, Pin, useMap } from './map-view'

type Props = {
  value: Point | null
  onChange: (point: Point) => void
  /** Có thì vẽ vòng bán kính quanh điểm đã chọn. */
  radius?: number
}

/** Chạm để thả ghim, kéo để chỉnh. Bàn phím: mũi tên di chuyển bản đồ, rồi bấm nút đặt ghim. */
export default function LocationPicker({ value, onChange, radius }: Props) {
  return (
    <MapView
      label="Bản đồ chọn vị trí"
      center={value ?? HO_CHI_MINH_CITY}
      zoom={value ? 15 : 11}
      embedded
      onClick={onChange}
    >
      {value && (
        <Pin point={value} raised onDragEnd={onChange}>
          <DropPin className="cursor-grab active:cursor-grabbing" />
        </Pin>
      )}
      {value && radius ? (
        <>
          <RadiusCircle center={value} radius={radius} />
          <FitView points={[]} center={value} radius={radius} />
        </>
      ) : (
        <PanTo point={value ?? undefined} zoom={15} />
      )}
      <PlaceAtCenter onChange={onChange} />
    </MapView>
  )
}

function PlaceAtCenter({ onChange }: Pick<Props, 'onChange'>) {
  const { map } = useMap()
  return (
    <Button
      type="button"
      variant="outline"
      className="absolute right-3 bottom-3 bg-background shadow-float dark:bg-background"
      onClick={() => {
        const { lat, lng } = map.getCenter()
        onChange({ lat, lng })
      }}
    >
      <Crosshair aria-hidden="true" />
      Đặt ghim ở giữa
    </Button>
  )
}
