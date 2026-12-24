import { MapPinned } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { DropPin, MapCluster, MapPin } from '@/components/map-pin'
import { Button } from '@/components/ui/button'
import { clusterIndex, groupsAt, type Located } from './clusters'
import { boundsOf, densest, distanceMeters, HO_CHI_MINH_CITY, inServiceArea, type Point } from './geo'
import { calm, FitView, RadiusCircle } from './map-layers'
import { MapView, Pin, useMap } from './map-view'
import { MAX_ZOOM, VIETNAM_VIEW } from './style'

/** `label` là câu đầy đủ cho trình đọc màn hình. */
export type ListingPin = Located & { text: string; label: string }

type Props = {
  pins: ListingPin[]
  activeId?: string
  /** Một kèo, hoặc nhiều kèo cùng một sân không tách ra được. */
  onSelect: (ids: string[]) => void
  area?: Point & { radius: number }
  /** Người dùng kéo bản đồ rồi bấm "Tìm ở khu vực này". */
  onSearchHere: (center: Point, radius: number) => void
}

export default function ListingMap({ pins, activeId, onSelect, area, onSearchHere }: Props) {
  const busiest = useMemo(() => densest(pins), [pins])
  return (
    <MapView label="Bản đồ kèo" center={area ?? busiest[0] ?? HO_CHI_MINH_CITY} zoom={11}>
      <FitView points={busiest} center={area} radius={area?.radius} />
      {area && (
        <>
          <RadiusCircle center={area} radius={area.radius} />
          <Pin point={area}>
            <DropPin />
          </Pin>
        </>
      )}
      <Pins pins={pins} activeId={activeId} onSelect={onSelect} />
      <SearchHere onSearch={onSearchHere} />
      {busiest.length < pins.length && <ShowAll pins={pins} />}
    </MapView>
  )
}

function Pins({ pins, activeId, onSelect }: Pick<Props, 'pins' | 'activeId' | 'onSelect'>) {
  const { map } = useMap()
  const [zoom, setZoom] = useState(() => map.getZoom())
  useEffect(() => {
    const zoomed = map.on('zoomend', () => setZoom(map.getZoom()))
    return () => zoomed.unsubscribe()
  }, [map])

  const index = useMemo(() => clusterIndex(pins), [pins])
  const byId = useMemo(() => new Map(pins.map((pin) => [pin.id, pin])), [pins])

  return groupsAt(index, zoom).map(({ key, point, ids, clusterId }) => {
    const active = activeId !== undefined && ids.includes(activeId)
    if (clusterId === undefined) {
      const pin = byId.get(key)
      return (
        <Pin key={key} point={point} raised={active}>
          <MapPin
            time={pin?.text ?? ''}
            label={pin?.label ?? ''}
            selected={active}
            onClick={() => onSelect(ids)}
          />
        </Pin>
      )
    }
    return (
      <Pin key={key} point={point} anchor="center" raised={active}>
        <MapCluster
          count={ids.length}
          className={active ? 'border-signal' : undefined}
          onClick={() => {
            const zoom = index.getClusterExpansionZoom(clusterId)
            if (zoom > MAX_ZOOM) onSelect(ids)
            else map.easeTo({ center: point, zoom })
          }}
        />
      </Pin>
    )
  })
}

/** Bản đồ mở ở nơi đông kèo nhất nên phải có đường xem những kèo nằm ngoài khung. */
function ShowAll({ pins }: { pins: ListingPin[] }) {
  const { map } = useMap()
  const [bounds, setBounds] = useState(() => map.getBounds())
  useEffect(() => {
    const move = map.on('moveend', () => setBounds(map.getBounds()))
    return () => move.unsubscribe()
  }, [map])
  const hidden = pins.filter((pin) => !bounds.contains([pin.lng, pin.lat])).length
  if (hidden === 0) return null

  function show() {
    const [west, south, east, north] = boundsOf(pins)
    // Kèo trải dài nhiều miền thì hiện cả nước cho dễ định hướng.
    const wide = north - south > 5
    map.fitBounds(wide ? VIETNAM_VIEW : [west, south, east, north], {
      padding: wide ? 0 : 48,
      animate: !calm(),
    })
  }
  return (
    <Button variant="outline" className="absolute top-3 left-3 bg-popover shadow-float" onClick={show}>
      Còn {hidden} kèo nơi khác
    </Button>
  )
}

function SearchHere({ onSearch }: { onSearch: Props['onSearchHere'] }) {
  const { map } = useMap()
  const [moved, setMoved] = useState(false)
  useEffect(() => {
    // Chỉ tính khi người dùng tự kéo; lúc bản đồ tự căn khung thì không có `originalEvent`.
    const move = map.on('moveend', (event) =>
      setMoved('originalEvent' in event && Boolean(event.originalEvent)),
    )
    return () => move.unsubscribe()
  }, [map])
  if (!moved) return null

  function search() {
    const { lat, lng } = map.getCenter()
    if (!inServiceArea({ lat, lng })) {
      toast.error('Khu vực này ngoài vùng phục vụ. Hãy kéo bản đồ về Việt Nam.')
      return
    }
    setMoved(false)
    const bounds = map.getBounds()
    const radius = Math.min(
      distanceMeters({ lat, lng }, { lat: bounds.getNorth(), lng }),
      distanceMeters({ lat, lng }, { lat, lng: bounds.getEast() }),
    )
    onSearch({ lat, lng }, radius)
  }
  return (
    <div className="pointer-events-none absolute inset-x-14 top-17 flex justify-center">
      <Button className="pointer-events-auto shadow-float" onClick={search}>
        <MapPinned aria-hidden="true" />
        Tìm ở khu vực này
      </Button>
    </div>
  )
}
