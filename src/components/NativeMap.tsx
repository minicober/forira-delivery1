import React, { useEffect, useRef } from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import MapView, { Marker, Region } from 'react-native-maps';

export type MapPoint = { lat: number; lng: number };
type Props = {
  pickup?: MapPoint | null;
  dropoff?: MapPoint | null;
  current?: { latitude: number; longitude: number } | null;
  target?: 'pickup' | 'dropoff';
  onSelect?: (point: MapPoint) => void;
  style?: StyleProp<ViewStyle>;
};

const ALEXANDRIA: Region = {
  latitude: 31.2001,
  longitude: 29.9187,
  latitudeDelta: 0.08,
  longitudeDelta: 0.08,
};

export default function NativeMap({ pickup, dropoff, current, target, onSelect, style }: Props) {
  const map = useRef<MapView>(null);
  useEffect(() => {
    const points = [
      ...(pickup ? [{ latitude: pickup.lat, longitude: pickup.lng }] : []),
      ...(dropoff ? [{ latitude: dropoff.lat, longitude: dropoff.lng }] : []),
      ...(current ? [current] : []),
    ];
    if (points.length > 1) {
      const timer = setTimeout(() => map.current?.fitToCoordinates(points, {
        edgePadding: { top: 72, right: 48, bottom: 280, left: 48 },
        animated: true,
      }), 350);
      return () => clearTimeout(timer);
    }
    const point = points[0];
    if (point) map.current?.animateToRegion({ ...point, latitudeDelta: 0.012, longitudeDelta: 0.012 }, 350);
  }, [pickup?.lat, pickup?.lng, dropoff?.lat, dropoff?.lng, current?.latitude, current?.longitude]);

  return (
    <MapView
      ref={map}
      style={style}
      initialRegion={ALEXANDRIA}
      onPress={onSelect ? event => onSelect({
        lat: event.nativeEvent.coordinate.latitude,
        lng: event.nativeEvent.coordinate.longitude,
      }) : undefined}
      showsUserLocation
      showsMyLocationButton
      toolbarEnabled
      loadingEnabled
      moveOnMarkerPress={false}
    >
      {pickup && <Marker coordinate={{ latitude: pickup.lat, longitude: pickup.lng }} title="نقطة الاستلام" pinColor="#16A36A" />}
      {dropoff && <Marker coordinate={{ latitude: dropoff.lat, longitude: dropoff.lng }} title="نقطة التسليم" pinColor="#F0783C" />}
      {current && <Marker coordinate={current} title="موقع الكابتن" pinColor="#2459D3" />}
    </MapView>
  );
}
