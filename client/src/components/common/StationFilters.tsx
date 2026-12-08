import { useState } from 'react';
import { Alert, Button, FormControlLabel, MenuItem, Stack, Switch, TextField } from '@mui/material';
import MyLocationRounded from '@mui/icons-material/MyLocationRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import type { ConnectorType } from '../../api/types';
import type { StationSearch } from '../../api/endpoints';
import { CONNECTORS, connectorLabel } from '../../config/connectors';

export interface StationFilterValue {
  city: string;
  connector: ConnectorType | '';
  availableOnly: boolean;
  near: { lat: number; lng: number; radiusKm: number } | null;
}

export const emptyStationFilters: StationFilterValue = { city: '', connector: '', availableOnly: false, near: null };

export const toSearch = (f: StationFilterValue): StationSearch => ({ ...f });

const RADII = [5, 10, 25, 50, 100];

/**
 * City, connector, "available now" and "near me" filters, shared by the public finder and the Stations page.
 * "Near me" asks the browser for your location, then the server returns stations within the radius, closest first.
 */
export default function StationFilters({
  value,
  onChange,
  cities,
}: {
  value: StationFilterValue;
  onChange: (next: StationFilterValue) => void;
  cities: string[];
}) {
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState('');

  const findNearMe = () => {
    setGeoError('');
    if (!navigator.geolocation) return setGeoError('Your browser cannot share its location.');
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        onChange({ ...value, city: '', near: { lat: pos.coords.latitude, lng: pos.coords.longitude, radiusKm: value.near?.radiusKm ?? 10 } });
      },
      () => {
        setLocating(false);
        setGeoError('Location permission was denied. Allow location access, or pick a city instead.');
      },
      { timeout: 10_000 },
    );
  };

  return (
    <Stack spacing={1.5} sx={{ flex: 1 }}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} useFlexGap sx={{ alignItems: { xs: 'stretch', md: 'center' }, flexWrap: { md: 'wrap' } }}>
        <TextField
          select
          label="City"
          value={cities.includes(value.city) ? value.city : ''}
          onChange={(e) => onChange({ ...value, city: e.target.value, near: e.target.value ? null : value.near })}
          sx={{ minWidth: 180, maxWidth: { md: 220 } }}
        >
          <MenuItem value="">All cities</MenuItem>
          {cities.map((c) => (
            <MenuItem key={c} value={c}>
              {c}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          select
          label="Connector"
          value={value.connector}
          onChange={(e) => onChange({ ...value, connector: e.target.value as ConnectorType | '' })}
          sx={{ minWidth: 180, maxWidth: { md: 220 } }}
        >
          <MenuItem value="">All connectors</MenuItem>
          {CONNECTORS.map((c) => (
            <MenuItem key={c} value={c}>
              {connectorLabel(c)}
            </MenuItem>
          ))}
        </TextField>
        {value.near ? (
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <TextField
              select
              label="Within"
              value={String(value.near.radiusKm)}
              onChange={(e) => onChange({ ...value, near: { ...value.near!, radiusKm: Number(e.target.value) } })}
              sx={{ width: 120 }}
            >
              {RADII.map((r) => (
                <MenuItem key={r} value={String(r)}>
                  {r} km
                </MenuItem>
              ))}
            </TextField>
            <Button size="small" startIcon={<CloseRounded />} onClick={() => onChange({ ...value, near: null })}>
              Clear location
            </Button>
          </Stack>
        ) : (
          <Button variant="outlined" startIcon={<MyLocationRounded />} onClick={findNearMe} disabled={locating}>
            {locating ? 'Finding you…' : 'Near me'}
          </Button>
        )}
        <FormControlLabel
          control={<Switch checked={value.availableOnly} onChange={(e) => onChange({ ...value, availableOnly: e.target.checked })} />}
          label="Available now only"
        />
      </Stack>
      {geoError && (
        <Alert severity="warning" onClose={() => setGeoError('')}>
          {geoError}
        </Alert>
      )}
    </Stack>
  );
}
