export const BUSINESS_RULES = {
  MAX_UPCOMING_BOOKINGS: 2,
  NO_SHOW_GRACE_MINUTES: 15,
  ALLOWED_SLOT_DURATIONS: [30, 60, 90, 120],
  MAX_ADVANCE_BOOKING_DAYS: 7,
  CHARGING_EFFICIENCY: 1.0,
  GST_PERCENT: 18,
  MAX_PRICE_PER_KWH: 100,
  CURRENCY: 'INR',
  PEAK_START_HOUR: 18,
  PEAK_END_HOUR: 22,
  TIMEZONE: 'Asia/Kolkata',
  // Idle fee: a car that stays plugged in after the battery is full gets 10 free minutes,
  // then pays this amount for every extra minute.
  IDLE_GRACE_MINUTES: 10,
  IDLE_FEE_PER_MINUTE: 2,
  // Nearby search: default and largest radius in km.
  DEFAULT_RADIUS_KM: 10,
  MAX_RADIUS_KM: 200,
  // Station verification: an owner can have at most this many stations waiting for review,
  // and each proof document is one PDF of at most this size.
  MAX_PENDING_STATIONS: 2,
  MAX_DOCUMENT_MB: 10,
  // Outdoor chargers need at least IP54 (dust protected, splash proof).
  MIN_OUTDOOR_IP: { dust: 5, water: 4 },
};

/** The four PDF proofs every station needs before it can be approved. */
export const STATION_DOCUMENTS = {
  IDENTITY_KYC: 'Owner identity and business proof: PAN card, Aadhaar card and GST registration, merged into one PDF',
  CHARGER_DATASHEET: 'Technical data sheet of the charger model(s): power rating (AC/DC) and IP rating (IP54 or higher for outdoor units)',
  ELECTRICAL_SAFETY: 'Electrical and safety readiness: DISCOM load sanction (e.g. TGSPDCL), metering details, earthing, RCCB, MCB, surge protection and emergency shut-off',
  COMMISSIONING: 'Completion photos or commissioning records of the installed chargers',
} as const;

export type StationDocumentType = keyof typeof STATION_DOCUMENTS;

export const CONNECTOR_SPECS = {
  CCS2: { label: 'CCS2', current: 'DC', minKw: 50, maxKw: 350, note: 'Fast charger, minimum 50 kW' },
  CHADEMO: { label: 'CHAdeMO', current: 'DC', minKw: 50, maxKw: 150, note: 'Fast charger, minimum 50 kW' },
  TYPE2: { label: 'Type 2 AC', current: 'AC', minKw: 22, maxKw: 43, note: 'AC charger, minimum 22 kW' },
  BHARAT_DC001: { label: 'Bharat DC-001', current: 'DC', minKw: 15, maxKw: 15, note: '15 kW, 48 V and higher-voltage variants' },
  BHARAT_AC001: { label: 'Bharat AC-001', current: 'AC', minKw: 10, maxKw: 10, note: '10 kW total, three 3.3 kW connector guns' },
} as const;

export const ROLES = {
  ADMIN: 'ADMIN',
  EV_OWNER: 'EV_OWNER',
  STATION_OWNER: 'STATION_OWNER',
  TECHNICIAN: 'TECHNICIAN',
  MANAGER: 'MANAGER',
} as const;

export type RoleName = (typeof ROLES)[keyof typeof ROLES];

export const SELF_SIGNUP_ROLES: RoleName[] = [ROLES.EV_OWNER, ROLES.STATION_OWNER, ROLES.TECHNICIAN];

export const ROLES_NEEDING_APPROVAL: RoleName[] = [ROLES.STATION_OWNER, ROLES.TECHNICIAN];
