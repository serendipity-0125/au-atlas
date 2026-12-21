import { useEffect, useRef, useState } from 'react';
import maplibregl, { type GeoJSONSource, type StyleSpecification } from 'maplibre-gl';
import type { GoldMine, MapMode, ProjectionMode, ThematicLayer } from '../types/mine';
import {
  getCostTier,
  getCostTierColor,
  getRiskColor,
  getMineStatusColor,
  isFlagshipMine,
  getSegmentColor,
} from '../data/goldMines';
import { buildBeltsGeoJSON } from '../data/metallogenicBelts';
import { DISRUPTION_MAP_BY_MINE } from '../data/supplyDisruptions';
import { detectWebGLSupport, MapFallbackNotice } from './MapErrorBoundary';

export interface SavedMapCamera {
  center: [number, number];
  zoom: number;
  pitch: number;
  bearing: number;
}

interface MineMapProps {
  mines: GoldMine[];
  selectedMine: GoldMine | null;
  mapMode: MapMode;
  thematicLayer: ThematicLayer;
  showBelts: boolean;
  projection: ProjectionMode;
  initialCamera?: SavedMapCamera | null;
  onCameraSave?: (camera: SavedMapCamera) => void;
  onOpenValuation?: () => void;
  flyToRequest: {
    center: [number, number];
    zoom: number;
    pitch?: number;
    bearing?: number;
    nonce: number;
  } | null;
  onSelectMine: (mine: GoldMine) => void;
}

function buildStyle(mode: MapMode): StyleSpecification {
  if (mode === 'satellite') {
    return {
      version: 8,
      sources: {
        // Guaranteed global mosaic fallback (z0–z13) so direct flyTo or missing high-zoom tiles never leave holes
        esriSatelliteFallback: {
          type: 'raster',
          tiles: [
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?blankTile=false',
          ],
          tileSize: 256,
          maxzoom: 13,
        },
        // Primary high-res imagery capped at z17 (remote mines return grey placeholder at z18+ without blankTile=false)
        esriSatellite: {
          type: 'raster',
          tiles: [
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?blankTile=false',
          ],
          tileSize: 256,
          maxzoom: 17,
          attribution: 'Esri, Maxar, Earthstar Geographics',
        },
        esriBoundaries: {
          type: 'raster',
          tiles: [
            'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}?blankTile=false',
          ],
          tileSize: 256,
          maxzoom: 16,
          attribution: 'Esri',
        },
      },
      layers: [
        {
          id: 'satellite-fallback',
          type: 'raster',
          source: 'esriSatelliteFallback',
          paint: {
            'raster-saturation': -0.15,
            'raster-contrast': 0.04,
          },
        },
        {
          id: 'satellite-base',
          type: 'raster',
          source: 'esriSatellite',
          paint: {
            'raster-saturation': -0.15,
            'raster-contrast': 0.04,
          },
        },
        {
          id: 'satellite-labels',
          type: 'raster',
          source: 'esriBoundaries',
          paint: {
            'raster-opacity': 0.78,
          },
        },
      ],
    };
  }

  return {
    version: 8,
    sources: {
      // World_Terrain_Base covers z0–z9 globally (z10+ returns placeholder outside North America/Europe)
      esriTerrain: {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Terrain_Base/MapServer/tile/{z}/{y}/{x}?blankTile=false',
        ],
        tileSize: 256,
        maxzoom: 9,
        attribution: 'Esri, USGS, NOAA',
      },
      // High-zoom topographic detail (z9–z13) desaturated to match the Warm Ivory editorial palette
      esriTopoDetail: {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}?blankTile=false',
        ],
        tileSize: 256,
        minzoom: 9,
        maxzoom: 13,
      },
      esriRefOverlay: {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Reference_Overlay/MapServer/tile/{z}/{y}/{x}?blankTile=false',
        ],
        tileSize: 256,
        maxzoom: 9,
        attribution: 'Esri',
      },
    },
    layers: [
      {
        id: 'terrain-base',
        type: 'raster',
        source: 'esriTerrain',
        paint: {
          'raster-saturation': -0.68,
          'raster-brightness-min': 0.08,
          'raster-contrast': 0.06,
        },
      },
      {
        id: 'terrain-topo-detail',
        type: 'raster',
        source: 'esriTopoDetail',
        minzoom: 9,
        paint: {
          'raster-saturation': -0.75,
          'raster-brightness-min': 0.08,
          'raster-contrast': 0.05,
        },
      },
      {
        id: 'terrain-labels',
        type: 'raster',
        source: 'esriRefOverlay',
        maxzoom: 9.5,
        paint: {
          'raster-opacity': 0.72,
        },
      },
    ],
  };
}

function getMineLayerColor(mine: GoldMine, layer: ThematicLayer): string {
  if (layer === 'status') return getMineStatusColor(mine.status);
  if (layer === 'risk') return getRiskColor(mine.jurisdictionRisk);
  if (layer === 'segment') return getSegmentColor(mine.marketSegment);
  if (layer === 'disruption') {
    const shock = DISRUPTION_MAP_BY_MINE[mine.id];
    if (!shock) return '#9E998E';
    return shock.annualDeltaTonnes >= 0 ? '#2F6655' : '#8F3A2F';
  }
  return getCostTierColor(getCostTier(mine.aiscUsdPerOz));
}

function buildMinesGeoJSON(
  mines: GoldMine[],
  selectedId: string | null,
  thematicLayer: ThematicLayer
): GeoJSON.FeatureCollection<GeoJSON.Point> {
  return {
    type: 'FeatureCollection',
    features: mines.map((mine) => ({
      type: 'Feature',
      id: mine.id,
      geometry: {
        type: 'Point',
        coordinates: mine.coordinates,
      },
      properties: {
        id: mine.id,
        nameCn: mine.nameCn,
        countryCn: mine.countryCn,
        companyGroup: mine.groupOnly ? `${mine.companyGroup}（集团/托管）` : mine.companyGroup,
        ticker: mine.ticker,
        outputTonnes: mine.outputTonnes ?? 0,
        hasOutput: mine.outputTonnes !== null && mine.outputTonnes > 0 ? 1 : 0,
        reservesTonnes: mine.reservesTonnes ?? -1,
        aiscUsdPerOz: mine.aiscUsdPerOz ?? -1,
        status: mine.status,
        isFlagship: isFlagshipMine(mine) ? 1 : 0,
        jurisdictionRisk: mine.jurisdictionRisk,
        color: getMineLayerColor(mine, thematicLayer),
        selected: mine.id === selectedId ? 1 : 0,
      },
    })),
  };
}

export function MineMap({
  mines,
  selectedMine,
  mapMode,
  thematicLayer,
  showBelts,
  projection,
  initialCamera = null,
  onCameraSave,
  onOpenValuation,
  flyToRequest,
  onSelectMine,
}: MineMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const popupRef = useRef<maplibregl.Popup | null>(null);
  const minesRef = useRef<GoldMine[]>(mines);
  const selectedIdRef = useRef<string | null>(selectedMine?.id ?? null);
  const thematicLayerRef = useRef<ThematicLayer>(thematicLayer);
  const showBeltsRef = useRef<boolean>(showBelts);
  const onSelectMineRef = useRef(onSelectMine);
  const onCameraSaveRef = useRef(onCameraSave);
  const modeRef = useRef<MapMode>(mapMode);
  const projectionRef = useRef<ProjectionMode>(projection);

  const [cursorCoords, setCursorCoords] = useState<{ lat: number; lng: number } | null>(
    null
  );
  const [zoomLevel, setZoomLevel] = useState<number>(initialCamera?.zoom ?? 1.65);
  const [mapFatalError, setMapFatalError] = useState<string | null>(null);
  const [tileDegraded, setTileDegraded] = useState<boolean>(false);
  const [retryNonce, setRetryNonce] = useState<number>(0);

  minesRef.current = mines;
  selectedIdRef.current = selectedMine?.id ?? null;
  thematicLayerRef.current = thematicLayer;
  showBeltsRef.current = showBelts;
  onSelectMineRef.current = onSelectMine;
  onCameraSaveRef.current = onCameraSave;
  projectionRef.current = projection;

  const attachOverlays = (map: maplibregl.Map) => {
    // 1. Metallogenic Belts Polygon Layer (underneath mine markers)
    if (!map.getSource('belts')) {
      map.addSource('belts', {
        type: 'geojson',
        data: buildBeltsGeoJSON(),
      });

      map.addLayer({
        id: 'belts-fill',
        type: 'fill',
        source: 'belts',
        layout: {
          visibility: showBeltsRef.current ? 'visible' : 'none',
        },
        paint: {
          'fill-color': '#9A742B',
          'fill-opacity': 0.1,
        },
      });

      map.addLayer({
        id: 'belts-outline',
        type: 'line',
        source: 'belts',
        layout: {
          visibility: showBeltsRef.current ? 'visible' : 'none',
        },
        paint: {
          'line-color': '#9A742B',
          'line-width': 1.2,
          'line-dasharray': [3, 2],
          'line-opacity': 0.85,
        },
      });
    }

    // 2. Mine Point Layers
    const geojson = buildMinesGeoJSON(
      minesRef.current,
      selectedIdRef.current,
      thematicLayerRef.current
    );

    if (map.getSource('mines')) {
      (map.getSource('mines') as GeoJSONSource).setData(geojson);
      return;
    }

    map.addSource('mines', {
      type: 'geojson',
      data: geojson,
    });

    const radius: maplibregl.ExpressionSpecification = [
      'interpolate', ['linear'], ['get', 'outputTonnes'],
      0, 3.4, 1, 4.4, 10, 7.2, 30, 11.5, 85, 16.5,
    ];

    map.addLayer({
      id: 'mines-selected-ring',
      type: 'circle',
      source: 'mines',
      filter: ['==', ['get', 'selected'], 1],
      paint: {
        'circle-radius': ['+', radius, 4],
        'circle-color': 'rgba(0,0,0,0)',
        'circle-stroke-color': '#1A1A18',
        'circle-stroke-width': 1.8,
      },
    });

    map.addLayer({
      id: 'mines-circle',
      type: 'circle',
      source: 'mines',
      paint: {
        'circle-radius': radius,
        // Hollow circle for mines without disclosed output (M4.4)
        'circle-color': [
          'case',
          ['==', ['get', 'hasOutput'], 1],
          ['get', 'color'],
          '#fcfbf8',
        ],
        'circle-opacity': ['case', ['==', ['get', 'hasOutput'], 1], 0.9, 0.85],
        'circle-stroke-color': [
          'case',
          ['==', ['get', 'hasOutput'], 1],
          '#FBF9F4',
          ['get', 'color'],
        ],
        'circle-stroke-width': ['case', ['==', ['get', 'selected'], 1], 2.4, 1.5],
      },
    });
  };

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const glCheck = detectWebGLSupport();
    if (!glCheck.supported) {
      setMapFatalError(glCheck.reason ?? 'WebGL 不可用');
      return;
    }

    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: containerRef.current,
        style: buildStyle(mapMode),
        center: initialCamera?.center ?? [22, 18],
        zoom: initialCamera?.zoom ?? 1.65,
        pitch: initialCamera?.pitch ?? 0,
        bearing: initialCamera?.bearing ?? 0,
        minZoom: 1.1,
        maxZoom: 18,
        attributionControl: false,
      });
    } catch (err) {
      setMapFatalError(
        err instanceof Error ? err.message : '地图引擎初始化失败'
      );
      return;
    }

    setMapFatalError(null);
    setTileDegraded(false);

    map.addControl(
      new maplibregl.ScaleControl({ maxWidth: 110, unit: 'metric' }),
      'bottom-right'
    );
    map.addControl(
      new maplibregl.NavigationControl({ showCompass: true, visualizePitch: true }),
      'bottom-right'
    );
    map.addControl(
      new maplibregl.AttributionControl({ compact: false }),
      'bottom-right'
    );

    const popup = new maplibregl.Popup({
      closeButton: false,
      closeOnClick: false,
      offset: 12,
    });
    popupRef.current = popup;

    const handleStyleLoad = () => {
      try {
        map.setProjection({ type: projectionRef.current });
      } catch {
        // ignore unsupported projection on fallback drivers
      }
      attachOverlays(map);
    };

    const handleMapError = (e: { error?: { message?: string; status?: number }; sourceId?: string }) => {
      const msg = e?.error?.message ?? '';
      // Individual raster tile failures must NOT crash or blank the map (M4.4)
      if (e?.sourceId || /tile|fetch|network|404|failed to load/i.test(msg)) {
        setTileDegraded(true);
        return;
      }
      if (/webgl|context|shader/i.test(msg)) {
        setMapFatalError(msg || 'WebGL 渲染上下文异常');
      }
    };

    const canvas = map.getCanvas();
    const handleContextLost = (ev: Event) => {
      ev.preventDefault();
      setMapFatalError('WebGL 上下文已丢失，请点击重试恢复地图画布');
    };
    const handleContextRestored = () => {
      setMapFatalError(null);
    };

    canvas.addEventListener('webglcontextlost', handleContextLost, false);
    canvas.addEventListener('webglcontextrestored', handleContextRestored, false);

    map.on('style.load', handleStyleLoad);
    map.on('error', handleMapError);

    map.on('mousemove', (e) => {
      setCursorCoords({ lat: e.lngLat.lat, lng: e.lngLat.lng });
    });

    map.on('zoom', () => {
      setZoomLevel(map.getZoom());
    });

    // Belt click inspection
    map.on('click', 'belts-fill', (e) => {
      // Do not override mine click if a mine circle is right under cursor
      const mineHits = map.queryRenderedFeatures(e.point, { layers: ['mines-circle'] });
      if (mineHits.length > 0) return;

      const feature = e.features?.[0];
      if (!feature) return;
      const p = feature.properties;

      new maplibregl.Popup({ closeButton: true, closeOnClick: true, maxWidth: '280px' })
        .setLngLat(e.lngLat)
        .setHTML(
          `<div style="font-family:'Inter','Noto Sans SC',sans-serif;">
            <div style="font-family:'JetBrains Mono',monospace;font-size:9.5px;font-weight:700;color:#9A742B;letter-spacing:0.05em;">METALLOGENIC PROVINCE</div>
            <div style="font-weight:700;font-size:12.5px;color:#1A1A18;margin-top:2px;">${p.nameCn}</div>
            <div style="font-size:10px;color:#7C786E;margin-bottom:5px;">${p.geologicalAge}</div>
            <div style="font-size:10.5px;color:#2F6655;font-weight:600;margin-bottom:4px;">类型：${p.depositStyle}</div>
            <div style="font-size:10.5px;line-height:1.45;color:#4D4B45;border-top:1px solid #DED7C9;padding-top:5px;">${p.summary}</div>
          </div>`
        )
        .addTo(map);
    });

    map.on('mouseenter', 'mines-circle', (e) => {
      map.getCanvas().style.cursor = 'pointer';
      const feature = e.features?.[0];
      if (!feature || feature.geometry.type !== 'Point') return;
      const props = feature.properties;
      const coords = feature.geometry.coordinates as [number, number];

      popup
        .setLngLat(coords)
        .setHTML(
          `<div style="min-width:190px;font-family:'Inter','Noto Sans SC',sans-serif;">
            <div style="display:flex;align-items:baseline;justify-content:space-between;gap:10px;">
              <span style="font-weight:700;font-size:12.5px;color:#1A1A18;">${props.nameCn}</span>
              <span style="font-size:10.5px;color:#7C786E;">${props.countryCn}</span>
            </div>
            <div style="font-size:10.5px;color:#4D4B45;margin:2px 0 6px;">${props.companyGroup} · ${props.status} · ${props.isFlagship === 1 ? '主力' : '非主力'}<br/><span style="font-family:'JetBrains Mono',monospace;font-size:9.5px;">${props.ticker}</span></div>
            <div style="display:flex;justify-content:space-between;gap:10px;font-family:'JetBrains Mono',monospace;font-size:10.5px;font-weight:600;border-top:1px solid #DED7C9;padding-top:5px;">
              <span style="color:#1A1A18;">年产 ${props.outputTonnes > 0 ? Number(props.outputTonnes).toFixed(props.outputTonnes < 0.1 ? 2 : 1) + 't' : '—'}</span>
              <span style="color:#4D4B45;">储量 ${props.reservesTonnes >= 0 ? props.reservesTonnes + 't' : '—'}</span>
              <span style="color:${props.color};">AISC ${props.aiscUsdPerOz > 0 ? '$' + props.aiscUsdPerOz : '未披露'}</span>
            </div>
          </div>`
        )
        .addTo(map);
    });

    map.on('mouseleave', 'mines-circle', () => {
      map.getCanvas().style.cursor = '';
      popup.remove();
    });

    map.on('click', 'mines-circle', (e) => {
      const feature = e.features?.[0];
      const id = feature?.properties?.id;
      if (!id) return;
      const found = minesRef.current.find((m) => m.id === id);
      if (found) {
        onSelectMineRef.current(found);
      }
    });

    mapRef.current = map;

    return () => {
      try {
        const c = map.getCenter();
        onCameraSaveRef.current?.({
          center: [c.lng, c.lat],
          zoom: map.getZoom(),
          pitch: map.getPitch(),
          bearing: map.getBearing(),
        });
      } catch {
        // ignore if already destroyed
      }
      canvas.removeEventListener('webglcontextlost', handleContextLost, false);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored, false);
      popup.remove();
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retryNonce]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    // A pending tile or a previous setData can temporarily make isStyleLoaded false.
    // style.load attaches the latest refs if the source does not yet exist.
    popupRef.current?.remove();
    const source = map.getSource('mines') as GeoJSONSource | undefined;
    if (source) {
      source.setData(buildMinesGeoJSON(mines, selectedMine?.id ?? null, thematicLayer));
    }
  }, [mines, selectedMine, thematicLayer]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    const vis = showBelts ? 'visible' : 'none';
    if (map.getLayer('belts-fill')) {
      map.setLayoutProperty('belts-fill', 'visibility', vis);
    }
    if (map.getLayer('belts-outline')) {
      map.setLayoutProperty('belts-outline', 'visibility', vis);
    }
  }, [showBelts]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || modeRef.current === mapMode) return;
    modeRef.current = mapMode;
    map.setStyle(buildStyle(mapMode));
  }, [mapMode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    try {
      map.setProjection({ type: projection });
    } catch {
      // ignore
    }
  }, [projection]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !flyToRequest) return;
    map.flyTo({
      center: flyToRequest.center,
      zoom: flyToRequest.zoom,
      pitch: flyToRequest.pitch ?? 0,
      bearing: flyToRequest.bearing ?? 0,
      duration: 1350,
      essential: true,
    });
  }, [flyToRequest]);

  if (mapFatalError) {
    return (
      <MapFallbackNotice
        detail={mapFatalError}
        onRetry={() => {
          setMapFatalError(null);
          setRetryNonce((n) => n + 1);
        }}
        onOpenValuation={onOpenValuation}
      />
    );
  }

  return (
    <div
      className={`relative h-full w-full ${
        mapMode === 'terrain' ? 'bg-[#E6E0D3]' : 'bg-[#1A1A18]'
      }`}
    >
      <div ref={containerRef} className="h-full w-full" />

      {tileDegraded && (
        <div
          role="status"
          className="absolute top-3 left-1/2 z-10 -translate-x-1/2 border border-[#aa663d] bg-[#efe8dc]/95 px-3 py-1 text-[11px] text-[#76402e]"
        >
          部分外部底图瓦片加载受限，矿山点位与列表仍可正常查阅。
        </div>
      )}

      {/* Cartographic North Arrow + Coordinate / Zoom Readout */}
      <div className="pointer-events-none absolute top-[60px] right-3 z-10 hidden flex-col items-end gap-1.5 sm:flex">
        <div className="flex items-center gap-2 border border-[var(--border-strong)] bg-[var(--bg-surface)]/92 px-2 py-1 font-mono-num text-[9.5px] text-[var(--ink-secondary)]">
          <svg
            width="12"
            height="14"
            viewBox="0 0 12 14"
            fill="none"
            aria-hidden="true"
          >
            <path d="M6 1L10 12L6 9.5L2 12L6 1Z" fill="#1A1A18" />
          </svg>
          <span>N · WGS84</span>
          <span className="text-[var(--border-strong)]">|</span>
          <span>Z{zoomLevel.toFixed(1)}</span>
          {cursorCoords && (
            <>
              <span className="text-[var(--border-strong)]">|</span>
              <span>
                {Math.abs(cursorCoords.lat).toFixed(2)}°
                {cursorCoords.lat >= 0 ? 'N' : 'S'},{' '}
                {Math.abs(cursorCoords.lng).toFixed(2)}°
                {cursorCoords.lng >= 0 ? 'E' : 'W'}
              </span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
