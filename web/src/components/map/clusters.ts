import Supercluster from 'supercluster'
import type { Point } from './geo'
import { MAX_ZOOM, VIETNAM_BOUNDS } from './style'

export type Located = Point & { id: string }
/** `clusterId` chỉ có khi nhóm gồm nhiều kèo; nhóm một kèo có `key` là id của kèo. */
export type Group = { key: string; point: Point; ids: string[]; clusterId?: number }

export type ClusterIndex = Supercluster<{ id: string }>

export function clusterIndex(places: Located[]): ClusterIndex {
  // Kèo cùng một sân trùng tọa độ nên vẫn gom lại ở mức phóng lớn nhất.
  const index: ClusterIndex = new Supercluster({ radius: 64, maxZoom: MAX_ZOOM })
  return index.load(
    places.map(({ id, lat, lng }) => ({
      type: 'Feature',
      properties: { id },
      geometry: { type: 'Point', coordinates: [lng, lat] },
    })),
  )
}

export function groupsAt(index: ClusterIndex, zoom: number): Group[] {
  return index.getClusters(VIETNAM_BOUNDS, Math.floor(zoom)).map(({ geometry, properties }) => {
    const [lng = 0, lat = 0] = geometry.coordinates
    const point = { lat, lng }
    if (!('cluster_id' in properties)) return { key: properties.id, point, ids: [properties.id] }
    const clusterId = properties.cluster_id
    const ids = index.getLeaves(clusterId, Infinity).map((leaf) => leaf.properties.id)
    return { key: ids.join(), point, ids, clusterId }
  })
}
