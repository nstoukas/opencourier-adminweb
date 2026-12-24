"use client";

import { useEffect, useRef } from "react";
import { MapContainer, FeatureGroup, useMap } from "react-leaflet";
import { useTranslation } from "react-i18next";
import { useFormat } from "@/i18n/useFormat";
import { CoopTileLayer } from "@/components/map/CoopTileLayer";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "@geoman-io/leaflet-geoman-free";
import "@geoman-io/leaflet-geoman-free/dist/leaflet-geoman.css";

// --- FIX: Leaflet Icons in Next.js ---
// Leaflet's default icon paths break in Next.js/Webpack. This fixes it.
const iconFix = () => {
  // `_getIconUrl` is Leaflet's private cache of the icon path and is absent from its type
  // definitions, so the property has to be named in a cast to be deleted. This replaces a
  // `@ts-ignore`, which would have hidden any *other* error on this line as well.
  delete (L.Icon.Default.prototype as { _getIconUrl?: unknown })._getIconUrl;
  L.Icon.Default.mergeOptions({
    iconRetinaUrl:
      "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png",
    iconUrl:
      "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png",
    shadowUrl:
      "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png",
  });
};

const circleToPolygon = (circle: L.Circle, points = 32) => {
  const center = circle.getLatLng();
  const radius = circle.getRadius(); // in meters
  const coords: [number, number][] = [];

  for (let i = 0; i <= points; i++) {
    const angle = (i / points) * 2 * Math.PI; // radians
    const dx = radius * Math.cos(angle);
    const dy = radius * Math.sin(angle);

    // Approximate meters → lat/lng
    const deltaLat = (dy / 6378137) * (180 / Math.PI); // Earth radius in meters
    const deltaLng =
      ((dx / 6378137) * (180 / Math.PI)) /
      Math.cos((center.lat * Math.PI) / 180);

    coords.push([center.lng + deltaLng, center.lat + deltaLat]);
  }

  return {
    type: "Feature",
    geometry: { type: "Polygon", coordinates: [coords] },
    properties: {},
  };
};

// --- CONTROLS: Geoman Implementation ---
const GeomanControls = ({
  onUpdate,
  featureGroupRef,
  initialGeoJSON,
  readOnly,
  fitPadding,
}: {
  onUpdate: (geojson: any) => void;
  featureGroupRef: React.RefObject<L.FeatureGroup>;
  initialGeoJSON?: any;
  readOnly?: boolean;
  fitPadding?: [number, number];
}) => {
  const map = useMap();
  const { t } = useTranslation();
  const { language } = useFormat();
  const isMounted = useRef(false);
  const lastLoadedDataRef = useRef<string | null>(null);

  const updateAllLayers = () => {
    const layers = featureGroupRef.current?.getLayers() ?? [];
    const geojson = layers.map((l: any) => {
      if (l instanceof L.Circle) return circleToPolygon(l);
      else return l.toGeoJSON(); // Polygon/Rectangle
    });
    onUpdate(geojson.length > 0 ? geojson : null);
  };

  // Load initial GeoJSON data
  useEffect(() => {
    if (!initialGeoJSON || !featureGroupRef.current) return;

    // Check if this is the same data we already loaded
    const dataString = JSON.stringify(initialGeoJSON);
    if (lastLoadedDataRef.current === dataString) return;
    lastLoadedDataRef.current = dataString;

    console.log("Loading initial GeoJSON:", initialGeoJSON);

    try {
      // Clear existing layers
      featureGroupRef.current.clearLayers();

      // Convert initial data to Leaflet layers and add to feature group
      const geoJsonLayer = L.geoJSON(initialGeoJSON);
      geoJsonLayer.eachLayer((layer: any) => {
        featureGroupRef.current?.addLayer(layer);

        // Set up event listeners for editing (but don't enable edit mode yet)
        if (layer.pm) {
          layer.on("pm:edit", updateAllLayers);
          layer.on("pm:remove", updateAllLayers);
        }
      });

      // Fit bounds without animation to avoid timing issues. No null check on
      // featureGroupRef.current: the effect already returned above if it was null, and
      // nothing between here and there can clear it.
      const bounds = featureGroupRef.current.getBounds();
      if (bounds.isValid()) {
        map.fitBounds(bounds, {
          padding: fitPadding ?? [50, 50],
          animate: false,
        });
      }
    } catch (error) {
      console.error("Error loading initial GeoJSON:", error);
    }
  }, [initialGeoJSON, featureGroupRef, map]);

  // Row 389: the drawing tools in the reader's language. Geoman has Greek and English of its own; these five names are
  // clearer than its own. The third argument is needed: Geoman lays our names over that language's set, and its
  // default is English, so without it the Greek tools would read in English.
  useEffect(() => {
    if (readOnly) return;
    map.pm.setLang(
      language,
      {
        buttonTitles: {
          editButton: t("components.map.draw.edit"),
          dragButton: t("components.map.draw.move"),
          cutButton: t("components.map.draw.cut"),
          deleteButton: t("components.map.draw.remove"),
          rotateButton: t("components.map.draw.turn"),
        },
      },
      language,
    );
  }, [map, language, t, readOnly]);

  useEffect(() => {
    if (isMounted.current) return;
    isMounted.current = true;

    if (readOnly) return; // Skip controls in read-only mode

    // Initialize Geoman. No suppression needed: the plugin ships a `declare module 'leaflet'`
    // that adds `pm` to L.Map, and the side-effect import above is what loads it.
    map.pm.addControls({
      position: "topleft",
      drawCircle: true,
      drawCircleMarker: false,
      drawMarker: false,
      drawPolyline: false,
      drawRectangle: true,
      drawPolygon: true,
      drawText: false,
      editMode: true,
      dragMode: true,
      removalMode: true,
    });

    // When a new layer is created
    map.on("pm:create", (e: any) => {
      const layer = e.layer;
      featureGroupRef.current?.addLayer(layer);

      // Listen for edits on this layer
      layer.on("pm:edit", updateAllLayers);
      layer.on("pm:remove", updateAllLayers);

      updateAllLayers();
    });

    // Global removal/edit in case user removes layers via toolbar
    map.on("pm:remove", (e: any) => {
      const layer = e.layer;
      featureGroupRef.current?.removeLayer(layer);
      updateAllLayers();
    });

    return () => {
      map.pm.removeControls();
      map.off("pm:create");
      map.off("pm:remove");
    };
  }, [map, onUpdate, featureGroupRef, readOnly]);

  return null;
};

// --- MAIN COMPONENT ---
interface MapProps {
  onUpdate: (geojson: any) => void;
  initialGeoJSON?: any;
  readOnly?: boolean;
  height?: string;
  width?: string;
  fitPadding?: [number, number];
}

export default function Map({
  onUpdate,
  initialGeoJSON,
  readOnly,
  height = "h-[400px]",
  width = "w-full",
  fitPadding,
}: MapProps) {
  useEffect(() => {
    iconFix();
  }, []);

  const featureGroupRef = useRef<L.FeatureGroup>(null);
  const { t } = useTranslation();

  return (
    <div className={`${width} space-y-1`}>
      <div
        className={`${height} w-full rounded-lg overflow-hidden border relative z-0`}
      >
        <MapContainer
          // Volos until the co-op's map knows its area; then the area's centre when no region is drawn (spec 0077, AC-4).
          center={[39.3622, 22.9425]}
          zoom={14}
          style={{ height: "100%", width: "100%" }}
        >
          {/* The co-op's own map, held inside the area this instance serves (spec 0077). */}
          <CoopTileLayer holdInsideArea startAtAreaCentre={!initialGeoJSON} />

          <FeatureGroup ref={featureGroupRef} />
          <GeomanControls
            onUpdate={onUpdate}
            featureGroupRef={featureGroupRef}
            initialGeoJSON={initialGeoJSON}
            readOnly={readOnly}
            fitPadding={fitPadding}
          />
        </MapContainer>
      </div>
      {/* Why the map stops at the edge (spec 0077, AC-4): a wider area means widening the box on the server. */}
      <p className="text-sm text-muted-foreground">{t("components.map.regionHelp")}</p>
    </div>
  );
}
