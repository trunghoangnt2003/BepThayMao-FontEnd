import { addProtocol, Map, Marker, NavigationControl, type StyleSpecification } from 'maplibre-gl';
import { Protocol } from 'pmtiles';

export interface DeliveryPoint {
  readonly lat: number;
  readonly lng: number;
}
export interface DeliveryMapController {
  readonly center: () => DeliveryPoint;
  readonly locate: (point: DeliveryPoint) => void;
  readonly destroy: () => void;
}

addProtocol('pmtiles', new Protocol().tile);

let stylesheet: Promise<void> | undefined;

/** CSS bản đồ cũng tải theo nhu cầu, tránh chặn ảnh LCP trên thực đơn. */
export function loadMapStyles(): Promise<void> {
  stylesheet ??= new Promise<void>((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = '/map-assets/maplibre-gl.css';
    link.onload = () => {
      resolve();
    };
    link.onerror = () => {
      stylesheet = undefined;
      link.remove();
      reject(new Error('Không tải được CSS bản đồ.'));
    };
    document.head.append(link);
  });
  return stylesheet;
}

/** Tất cả màu lấy từ token; dữ liệu đường, nhãn và glyph cùng origin. Không dùng tile OSM công cộng. */
type MapColor = (name: string) => string;

function labelLayer(
  id: string,
  sourceLayer: string,
  color: MapColor,
): StyleSpecification['layers'][number] {
  return {
    id,
    type: 'symbol',
    source: 'vietnam',
    'source-layer': sourceLayer,
    minzoom: sourceLayer === 'roads' ? 12 : 0,
    layout: {
      'symbol-placement': sourceLayer === 'roads' ? 'line' : 'point',
      'text-field': ['coalesce', ['get', 'name:vi'], ['get', 'name'], ''],
      'text-font': ['Noto Sans Regular'],
      'text-size': 12,
    },
    paint: {
      'text-color': color('--map-ink'),
      'text-halo-color': color('--map-land'),
      'text-halo-width': 2,
    },
  };
}

function mapStyle(): StyleSpecification {
  const tokens = getComputedStyle(document.documentElement);
  const color: MapColor = (name) => tokens.getPropertyValue(name).trim();
  return {
    version: 8,
    glyphs: `${location.origin}/maps/fonts/{fontstack}/{range}.pbf`,
    sources: {
      vietnam: {
        type: 'vector',
        url: `pmtiles://${location.origin}/maps/vietnam.pmtiles`,
        attribution:
          '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
      },
    },
    layers: [
      { id: 'paper', type: 'background', paint: { 'background-color': color('--map-land') } },
      {
        id: 'water',
        type: 'fill',
        source: 'vietnam',
        'source-layer': 'water',
        paint: { 'fill-color': color('--map-water') },
      },
      {
        id: 'roads',
        type: 'line',
        source: 'vietnam',
        'source-layer': 'roads',
        paint: {
          'line-color': color('--map-road'),
          'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.5, 16, 5],
        },
      },
      labelLayer('road-names', 'roads', color),
      labelLayer('places', 'places', color),
    ],
  };
}

export function createDeliveryMap(
  container: HTMLElement,
  position: DeliveryPoint | null,
  onPick: (point: DeliveryPoint) => void,
  onError: () => void,
): DeliveryMapController {
  const map = new Map({
    container,
    style: mapStyle(),
    center: position ? [position.lng, position.lat] : [106.7009, 10.7769],
    zoom: 12,
    maxZoom: 18,
  });
  const marker = new Marker({
    color: getComputedStyle(document.documentElement).getPropertyValue('--map-pin').trim(),
    draggable: true,
  });
  const locate = (point: DeliveryPoint): void => {
    marker.setLngLat([point.lng, point.lat]).addTo(map);
    map.jumpTo({ center: [point.lng, point.lat] });
  };
  const pick = (point: DeliveryPoint): void => {
    locate(point);
    onPick(point);
  };
  map.addControl(new NavigationControl({ showCompass: false }));
  map
    .getCanvas()
    .setAttribute(
      'aria-label',
      'Bản đồ giao hàng. Dùng phím mũi tên để di chuyển, rồi chọn vị trí giữa bản đồ.',
    );
  map.on('click', (event) => {
    const point = event.lngLat.wrap();
    pick({ lat: point.lat, lng: point.lng });
  });
  marker.on('dragend', () => {
    const point = marker.getLngLat().wrap();
    pick({ lat: point.lat, lng: point.lng });
  });
  map.on('error', onError);
  if (position) locate(position);
  return {
    locate,
    center: () => {
      const point = map.getCenter().wrap();
      return { lat: point.lat, lng: point.lng };
    },
    destroy: () => {
      marker.remove();
      map.remove();
    },
  };
}
