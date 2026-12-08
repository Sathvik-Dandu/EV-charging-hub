import { useRef, useState } from 'react';
import { useForm, type UseFormRegisterReturn } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  FormGroup,
  Grid,
  MenuItem,
  Paper,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import UploadFileRounded from '@mui/icons-material/UploadFileRounded';
import PictureAsPdfRounded from '@mui/icons-material/PictureAsPdfRounded';
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded';
import { stationApi } from '../../api/endpoints';
import { errorMessage } from '../../api/client';
import type { Station, StationDocType, StationDocument } from '../../api/types';
import { IP_RATINGS, MAX_DOCUMENT_MB, SAFETY_ITEMS, STATION_DOCUMENTS } from '../../config/stationDocuments';
import { dateTime } from '../../utils/format';
import { useNotify } from '../common/Notifier';

// ---------- Technical / electrical fields (used in "Add station" and in the verification dialog) ----------

export const technicalDefaults = {
  isOutdoor: true,
  ipRating: 'IP55',
  discomName: '',
  loadSanctionNo: '',
  sanctionedLoadKw: '',
  meterNo: '',
  hasEarthing: false,
  hasRccb: false,
  hasMcb: false,
  hasSurgeProtection: false,
  hasEmergencyStop: false,
};
export type TechnicalValues = typeof technicalDefaults;

export const technicalFromStation = (s: Station): TechnicalValues => ({
  isOutdoor: s.isOutdoor ?? true,
  ipRating: s.ipRating ?? 'IP55',
  discomName: s.discomName ?? '',
  loadSanctionNo: s.loadSanctionNo ?? '',
  sanctionedLoadKw: s.sanctionedLoadKw != null ? String(s.sanctionedLoadKw) : '',
  meterNo: s.meterNo ?? '',
  hasEarthing: !!s.hasEarthing,
  hasRccb: !!s.hasRccb,
  hasMcb: !!s.hasMcb,
  hasSurgeProtection: !!s.hasSurgeProtection,
  hasEmergencyStop: !!s.hasEmergencyStop,
});

/** Empty text boxes are left out, so the owner can save now and complete the details later. */
export const technicalPayload = (v: TechnicalValues) => ({
  isOutdoor: v.isOutdoor,
  ipRating: v.ipRating || undefined,
  discomName: v.discomName.trim() || undefined,
  loadSanctionNo: v.loadSanctionNo.trim() || undefined,
  sanctionedLoadKw: v.sanctionedLoadKw.trim() ? Number(v.sanctionedLoadKw) : undefined,
  meterNo: v.meterNo.trim() || undefined,
  hasEarthing: v.hasEarthing,
  hasRccb: v.hasRccb,
  hasMcb: v.hasMcb,
  hasSurgeProtection: v.hasSurgeProtection,
  hasEmergencyStop: v.hasEmergencyStop,
});

/** Works with any form that contains the technical fields (Add station, Verification). */
type TechRegister = (name: keyof TechnicalValues) => UseFormRegisterReturn;
type TechWatch = (name: keyof TechnicalValues) => unknown;

export function TechnicalFields({ register, watch }: { register: TechRegister; watch: TechWatch }) {
  const outdoor = watch('isOutdoor') as boolean;
  const ip = watch('ipRating') as string;
  return (
    <>
      <Typography variant="subtitle2" sx={{ mt: 1 }}>
        Charger installation
      </Typography>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6 }}>
          <FormControlLabel control={<Switch {...register('isOutdoor')} checked={outdoor} />} label="Chargers are installed outdoors" />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField select label="IP rating" {...register('ipRating')} value={ip} helperText={outdoor ? 'Outdoor units need IP54 or higher' : 'As printed on the data sheet'}>
            {IP_RATINGS.map((r) => (
              <MenuItem key={r} value={r}>
                {r}
              </MenuItem>
            ))}
          </TextField>
        </Grid>
      </Grid>
      <Typography variant="subtitle2">Electricity connection</Typography>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField label="DISCOM" placeholder="TGSPDCL" {...register('discomName')} />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField label="Load sanction number" {...register('loadSanctionNo')} />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField label="Sanctioned load (kW)" {...register('sanctionedLoadKw')} helperText="Total charger power must fit in this" />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField label="Meter number" {...register('meterNo')} />
        </Grid>
      </Grid>
      <Typography variant="subtitle2">Safety setup (tick what is installed)</Typography>
      <FormGroup row>
        {SAFETY_ITEMS.map((item) => (
          <FormControlLabel key={item.key} control={<Checkbox {...register(item.key)} checked={!!watch(item.key)} />} label={item.label} />
        ))}
      </FormGroup>
    </>
  );
}

// ---------- Document list ----------

const fileSize = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

export function DocumentRows({
  stationId,
  documents,
  canUpload,
}: {
  stationId: number;
  documents: StationDocument[];
  canUpload: boolean;
}) {
  const notify = useNotify();
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [target, setTarget] = useState<StationDocType | null>(null);
  const targetRef = useRef<StationDocType | null>(null); // read in onChange, which can run before React re-renders

  const upload = useMutation({
    mutationFn: ({ type, file }: { type: StationDocType; file: File }) => stationApi.uploadDocument(stationId, type, file),
    onSuccess: (doc) => {
      notify(`${doc.fileName} uploaded`);
      queryClient.invalidateQueries({ queryKey: ['station-documents', stationId] });
      queryClient.invalidateQueries({ queryKey: ['stations'] });
      queryClient.invalidateQueries({ queryKey: ['station-reviews'] });
    },
    onError: (e) => notify(errorMessage(e), 'error'),
  });

  const open = (doc: StationDocument) => stationApi.openDocument(stationId, doc.id, doc.fileName).catch((e) => notify(errorMessage(e), 'error'));

  return (
    <Stack spacing={1.25}>
      {STATION_DOCUMENTS.map((d) => {
        const doc = documents.find((x) => x.type === d.type);
        return (
          <Paper key={d.type} variant="outlined" sx={{ p: 1.5, borderRadius: 3 }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { sm: 'center' } }}>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                  {doc ? <CheckCircleRounded color="success" sx={{ fontSize: 18 }} /> : <PictureAsPdfRounded color="disabled" sx={{ fontSize: 18 }} />}
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>
                    {d.title}
                  </Typography>
                </Stack>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                  {d.hint}
                </Typography>
                {doc && (
                  <Typography variant="caption" sx={{ display: 'block', mt: 0.5 }} noWrap>
                    {doc.fileName} · {fileSize(doc.sizeBytes)} · {dateTime(doc.uploadedAt)}
                  </Typography>
                )}
              </Box>
              <Stack direction="row" spacing={1}>
                {doc && (
                  <Button size="small" onClick={() => open(doc)} aria-label={`View ${d.title}`}>
                    View
                  </Button>
                )}
                {canUpload && (
                  <Button
                    size="small"
                    variant={doc ? 'text' : 'contained'}
                    startIcon={<UploadFileRounded />}
                    disabled={upload.isPending}
                    onClick={() => {
                      setTarget(d.type);
                      targetRef.current = d.type;
                      input.current?.click();
                    }}
                  >
                    {upload.isPending && target === d.type ? 'Uploading…' : doc ? 'Replace' : 'Upload PDF'}
                  </Button>
                )}
              </Stack>
            </Stack>
          </Paper>
        );
      })}
      <input
        ref={input}
        type="file"
        accept="application/pdf,.pdf"
        hidden
        data-testid="document-input"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          const type = targetRef.current;
          if (!file || !type) return;
          if (file.size > MAX_DOCUMENT_MB * 1024 * 1024) return notify(`The PDF must be ${MAX_DOCUMENT_MB} MB or smaller`, 'error');
          upload.mutate({ type, file });
        }}
      />
    </Stack>
  );
}

export function ApprovalChip({ station }: { station: Pick<Station, 'approvalStatus'> }) {
  if (!station.approvalStatus || station.approvalStatus === 'APPROVED') return null;
  return (
    <Chip
      size="small"
      label={station.approvalStatus === 'PENDING' ? 'Pending review' : 'Rejected'}
      color={station.approvalStatus === 'PENDING' ? 'warning' : 'error'}
      variant="outlined"
    />
  );
}

// ---------- Owner: verification dialog ----------

export function StationVerificationDialog({ station, onClose }: { station: Station; onClose: () => void }) {
  const notify = useNotify();
  const queryClient = useQueryClient();
  const { data: documents = [] } = useQuery({ queryKey: ['station-documents', station.id], queryFn: () => stationApi.documents(station.id) });
  const { register, watch, handleSubmit } = useForm({ defaultValues: technicalFromStation(station) });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['stations'] });
  const save = useMutation({
    mutationFn: (v: TechnicalValues) => stationApi.update(station.id, technicalPayload(v)),
    onSuccess: (s) => {
      notify(s.approvalStatus === 'PENDING' && station.approvalStatus === 'APPROVED' ? 'Details saved. The station is back in review.' : 'Details saved');
      refresh();
    },
  });
  const resubmit = useMutation({
    mutationFn: () => stationApi.resubmit(station.id),
    onSuccess: () => {
      notify('Sent for review again');
      refresh();
      onClose();
    },
    onError: (e) => notify(errorMessage(e), 'error'),
  });

  const status = station.approvalStatus ?? 'APPROVED';
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>Verification · {station.code}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          {status === 'PENDING' && (
            <Alert severity="warning">Waiting for an admin or manager to check your documents. Drivers can't see this station until it is approved.</Alert>
          )}
          {status === 'REJECTED' && (
            <Alert severity="error">
              Rejected: {station.rejectionReason}. Fix the details or upload new documents, then press “Send for review again”.
            </Alert>
          )}
          {status === 'APPROVED' && <Alert severity="success">Approved and visible to drivers. Changing a document or these details sends it back for review.</Alert>}

          <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
            Proof documents (PDF, up to {MAX_DOCUMENT_MB} MB each)
          </Typography>
          <DocumentRows stationId={station.id} documents={documents} canUpload />

          <Divider />
          <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
            Technical and electrical details
          </Typography>
          <Box component="form" id="technical-form" onSubmit={handleSubmit((v) => save.mutate(v))} noValidate>
            <Stack spacing={1.5}>
              {save.isError && <Alert severity="error">{errorMessage(save.error)}</Alert>}
              <TechnicalFields register={register} watch={watch} />
            </Stack>
          </Box>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ p: 2 }}>
        <Button onClick={onClose}>Close</Button>
        <Button type="submit" form="technical-form" disabled={save.isPending}>
          {save.isPending ? 'Saving…' : 'Save details'}
        </Button>
        {status === 'REJECTED' && (
          <Button variant="contained" onClick={() => resubmit.mutate()} disabled={resubmit.isPending}>
            Send for review again
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}

