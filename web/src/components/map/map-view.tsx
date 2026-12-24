import { createContext, use, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AttributionControl, Map, Marker, NavigationControl, type StyleSpecification } from './maplibre'
import type { Point } from './geo'
import { MAX_ZOOM, MIN_ZOOM, VIETNAM_BOUNDS, vietnamStyle } from './style'
import { useDarkMode } from './use-dark-mode'

type MapState = {
  map: Map
  /** Tăng mỗi khi style nạp lại, vì khi đó các lớp tự thêm bị mất. */
  styleLoads: number
}

const MapContext = createContext<MapState | null>(null)

export function useMap(): MapState {
  const state = use(MapContext)
  if (!state) throw new Error('useMap phải nằm trong MapView')
  return state
}

const styles: Partial<Record<'liberty' | 'dark', Promise<StyleSpecification>>> = {}

async function fetchStyle(name: 'liberty' | 'dark'): Promise<StyleSpecification> {
  const response = await fetch(`https://tiles.openfreemap.org/styles/${name}`)
  if (!response.ok) throw new Error(`Map style ${response.status}`)
  return vietnamStyle(await response.json(), name === 'dark')
}

function loadStyle(dark: boolean): Promise<StyleSpecification> {
  const name = dark ? 'dark' : 'liberty'
  return (styles[name] ??= fetchStyle(name).catch((error: unknown) => {
    delete styles[name] // Lần mở sau được thử lại.
    throw error
  }))
}

const locale = {
  'NavigationControl.ZoomIn': 'Phóng to',
  'NavigationControl.ZoomOut': 'Thu nhỏ',
  'AttributionControl.ToggleAttribution': 'Nguồn bản đồ',
  'CooperativeGesturesHandler.WindowsHelpText': 'Giữ Ctrl và cuộn để phóng bản đồ',
  'CooperativeGesturesHandler.MacHelpText': 'Giữ ⌘ và cuộn để phóng bản đồ',
  'CooperativeGesturesHandler.MobileHelpText': 'Dùng hai ngón tay để di chuyển bản đồ',
}

type Props = {
  label: string
  center: Point
  zoom: number
  /** Bản đồ nằm giữa trang cuộn: cần hai ngón tay hoặc Ctrl để không cướp thao tác cuộn trang. */
  embedded?: boolean
  onClick?: (point: Point) => void
  children?: ReactNode
}

/** `center` và `zoom` chỉ là khung nhìn ban đầu; sau đó con của MapView tự điều khiển camera qua `useMap`. */
export function MapView({ label, center, zoom, embedded = false, onClick, children }: Props) {
  const container = useRef<HTMLDivElement>(null)
  const initial = useRef({ center, zoom, embedded, label })
  const dark = useDarkMode()
  const [state, setState] = useState<MapState | null>(null)
  const [failure, setFailure] = useState<unknown>(null)
  const [tilesFailed, setTilesFailed] = useState(false)

  useEffect(() => {
    let map: Map
    try {
      const { center, zoom, embedded, label } = initial.current
      map = new Map({
        container: container.current!,
        center,
        zoom,
        minZoom: MIN_ZOOM,
        maxZoom: MAX_ZOOM,
        maxBounds: VIETNAM_BOUNDS,
        cooperativeGestures: embedded,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        attributionControl: false,
        locale: { ...locale, 'Map.Title': label },
      })
    } catch (error) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Chỉ biết máy có WebGL hay không khi khởi tạo.
      setFailure(error)
      return
    }
    map.touchZoomRotate.disableRotation()
    map.keyboard.disableRotation()
    map.addControl(new AttributionControl({ compact: true }), 'bottom-left')
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right')
    map.on('style.load', () => setState((current) => ({ map, styleLoads: (current?.styleLoads ?? 0) + 1 })))
    map.on('error', () => setTilesFailed(true))
    map.on('sourcedata', (event) => event.tile && setTilesFailed(false))
    setState({ map, styleLoads: 0 })
    return () => {
      map.remove()
      setState(null)
    }
  }, [])

  const map = state?.map
  useEffect(() => {
    if (!map) return
    let stale = false
    loadStyle(dark).then(
      (style) => !stale && map.setStyle(style, { diff: false }),
      (error: unknown) => !stale && setFailure(error),
    )
    return () => {
      stale = true
    }
  }, [map, dark])

  useEffect(() => {
    if (!map || !onClick) return
    const click = map.on('click', ({ lngLat }) => onClick({ lat: lngLat.lat, lng: lngLat.lng }))
    return () => click.unsubscribe()
  }, [map, onClick])

  if (failure) throw failure // MapFrame hiện lời thay thế.

  return (
    <div className="absolute inset-0">
      <div ref={container} className="size-full" />
      {tilesFailed && (
        <p
          role="status"
          className="absolute inset-x-14 top-3 mx-auto w-fit rounded-md bg-popover px-3 py-2 text-center text-sm text-popover-foreground shadow-md"
        >
          Một phần nền bản đồ chưa tải được.
        </p>
      )}
      {state && <MapContext value={state}>{children}</MapContext>}
    </div>
  )
}

type PinProps = {
  point: Point
  anchor?: 'bottom' | 'center'
  /** Nổi lên trên các ghim khác. */
  raised?: boolean
  onDragEnd?: (point: Point) => void
  children: ReactNode
}

/** Nội dung React gắn vào một tọa độ. */
export function Pin({ point, anchor = 'bottom', raised = false, onDragEnd, children }: PinProps) {
  const { map } = useMap()
  const { lat, lng } = point
  const [marker] = useState(() => new Marker({ element: document.createElement('div'), anchor }))

  useEffect(() => {
    marker.setLngLat([lng, lat])
  }, [marker, lat, lng])

  useEffect(() => {
    marker.addTo(map)
    // MapLibre gắn nhãn chung cho phần tử; nút bên trong đã có vai trò và nhãn riêng.
    for (const name of ['role', 'aria-label', 'tabindex']) marker.getElement().removeAttribute(name)
    return () => {
      marker.remove()
    }
  }, [map, marker])

  useEffect(() => {
    if (raised) marker.addClassName('z-10')
    else marker.removeClassName('z-10')
  }, [marker, raised])

  useEffect(() => {
    marker.setDraggable(Boolean(onDragEnd))
    if (!onDragEnd) return
    const drag = marker.on('dragend', () => {
      const { lat, lng } = marker.getLngLat()
      onDragEnd({ lat, lng })
    })
    return () => drag.unsubscribe()
  }, [marker, onDragEnd])

  return createPortal(children, marker.getElement())
}
