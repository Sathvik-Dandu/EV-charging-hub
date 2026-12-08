import { describe, expect, it } from 'vitest';
import { ipOkForOutdoor, parseIpRating, stationReviewProblems, type StationForReview } from '../src/stations/station-review';
import { can } from '../src/common/permissions';

const ready = (overrides: Partial<StationForReview> = {}): StationForReview => ({
  isOutdoor: true,
  ipRating: 'IP55',
  discomName: 'TGSPDCL',
  loadSanctionNo: 'TGSPDCL/HYD/2026/04512',
  sanctionedLoadKw: 150,
  meterNo: 'MTR-88412093',
  hasEarthing: true,
  hasRccb: true,
  hasMcb: true,
  hasSurgeProtection: true,
  hasEmergencyStop: true,
  chargers: [{ powerKw: 60, connectorType: 'CCS2', isActive: true }],
  documents: [{ type: 'IDENTITY_KYC' }, { type: 'CHARGER_DATASHEET' }, { type: 'ELECTRICAL_SAFETY' }, { type: 'COMMISSIONING' }],
  ...overrides,
});

describe('Station verification checklist', () => {
  it('has nothing missing when all documents, details and safety checks are in place', () => {
    expect(stationReviewProblems(ready())).toEqual([]);
  });

  it('lists every missing proof document', () => {
    const problems = stationReviewProblems(ready({ documents: [{ type: 'IDENTITY_KYC' }] }));
    expect(problems.filter((p) => p.startsWith('Missing document'))).toHaveLength(3);
  });

  it('needs IP54 or higher for outdoor chargers, any valid rating indoors', () => {
    expect(stationReviewProblems(ready({ ipRating: 'IP44' }))).toContain('Outdoor chargers need IP54 or higher (given IP44)');
    expect(stationReviewProblems(ready({ ipRating: 'IP44', isOutdoor: false }))).toEqual([]);
    expect(ipOkForOutdoor('IP54')).toBe(true);
    expect(ipOkForOutdoor('IP65')).toBe(true);
    expect(ipOkForOutdoor('IP63')).toBe(false); // water digit below 4
    expect(parseIpRating('ip67')).toEqual({ dust: 6, water: 7 });
    expect(parseIpRating('IP7X')).toBeNull();
  });

  it('rejects chargers that need more power than the DISCOM sanctioned load', () => {
    const problems = stationReviewProblems(
      ready({ sanctionedLoadKw: 100, chargers: [{ powerKw: 60, connectorType: 'CCS2', isActive: true }, { powerKw: 60, connectorType: 'CCS2', isActive: true }] }),
    );
    expect(problems).toContain('Chargers need 120 kW but the sanctioned load is only 100 kW');
  });

  it('needs every safety item confirmed and at least one charger', () => {
    const problems = stationReviewProblems(ready({ hasRccb: false, hasEmergencyStop: false, chargers: [] }));
    expect(problems).toContain('Safety checklist not confirmed: RCCB, Emergency shut-off');
    expect(problems).toContain('Add at least one charger');
  });

  it('lets only admins and managers approve stations', () => {
    expect(can('ADMIN', 'stations:approve')).toBe(true);
    expect(can('MANAGER', 'stations:approve')).toBe(true);
    expect(can('STATION_OWNER', 'stations:approve')).toBe(false);
    expect(can('EV_OWNER', 'stations:documents')).toBe(false);
  });
});
