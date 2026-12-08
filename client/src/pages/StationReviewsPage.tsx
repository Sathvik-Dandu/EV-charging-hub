import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Grid,
  Skeleton,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import CheckRounded from '@mui/icons-material/CheckRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import { stationApi } from '../api/endpoints';
import { errorMessage } from '../api/client';
import type { ApprovalStatus, StationReview } from '../api/types';
import { CONNECTOR_SPECS, connectorLabel } from '../config/connectors';
import { SAFETY_ITEMS } from '../config/stationDocuments';
import { dateTime } from '../utils/format';
import PageHeader from '../components/common/PageHeader';
import { useNotify } from '../components/common/Notifier';
import { DocumentRows } from '../components/dialogs/StationVerification';

const TABS: { value: ApprovalStatus; label: string }[] = [
  { value: 'PENDING', label: 'Waiting for review' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
];

const Detail = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <Box>
    <Typography variant="caption" color="text.secondary">
      {label}
    </Typography>
    <Typography variant="body2" sx={{ fontWeight: 600 }}>
      {value || '—'}
    </Typography>
  </Box>
);

export default function StationReviewsPage() {
  const notify = useNotify();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<ApprovalStatus>('PENDING');
  const [rejecting, setRejecting] = useState<StationReview | null>(null);
  const [reason, setReason] = useState('');
  const { data: stations, isLoading } = useQuery({ queryKey: ['station-reviews', tab], queryFn: () => stationApi.reviews(tab) });

  // Take the station off the "Waiting for review" list straight away, then reload all tabs in the background.
  // Without this, the card kept its Approve button until the reload finished (or for good if the reload failed).
  const done = (id: number) => {
    queryClient.setQueryData<StationReview[]>(['station-reviews', 'PENDING'], (list) => list?.filter((x) => x.id !== id));
    queryClient.invalidateQueries({ queryKey: ['station-reviews'] });
    queryClient.invalidateQueries({ queryKey: ['stations'] });
  };
  const approve = useMutation({
    mutationFn: (s: StationReview) => stationApi.approve(s.id),
    onSuccess: (s) => {
      notify(`${s.code} approved. Drivers can see and book it now.`);
      done(s.id);
    },
    onError: (e, s) => {
      notify(errorMessage(e), 'error');
      // e.g. another reviewer approved it a moment ago: reload so the list is correct
      if (/already/i.test(errorMessage(e))) done(s.id);
    },
  });
  const reject = useMutation({
    mutationFn: () => stationApi.reject(rejecting!.id, reason),
    onSuccess: (s) => {
      notify(`${s.code} rejected. The owner will see your reason.`, 'warning');
      setRejecting(null);
      setReason('');
      done(s.id);
    },
  });
  const approvingId = approve.isPending ? approve.variables?.id : undefined;

  return (
    <>
      <PageHeader title="Station reviews" subtitle="Check each new station's documents and details before drivers can see it" />
      <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2 }}>
        {TABS.map((t) => (
          <Tab key={t.value} value={t.value} label={t.label} />
        ))}
      </Tabs>

      <Stack spacing={2.5}>
        {isLoading && <Skeleton variant="rounded" height={320} />}
        {stations?.length === 0 && (
          <Typography color="text.secondary" sx={{ textAlign: 'center', py: 8 }}>
            {tab === 'PENDING' ? 'No stations are waiting for review.' : 'Nothing here yet.'}
          </Typography>
        )}
        {stations?.map((s) => {
          const totalKw = s.chargers.filter((c) => c.isActive).reduce((sum, c) => sum + c.powerKw, 0);
          return (
            <Card key={s.id}>
              <CardContent>
                <Stack direction={{ xs: 'column', md: 'row' }} spacing={1} sx={{ justifyContent: 'space-between' }}>
                  <Box>
                    <Typography variant="caption" className="mono" color="primary" sx={{ fontWeight: 700 }}>
                      {s.code}
                    </Typography>
                    <Typography variant="h6">{s.name}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {s.address}, {s.city} · {s.latitude}, {s.longitude}
                    </Typography>
                  </Box>
                  <Box sx={{ textAlign: { md: 'right' } }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {s.owner?.fullName ?? 'Network (admin)'}
                      {s.owner?.organization && ` · ${s.owner.organization}`}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {s.owner?.email}
                      {s.owner?.phone && ` · ${s.owner.phone}`}
                    </Typography>
                    {s.reviewedAt && (
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                        {tab === 'APPROVED' ? 'Approved' : 'Reviewed'} {dateTime(s.reviewedAt)}
                        {s.reviewedBy && ` by ${s.reviewedBy.fullName}`}
                      </Typography>
                    )}
                  </Box>
                </Stack>
                {tab === 'REJECTED' && s.rejectionReason && (
                  <Alert severity="error" sx={{ mt: 2 }}>
                    Reason given: {s.rejectionReason}
                  </Alert>
                )}

                <Divider sx={{ my: 2 }} />
                <Grid container spacing={3}>
                  <Grid size={{ xs: 12, md: 6 }}>
                    <Typography variant="subtitle2" sx={{ mb: 1 }}>
                      Technical &amp; electrical details
                    </Typography>
                    <Grid container spacing={1.5}>
                      <Grid size={6}>
                        <Detail label="Installation" value={s.isOutdoor ? 'Outdoor' : 'Indoor'} />
                      </Grid>
                      <Grid size={6}>
                        <Detail label="IP rating" value={s.ipRating} />
                      </Grid>
                      <Grid size={6}>
                        <Detail label="DISCOM" value={s.discomName} />
                      </Grid>
                      <Grid size={6}>
                        <Detail label="Load sanction no." value={s.loadSanctionNo} />
                      </Grid>
                      <Grid size={6}>
                        <Detail label="Sanctioned load / chargers" value={`${s.sanctionedLoadKw ?? '—'} kW / ${totalKw} kW`} />
                      </Grid>
                      <Grid size={6}>
                        <Detail label="Meter no." value={s.meterNo} />
                      </Grid>
                    </Grid>
                    <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: 'wrap', mt: 1.5 }}>
                      {SAFETY_ITEMS.map((item) => (
                        <Chip
                          key={item.key}
                          size="small"
                          icon={s[item.key] ? <CheckRounded /> : <CloseRounded />}
                          label={item.label}
                          color={s[item.key] ? 'success' : 'default'}
                          variant="outlined"
                        />
                      ))}
                    </Stack>
                    <Typography variant="subtitle2" sx={{ mt: 2, mb: 0.5 }}>
                      Chargers
                    </Typography>
                    {s.chargers.length === 0 && (
                      <Typography variant="body2" color="text.secondary">
                        No chargers added yet
                      </Typography>
                    )}
                    {s.chargers.map((c) => (
                      <Typography key={c.id} variant="body2">
                        <span className="mono">{c.code}</span> · {connectorLabel(c.connectorType)} ({CONNECTOR_SPECS[c.connectorType]?.current}) · {c.powerKw} kW
                      </Typography>
                    ))}
                  </Grid>
                  <Grid size={{ xs: 12, md: 6 }}>
                    <Typography variant="subtitle2" sx={{ mb: 1 }}>
                      Proof documents
                    </Typography>
                    <DocumentRows stationId={s.id} documents={s.documents} canUpload={false} />
                  </Grid>
                </Grid>

                {tab === 'PENDING' && (
                  <>
                    {s.problems.length > 0 ? (
                      <Alert severity="warning" sx={{ mt: 2 }}>
                        <b>Not ready to approve:</b>
                        <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
                          {s.problems.map((p) => (
                            <li key={p}>{p}</li>
                          ))}
                        </ul>
                      </Alert>
                    ) : (
                      <Alert severity="success" sx={{ mt: 2 }}>
                        All documents and details are in place. Open each PDF and check it matches the details before approving.
                      </Alert>
                    )}
                    <Stack direction="row" spacing={1} sx={{ mt: 2, justifyContent: 'flex-end' }}>
                      <Button color="error" onClick={() => setRejecting(s)} disabled={approvingId === s.id}>
                        Reject
                      </Button>
                      <Button variant="contained" disabled={s.problems.length > 0 || approvingId === s.id} onClick={() => approve.mutate(s)}>
                        {approvingId === s.id ? 'Approving…' : 'Approve station'}
                      </Button>
                    </Stack>
                  </>
                )}
              </CardContent>
            </Card>
          );
        })}
      </Stack>

      <Dialog open={!!rejecting} onClose={() => setRejecting(null)} fullWidth maxWidth="sm">
        <DialogTitle>Reject {rejecting?.code}</DialogTitle>
        <DialogContent dividers>
          {reject.isError && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {errorMessage(reject.error)}
            </Alert>
          )}
          <TextField
            label="Reason (the owner sees this)"
            placeholder="e.g. GST certificate is unreadable, please upload a clear copy"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            multiline
            minRows={3}
            autoFocus
          />
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={() => setRejecting(null)}>Cancel</Button>
          <Button color="error" variant="contained" onClick={() => reject.mutate()} disabled={reject.isPending}>
            Reject station
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
