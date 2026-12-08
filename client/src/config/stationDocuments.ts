import type { StationDocType } from '../api/types';

/** The four PDF proofs a station owner uploads before a station can be approved (same list as the server). */
export const STATION_DOCUMENTS: { type: StationDocType; title: string; hint: string }[] = [
  {
    type: 'IDENTITY_KYC',
    title: 'Identity & business proof',
    hint: 'PAN card, Aadhaar card (masked, last 4 digits visible) and GST registration, merged into one PDF',
  },
  {
    type: 'CHARGER_DATASHEET',
    title: 'Charger technical data sheet',
    hint: 'Data sheet of the charger model(s): power rating (AC/DC) and IP rating (IP54 or higher for outdoor units)',
  },
  {
    type: 'ELECTRICAL_SAFETY',
    title: 'Electrical & safety readiness',
    hint: 'DISCOM load sanction (e.g. TGSPDCL), metering details, earthing, RCCB, MCB, surge protection and emergency shut-off',
  },
  {
    type: 'COMMISSIONING',
    title: 'Commissioning records',
    hint: 'Completion photos or commissioning records of the installed chargers',
  },
];

export const SAFETY_ITEMS = [
  { key: 'hasEarthing', label: 'Earthing' },
  { key: 'hasRccb', label: 'RCCB' },
  { key: 'hasMcb', label: 'MCB' },
  { key: 'hasSurgeProtection', label: 'Surge protection' },
  { key: 'hasEmergencyStop', label: 'Emergency shut-off' },
] as const;

export type SafetyKey = (typeof SAFETY_ITEMS)[number]['key'];

export const IP_RATINGS = ['IP44', 'IP54', 'IP55', 'IP65', 'IP66', 'IP67'];

export const MAX_DOCUMENT_MB = 10;
