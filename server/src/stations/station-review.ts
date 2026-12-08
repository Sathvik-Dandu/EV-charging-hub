import { BUSINESS_RULES, CONNECTOR_SPECS, STATION_DOCUMENTS, type StationDocumentType } from '../common/business-rules';

/** IP rating like "IP54": first digit = dust protection, second digit = water protection. */
export function parseIpRating(value: string | null | undefined): { dust: number; water: number } | null {
  const match = /^IP([0-6])([0-9])$/i.exec(value?.trim() ?? '');
  return match ? { dust: Number(match[1]), water: Number(match[2]) } : null;
}

/** True when an outdoor unit is protected enough (IP54 or higher in both digits). */
export function ipOkForOutdoor(value: string | null | undefined): boolean {
  const ip = parseIpRating(value);
  return !!ip && ip.dust >= BUSINESS_RULES.MIN_OUTDOOR_IP.dust && ip.water >= BUSINESS_RULES.MIN_OUTDOOR_IP.water;
}

export interface StationForReview {
  isOutdoor: boolean;
  ipRating: string | null;
  discomName: string | null;
  loadSanctionNo: string | null;
  sanctionedLoadKw: number | null;
  meterNo: string | null;
  hasEarthing: boolean;
  hasRccb: boolean;
  hasMcb: boolean;
  hasSurgeProtection: boolean;
  hasEmergencyStop: boolean;
  chargers: { powerKw: number; connectorType: keyof typeof CONNECTOR_SPECS; isActive: boolean }[];
  documents: { type: StationDocumentType }[];
}

/**
 * Everything still missing before a station can be approved. An empty list means the reviewer may approve it.
 * The reviewer still opens the PDFs and checks that they match these details.
 */
export function stationReviewProblems(station: StationForReview): string[] {
  const problems: string[] = [];
  const uploaded = new Set(station.documents.map((d) => d.type));
  for (const type of Object.keys(STATION_DOCUMENTS) as StationDocumentType[]) {
    if (!uploaded.has(type)) problems.push(`Missing document: ${STATION_DOCUMENTS[type].split(':')[0]}`);
  }

  const chargers = station.chargers.filter((c) => c.isActive);
  if (!chargers.length) problems.push('Add at least one charger');

  if (!parseIpRating(station.ipRating)) problems.push('IP rating is missing or invalid (e.g. IP54)');
  else if (station.isOutdoor && !ipOkForOutdoor(station.ipRating)) problems.push(`Outdoor chargers need IP54 or higher (given ${station.ipRating})`);

  if (!station.discomName?.trim()) problems.push('DISCOM name is missing');
  if (!station.loadSanctionNo?.trim()) problems.push('Load sanction number is missing');
  if (!station.meterNo?.trim()) problems.push('Meter number is missing');
  if (!station.sanctionedLoadKw || station.sanctionedLoadKw <= 0) problems.push('Sanctioned load (kW) is missing');
  else {
    const totalKw = chargers.reduce((sum, c) => sum + c.powerKw, 0);
    if (totalKw > station.sanctionedLoadKw) {
      problems.push(`Chargers need ${totalKw} kW but the sanctioned load is only ${station.sanctionedLoadKw} kW`);
    }
  }

  const safety: [boolean, string][] = [
    [station.hasEarthing, 'Earthing'],
    [station.hasRccb, 'RCCB'],
    [station.hasMcb, 'MCB'],
    [station.hasSurgeProtection, 'Surge protection'],
    [station.hasEmergencyStop, 'Emergency shut-off'],
  ];
  const missing = safety.filter(([ok]) => !ok).map(([, name]) => name);
  if (missing.length) problems.push(`Safety checklist not confirmed: ${missing.join(', ')}`);

  return problems;
}
