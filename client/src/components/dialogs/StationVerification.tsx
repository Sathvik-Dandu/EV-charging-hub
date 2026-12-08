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
  LinearProgress,
  MenuItem,
  Paper,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import UploadFileRounded from '@mui/icons-material/UploadFileRounded';
import PictureAsPdfRounded from '@mui/icons-material/PictureAsPdfRounded';
import CheckRounded from '@mui/icons-material/CheckRounded';
import CloudUploadOutlined from '@mui/icons-material/CloudUploadOutlined';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import { stationApi } from '../../api/endpoints';
import { errorMessage } from '../../api/client';
import type { Station, StationDocType, StationDocument } from '../../api/types';
import { IP_RATINGS, MAX_DOCUMENT_MB, SAFETY_ITEMS, STATION_DOCUMENTS } from '../../config/stationDocuments';
import { dateTime } from '../../utils/format';
import { useNotify } from '../common/Notifier';
import { brand } from '../../theme/palette';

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

/**
 * The four proof documents. The owner (canUpload) gets a progress bar, a drop zone for each missing PDF
 * and Replace for uploaded ones; reviewers get the same cards with View only.
 */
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
  const targetRef = useRef<StationDocType | null>(null); // read in onChange, which can run before React re-renders
  const [dragOver, setDragOver] = useState<StationDocType | null>(null);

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
  const uploading = upload.isPending ? upload.variables?.type : undefined;

  const send = (type: StationDocType, file?: File) => {
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) return notify('Only PDF files are accepted', 'error');
    if (file.size > MAX_DOCUMENT_MB * 1024 * 1024) return notify(`The PDF must be ${MAX_DOCUMENT_MB} MB or smaller`, 'error');
    upload.mutate({ type, file });
  };
  const choose = (type: StationDocType) => {
    targetRef.current = type;
    input.current?.click();
  };
  const open = (doc: StationDocument) => stationApi.openDocument(stationId, doc.id, doc.fileName).catch((e) => notify(errorMessage(e), 'error'));
  const uploadedCount = STATION_DOCUMENTS.filter((d) => documents.some((x) => x.type === d.type)).length;

  return (
    <Stack spacing={1.5}>
      {canUpload && (
        <Box>
          <Stack direction="row" sx={{ justifyContent: 'space-between', mb: 0.75 }}>
            <Typography variant="body2" sx={{ fontWeight: 700 }}>
              {uploadedCount === STATION_DOCUMENTS.length ? 'All documents uploaded' : `${uploadedCount} of ${STATION_DOCUMENTS.length} documents uploaded`}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              PDF only · up to {MAX_DOCUMENT_MB} MB each
            </Typography>
          </Stack>
          <LinearProgress
            variant="determinate"
            value={(uploadedCount / STATION_DOCUMENTS.length) * 100}
            color={uploadedCount === STATION_DOCUMENTS.length ? 'success' : 'primary'}
            sx={{ height: 8, borderRadius: 4, bgcolor: brand.mist }}
          />
        </Box>
      )}

      <Grid container spacing={1.5}>
        {STATION_DOCUMENTS.map((d, index) => {
          const doc = documents.find((x) => x.type === d.type);
          const busy = uploading === d.type;
          const dropping = dragOver === d.type;
          return (
            <Grid key={d.type} size={{ xs: 12, md: canUpload ? 6 : 12 }}>
              <Paper
                variant="outlined"
                sx={{
                  p: 2,
                  height: '100%',
                  borderRadius: 3,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 1.25,
                  borderColor: doc ? 'success.light' : 'divider',
                  bgcolor: doc ? 'rgba(0, 191, 159, 0.04)' : 'background.paper',
                  transition: 'border-color .2s, background-color .2s',
                }}
              >
                <Stack direction="row" spacing={1.25} sx={{ alignItems: 'flex-start' }}>
                  <Box
                    sx={{
                      width: 30,
                      height: 30,
                      flexShrink: 0,
                      borderRadius: '50%',
                      display: 'grid',
                      placeItems: 'center',
                      fontSize: 14,
                      fontWeight: 700,
                      color: doc ? 'common.white' : brand.navy,
                      bgcolor: doc ? brand.tealDark : brand.mist,
                    }}
                  >
                    {doc ? <CheckRounded sx={{ fontSize: 18 }} /> : index + 1}
                  </Box>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                      <Typography variant="body2" sx={{ fontWeight: 700 }}>
                        {d.title}
                      </Typography>
                      <Chip
                        size="small"
                        label={doc ? 'Uploaded' : 'Required'}
                        color={doc ? 'success' : 'default'}
                        variant={doc ? 'filled' : 'outlined'}
                        sx={{ height: 22, fontSize: 11, flexShrink: 0 }}
                      />
                    </Stack>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
                      {d.hint}
                    </Typography>
                  </Box>
                </Stack>

                {doc && (
                  <Box sx={{ p: 1.25, borderRadius: 2, bgcolor: 'background.paper', border: 1, borderColor: 'divider', mt: 'auto' }}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                      <PictureAsPdfRounded sx={{ color: brand.danger, fontSize: 26 }} />
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography variant="body2" noWrap title={doc.fileName} sx={{ fontWeight: 600 }}>
                          {doc.fileName}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>
                          {fileSize(doc.sizeBytes)} · {dateTime(doc.uploadedAt)}
                        </Typography>
                      </Box>
                      {!canUpload && (
                        <Button size="small" startIcon={<VisibilityOutlined />} onClick={() => open(doc)} aria-label={`View ${d.title}`}>
                          View
                        </Button>
                      )}
                    </Stack>
                    {canUpload && (
                      <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end', mt: 0.75 }}>
                        <Button size="small" startIcon={<VisibilityOutlined />} onClick={() => open(doc)} aria-label={`View ${d.title}`}>
                          View
                        </Button>
                        <Button size="small" color="inherit" startIcon={<UploadFileRounded />} disabled={upload.isPending} onClick={() => choose(d.type)}>
                          {busy ? 'Uploading…' : 'Replace'}
                        </Button>
                      </Stack>
                    )}
                  </Box>
                )}

                {!doc && canUpload && (
                  <Box
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOver(d.type);
                    }}
                    onDragLeave={() => setDragOver(null)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOver(null);
                      if (!upload.isPending) send(d.type, e.dataTransfer.files?.[0]);
                    }}
                    sx={{
                      mt: 'auto',
                      p: 2,
                      borderRadius: 2,
                      border: '2px dashed',
                      borderColor: dropping ? brand.teal : 'divider',
                      bgcolor: dropping ? 'rgba(0, 191, 159, 0.08)' : brand.mist + '66',
                      textAlign: 'center',
                      transition: 'all .2s',
                    }}
                  >
                    {busy ? (
                      <Box>
                        <Typography variant="body2" sx={{ fontWeight: 600, mb: 1 }}>
                          Uploading…
                        </Typography>
                        <LinearProgress sx={{ borderRadius: 2 }} />
                      </Box>
                    ) : (
                      <>
                        <CloudUploadOutlined sx={{ color: dropping ? brand.tealDark : 'text.secondary', fontSize: 30 }} />
                        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                          Drag and drop the PDF here, or
                        </Typography>
                        <Button size="small" variant="contained" startIcon={<UploadFileRounded />} disabled={upload.isPending} onClick={() => choose(d.type)}>
                          Upload PDF
                        </Button>
                      </>
                    )}
                  </Box>
                )}

                {!doc && !canUpload && (
                  <Typography variant="caption" color="text.secondary" sx={{ mt: 'auto', fontStyle: 'italic' }}>
                    Not uploaded yet
                  </Typography>
                )}
              </Paper>
            </Grid>
          );
        })}
      </Grid>
      <input
        ref={input}
        type="file"
        accept="application/pdf,.pdf"
        hidden
        data-testid="document-input"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (targetRef.current) send(targetRef.current, file);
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
            Proof documents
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

