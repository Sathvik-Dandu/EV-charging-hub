import { useForm } from 'react-hook-form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Grid, InputAdornment, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { chargerApi, stationApi } from '../../api/endpoints';
import { errorMessage } from '../../api/client';
import { CONNECTOR_SPECS, CONNECTORS, connectorLabel } from '../../config/connectors';
import { PEAK_LABEL, priceFor } from '../../utils/prices';
import { useNotify } from '../common/Notifier';
import type { ConnectorType, Station } from '../../api/types';
import { TechnicalFields, technicalDefaults, technicalPayload } from './StationVerification';

// These forms have no browser-side validation: the API checks every field and its message is shown at the top.
const rupee = { input: { startAdornment: <InputAdornment position="start">₹</InputAdornment> } };
const num = (value: string) => (value.trim() === '' ? undefined : Number(value));

const stationDefaults = { code: '', name: '', address: '', city: '', latitude: '', longitude: '', opensAt: '00:00', closesAt: '23:59', ...technicalDefaults };

export function AddStationDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const notify = useNotify();
  const queryClient = useQueryClient();
  const { register, handleSubmit, reset, watch } = useForm({ defaultValues: stationDefaults });

  const mutation = useMutation({
    mutationFn: (v: typeof stationDefaults) =>
      stationApi.create({
        code: v.code, name: v.name, address: v.address, city: v.city, opensAt: v.opensAt, closesAt: v.closesAt,
        latitude: num(v.latitude), longitude: num(v.longitude), ...technicalPayload(v),
      }),
    onSuccess: (s) => {
      notify(`Station ${s.code} saved for review. Add chargers and upload the 4 PDF documents under “Verification”.`, 'info');
      queryClient.invalidateQueries({ queryKey: ['stations'] });
      reset();
      onClose();
    },
  });

  const field = (name: keyof typeof stationDefaults, labelText: string, extra = {}) => <TextField label={labelText} {...register(name)} {...extra} />;

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>Add station</DialogTitle>
      <Box component="form" onSubmit={handleSubmit((v) => mutation.mutate(v))} noValidate>
        <DialogContent dividers>
          {mutation.isError && <Alert severity="error" sx={{ mb: 2 }}>{errorMessage(mutation.error)}</Alert>}
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, sm: 4 }}>{field('code', 'Station ID', { placeholder: 'BLR-005' })}</Grid>
            <Grid size={{ xs: 12, sm: 8 }}>{field('name', 'Station name')}</Grid>
            <Grid size={12}>{field('address', 'Address')}</Grid>
            <Grid size={{ xs: 12, sm: 4 }}>{field('city', 'City')}</Grid>
            <Grid size={{ xs: 6, sm: 4 }}>{field('latitude', 'Latitude')}</Grid>
            <Grid size={{ xs: 6, sm: 4 }}>{field('longitude', 'Longitude')}</Grid>
            <Grid size={6}>{field('opensAt', 'Opens at', { type: 'time', slotProps: { inputLabel: { shrink: true } } })}</Grid>
            <Grid size={6}>{field('closesAt', 'Closes at', { type: 'time', slotProps: { inputLabel: { shrink: true } } })}</Grid>
          </Grid>
          <Stack spacing={1.5} sx={{ mt: 2 }}>
            <TechnicalFields register={register} watch={watch} />
          </Stack>
          <Alert severity="info" sx={{ mt: 2 }}>
            New stations are checked by an admin or manager before drivers can see them. After saving, add chargers (with prices) and upload
            the 4 PDF documents under “Verification”: identity &amp; business proof, charger data sheet, electrical &amp; safety readiness, commissioning records.
          </Alert>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={mutation.isPending}>
            {mutation.isPending ? 'Saving…' : 'Save station'}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

export function AddChargerDialog({ station, onClose }: { station: Station | null; onClose: () => void }) {
  const notify = useNotify();
  const queryClient = useQueryClient();
  const { register, handleSubmit, reset, watch } = useForm({
    defaultValues: { code: '', connectorType: 'CCS2' as ConnectorType, powerKw: '60', pricePerKwh: '', peakPricePerKwh: '' },
  });
  const type = watch('connectorType');
  const existing = station ? priceFor(station, type) : undefined;

  const mutation = useMutation({
    mutationFn: (v: { code: string; connectorType: ConnectorType; powerKw: string; pricePerKwh: string; peakPricePerKwh: string }) =>
      chargerApi.create({
        code: v.code,
        connectorType: v.connectorType,
        powerKw: num(v.powerKw),
        stationId: station!.id,
        ...(!existing && { pricePerKwh: num(v.pricePerKwh), peakPricePerKwh: num(v.peakPricePerKwh) }),
      }),
    onSuccess: (c) => {
      notify(`Charger ${c.code} registered`);
      queryClient.invalidateQueries({ queryKey: ['stations'] });
      queryClient.invalidateQueries({ queryKey: ['chargers'] });
      reset();
      onClose();
    },
  });

  return (
    <Dialog open={!!station} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>Add charger to {station?.code}</DialogTitle>
      <Box component="form" onSubmit={handleSubmit((v) => mutation.mutate(v))} noValidate>
        <DialogContent dividers>
          <Stack spacing={2}>
            {mutation.isError && <Alert severity="error">{errorMessage(mutation.error)}</Alert>}
            <TextField label="Charger ID" placeholder={`${station?.code}-C${(station?.chargers.length ?? 0) + 1}`} {...register('code')} />
            <TextField select label="Charging type" {...register('connectorType')} value={type} helperText={CONNECTOR_SPECS[type]?.note}>
              {CONNECTORS.map((c) => (
                <MenuItem key={c} value={c}>
                  {connectorLabel(c)}
                </MenuItem>
              ))}
            </TextField>
            <TextField label="Power rating (kW)" {...register('powerKw')} />
            {existing ? (
              <Alert severity="info">
                {connectorLabel(type)} price at this station: ₹{existing.pricePerKwh}/kWh normal, ₹{existing.peakPricePerKwh}/kWh peak ({PEAK_LABEL}). Change it with “Prices”.
              </Alert>
            ) : (
              <>
                <TextField label={`Normal price per kWh for ${connectorLabel(type)}`} {...register('pricePerKwh')} helperText="Used for every charger of this type at this station" slotProps={rupee} />
                <TextField label="Peak price per kWh" {...register('peakPricePerKwh')} helperText={`Charged for energy used ${PEAK_LABEL}. At least the normal price`} slotProps={rupee} />
              </>
            )}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={mutation.isPending}>
            {mutation.isPending ? 'Saving…' : 'Save charger'}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

export function PricesDialog({ station, onClose }: { station: Station; onClose: () => void }) {
  const notify = useNotify();
  const queryClient = useQueryClient();
  const typesInUse = new Set(station.chargers.map((c) => c.connectorType));
  const prices = Object.fromEntries(
    CONNECTORS.map((t) => [t, { normal: String(priceFor(station, t)?.pricePerKwh ?? ''), peak: String(priceFor(station, t)?.peakPricePerKwh ?? '') }]),
  ) as Record<ConnectorType, { normal: string; peak: string }>;
  const { register, handleSubmit } = useForm({ defaultValues: { prices } });

  const mutation = useMutation({
    mutationFn: (v: { prices: Record<ConnectorType, { normal: string; peak: string }> }) =>
      stationApi.setPrices(station.id, {
        prices: CONNECTORS.filter((t) => v.prices[t].normal.trim()).map((t) => ({
          connectorType: t,
          pricePerKwh: num(v.prices[t].normal),
          // Peak price left empty = same as the normal price
          peakPricePerKwh: num(v.prices[t].peak.trim() || v.prices[t].normal),
        })),
      }),
    onSuccess: () => {
      notify(`Prices saved for ${station.code}`);
      queryClient.invalidateQueries({ queryKey: ['stations'] });
      onClose();
    },
  });

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>Prices · {station.code}</DialogTitle>
      <Box component="form" onSubmit={handleSubmit((v) => mutation.mutate(v))} noValidate>
        <DialogContent dividers>
          <Stack spacing={2}>
            {mutation.isError && <Alert severity="error">{errorMessage(mutation.error)}</Alert>}
            <Typography variant="body2" color="text.secondary">
              Normal and peak price per kWh for each charging type. Peak price applies to energy used {PEAK_LABEL}. Leave a type empty if you don't offer it.
            </Typography>
            {CONNECTORS.map((t) => (
              <Stack key={t} direction="row" spacing={1.5}>
                <TextField label={`${connectorLabel(t)}${typesInUse.has(t) ? ' (in use)' : ''}`} {...register(`prices.${t}.normal`)} slotProps={rupee} sx={{ flex: 1 }} />
                <TextField label="Peak" {...register(`prices.${t}.peak`)} slotProps={rupee} sx={{ width: 120 }} />
              </Stack>
            ))}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={mutation.isPending}>
            {mutation.isPending ? 'Saving…' : 'Save prices'}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
