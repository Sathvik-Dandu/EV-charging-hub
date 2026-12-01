import { useForm } from 'react-hook-form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Grid, InputAdornment, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { chargerApi, stationApi } from '../../api/endpoints';
import { errorMessage } from '../../api/client';
import { CONNECTOR_SPECS, CONNECTORS, connectorLabel } from '../../config/connectors';
import { priceFor } from '../../utils/prices';
import { useNotify } from '../common/Notifier';
import type { ConnectorType, Station } from '../../api/types';

// These forms have no browser-side validation: the API checks every field and its message is shown at the top.
const rupee = { input: { startAdornment: <InputAdornment position="start">₹</InputAdornment> } };
const num = (value: string) => (value.trim() === '' ? undefined : Number(value));

const stationDefaults = { code: '', name: '', address: '', city: '', latitude: '', longitude: '', opensAt: '00:00', closesAt: '23:59' };

export function AddStationDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const notify = useNotify();
  const queryClient = useQueryClient();
  const { register, handleSubmit, reset } = useForm({ defaultValues: stationDefaults });

  const mutation = useMutation({
    mutationFn: (v: typeof stationDefaults) => stationApi.create({ ...v, latitude: num(v.latitude), longitude: num(v.longitude) }),
    onSuccess: (s) => {
      notify(`Station ${s.code} added. Now add chargers and their prices.`);
      queryClient.invalidateQueries({ queryKey: ['stations'] });
      reset();
      onClose();
    },
  });

  const field = (name: keyof typeof stationDefaults, labelText: string, extra = {}) => <TextField label={labelText} {...register(name)} {...extra} />;

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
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
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 2 }}>
            You set the price per kWh for each charging type when you add a charger.
          </Typography>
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
    defaultValues: { code: '', connectorType: 'CCS2' as ConnectorType, powerKw: '60', pricePerKwh: '' },
  });
  const type = watch('connectorType');
  const existing = station ? priceFor(station, type) : undefined;

  const mutation = useMutation({
    mutationFn: (v: { code: string; connectorType: ConnectorType; powerKw: string; pricePerKwh: string }) =>
      chargerApi.create({
        code: v.code,
        connectorType: v.connectorType,
        powerKw: num(v.powerKw),
        stationId: station!.id,
        ...(!existing && { pricePerKwh: num(v.pricePerKwh) }),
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
                {connectorLabel(type)} price at this station: ₹{existing.pricePerKwh}/kWh. Change it with “Prices”.
              </Alert>
            ) : (
              <TextField label={`Price per kWh for ${connectorLabel(type)}`} {...register('pricePerKwh')} helperText="Used for every charger of this type at this station" slotProps={rupee} />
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
  const prices = Object.fromEntries(CONNECTORS.map((t) => [t, String(priceFor(station, t)?.pricePerKwh ?? '')])) as Record<ConnectorType, string>;
  const { register, handleSubmit } = useForm({ defaultValues: { prices } });

  const mutation = useMutation({
    mutationFn: (v: { prices: Record<ConnectorType, string> }) =>
      stationApi.setPrices(station.id, {
        prices: CONNECTORS.filter((t) => v.prices[t].trim()).map((t) => ({ connectorType: t, pricePerKwh: num(v.prices[t]) })),
      }),
    onSuccess: () => {
      notify(`Prices saved for ${station.code}`);
      queryClient.invalidateQueries({ queryKey: ['stations'] });
      onClose();
    },
  });

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>Prices · {station.code}</DialogTitle>
      <Box component="form" onSubmit={handleSubmit((v) => mutation.mutate(v))} noValidate>
        <DialogContent dividers>
          <Stack spacing={2}>
            {mutation.isError && <Alert severity="error">{errorMessage(mutation.error)}</Alert>}
            <Typography variant="body2" color="text.secondary">
              Price per kWh for each charging type. Leave a type empty if you don't offer it.
            </Typography>
            {CONNECTORS.map((t) => (
              <TextField key={t} label={`${connectorLabel(t)}${typesInUse.has(t) ? ' (in use)' : ''}`} {...register(`prices.${t}`)} slotProps={rupee} />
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
