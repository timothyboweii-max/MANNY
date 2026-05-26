'use client';

import { useEffect, useRef } from 'react';

const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN ?? '';
const CENTER: [number, number] = [-73.9935, 40.7447]; // Chelsea

export default function MapHero() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    // Dynamically load mapbox-gl
    const script = document.createElement('script');
    script.src = 'https://api.mapbox.com/mapbox-gl-js/v3.3.0/mapbox-gl.js';
    script.async = true;
    script.onload = () => initMap();
    document.head.appendChild(script);

    function initMap() {
      const mapboxgl = (window as any).mapboxgl;
      mapboxgl.accessToken = MAPBOX_TOKEN;

      const map = new mapboxgl.Map({
        container: containerRef.current!,
        style: 'mapbox://styles/mapbox/light-v11',
        center: CENTER,
        zoom: 15.2,
        pitch: 54,
        bearing: -10,
        attributionControl: false,
        interactive: false,
      });

      let bearing = -10;
      function rotate() {
        bearing += 0.008;
        map.setBearing(bearing);
        requestAnimationFrame(rotate);
      }

      map.on('load', () => {
        // 3D buildings
        const firstSym = map.getStyle().layers.find((l: any) => l.type === 'symbol');
        const before = firstSym ? firstSym.id : undefined;
        map.addLayer({
          id: 'bldg-3d',
          source: 'composite',
          'source-layer': 'building',
          type: 'fill-extrusion',
          minzoom: 13,
          paint: {
            'fill-extrusion-color': '#c8d3df',
            'fill-extrusion-height': ['coalesce', ['get', 'height'], 12],
            'fill-extrusion-base': ['coalesce', ['get', 'min_height'], 0],
            'fill-extrusion-opacity': 0.5,
          },
        }, before);

        // Pin marker
        try {
          const pw = 24, ph = 36;
          const canvas = document.createElement('canvas');
          canvas.width = pw * 2; canvas.height = ph * 2;
          const ctx = canvas.getContext('2d')!;
          ctx.scale(2, 2);
          const cx = pw / 2, cy = pw / 2 - 0.5, r = pw / 2 - 2.5;
          ctx.shadowColor = 'rgba(0,0,0,0.28)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 2;
          ctx.beginPath();
          ctx.moveTo(cx, ph - 2.5);
          ctx.quadraticCurveTo(cx - r * 0.62, cy + r * 1.3, cx - r, cy);
          ctx.arc(cx, cy, r, Math.PI, 0);
          ctx.quadraticCurveTo(cx + r * 0.62, cy + r * 1.3, cx, ph - 2.5);
          ctx.closePath();
          ctx.fillStyle = '#0071e3'; ctx.fill();
          ctx.shadowColor = 'transparent';
          ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1.8; ctx.stroke();
          ctx.beginPath(); ctx.arc(cx, cy, r * 0.3, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255,255,255,0.88)'; ctx.fill();
          const imgData = ctx.getImageData(0, 0, pw * 2, ph * 2);
          map.addImage('pin', { width: pw * 2, height: ph * 2, data: imgData.data }, { pixelRatio: 2 });
        } catch (_) {}

        map.addSource('dots', {
          type: 'geojson',
          data: {
            type: 'FeatureCollection',
            features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: CENTER }, properties: {} }],
          },
        });
        map.addLayer({
          id: 'dots-layer', source: 'dots', type: 'symbol',
          layout: {
            'icon-image': 'pin',
            'icon-size': ['interpolate', ['linear'], ['zoom'], 12, 0.6, 16, 1.0],
            'icon-anchor': 'bottom', 'icon-allow-overlap': true, 'icon-ignore-placement': true,
          },
        });

        rotate();
      });
    }

    return () => {
      // no cleanup needed — map is non-interactive display only
    };
  }, []);

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative' }}>
      <div ref={containerRef} style={{ position: 'absolute', inset: 0 }} />
    </div>
  );
}
