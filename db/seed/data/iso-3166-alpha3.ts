// ISO 3166-1 alpha-3 → alpha-2 (UN members + common travel-document states and
// territories). Alpha-3 is the MRZ nationality code space; alpha-2 feeds
// Intl.DisplayNames for localized country names at seed time.
export const ALPHA3_TO_ALPHA2: Record<string, string> = {
  AFG: 'AF', ALB: 'AL', DZA: 'DZ', AND: 'AD', AGO: 'AO', ATG: 'AG', ARG: 'AR',
  ARM: 'AM', AUS: 'AU', AUT: 'AT', AZE: 'AZ', BHS: 'BS', BHR: 'BH', BGD: 'BD',
  BRB: 'BB', BLR: 'BY', BEL: 'BE', BLZ: 'BZ', BEN: 'BJ', BTN: 'BT', BOL: 'BO',
  BIH: 'BA', BWA: 'BW', BRA: 'BR', BRN: 'BN', BGR: 'BG', BFA: 'BF', BDI: 'BI',
  CPV: 'CV', KHM: 'KH', CMR: 'CM', CAN: 'CA', CAF: 'CF', TCD: 'TD', CHL: 'CL',
  CHN: 'CN', COL: 'CO', COM: 'KM', COG: 'CG', COD: 'CD', CRI: 'CR', CIV: 'CI',
  HRV: 'HR', CUB: 'CU', CYP: 'CY', CZE: 'CZ', DNK: 'DK', DJI: 'DJ', DMA: 'DM',
  DOM: 'DO', ECU: 'EC', EGY: 'EG', SLV: 'SV', GNQ: 'GQ', ERI: 'ER', EST: 'EE',
  SWZ: 'SZ', ETH: 'ET', FJI: 'FJ', FIN: 'FI', FRA: 'FR', GAB: 'GA', GMB: 'GM',
  GEO: 'GE', DEU: 'DE', GHA: 'GH', GRC: 'GR', GRD: 'GD', GTM: 'GT', GIN: 'GN',
  GNB: 'GW', GUY: 'GY', HTI: 'HT', HND: 'HN', HUN: 'HU', ISL: 'IS', IND: 'IN',
  IDN: 'ID', IRN: 'IR', IRQ: 'IQ', IRL: 'IE', ISR: 'IL', ITA: 'IT', JAM: 'JM',
  JPN: 'JP', JOR: 'JO', KAZ: 'KZ', KEN: 'KE', KIR: 'KI', PRK: 'KP', KOR: 'KR',
  KWT: 'KW', KGZ: 'KG', LAO: 'LA', LVA: 'LV', LBN: 'LB', LSO: 'LS', LBR: 'LR',
  LBY: 'LY', LIE: 'LI', LTU: 'LT', LUX: 'LU', MDG: 'MG', MWI: 'MW', MYS: 'MY',
  MDV: 'MV', MLI: 'ML', MLT: 'MT', MHL: 'MH', MRT: 'MR', MUS: 'MU', MEX: 'MX',
  FSM: 'FM', MDA: 'MD', MCO: 'MC', MNG: 'MN', MNE: 'ME', MAR: 'MA', MOZ: 'MZ',
  MMR: 'MM', NAM: 'NA', NRU: 'NR', NPL: 'NP', NLD: 'NL', NZL: 'NZ', NIC: 'NI',
  NER: 'NE', NGA: 'NG', MKD: 'MK', NOR: 'NO', OMN: 'OM', PAK: 'PK', PLW: 'PW',
  PAN: 'PA', PNG: 'PG', PRY: 'PY', PER: 'PE', PHL: 'PH', POL: 'PL', PRT: 'PT',
  QAT: 'QA', ROU: 'RO', RUS: 'RU', RWA: 'RW', KNA: 'KN', LCA: 'LC', VCT: 'VC',
  WSM: 'WS', SMR: 'SM', STP: 'ST', SAU: 'SA', SEN: 'SN', SRB: 'RS', SYC: 'SC',
  SLE: 'SL', SGP: 'SG', SVK: 'SK', SVN: 'SI', SLB: 'SB', SOM: 'SO', ZAF: 'ZA',
  SSD: 'SS', ESP: 'ES', LKA: 'LK', SDN: 'SD', SUR: 'SR', SWE: 'SE', CHE: 'CH',
  SYR: 'SY', TJK: 'TJ', TZA: 'TZ', THA: 'TH', TLS: 'TL', TGO: 'TG', TON: 'TO',
  TTO: 'TT', TUN: 'TN', TUR: 'TR', TKM: 'TM', TUV: 'TV', UGA: 'UG', UKR: 'UA',
  ARE: 'AE', GBR: 'GB', USA: 'US', URY: 'UY', UZB: 'UZ', VUT: 'VU', VAT: 'VA',
  VEN: 'VE', VNM: 'VN', YEM: 'YE', ZMB: 'ZM', ZWE: 'ZW',
  // common territories / special cases on travel documents
  HKG: 'HK', MAC: 'MO', TWN: 'TW', PSE: 'PS', XKX: 'XK',
  // Kosovo passports carry RKS in the MRZ (XKX is the World-Bank-style code)
  RKS: 'XK',
};

/**
 * ICAO 9303 special nationality codes that exist only in the MRZ code space —
 * no ISO region, so their localized names are maintained here instead of via
 * Intl.DisplayNames. Doc 9303 Part 3: XXA/XXB/XXC/XXX + the UK-specific
 * traveller categories. CZ law requires registering stateless persons and
 * refugees like any other foreign guest, so these must be selectable.
 */
export const SPECIAL_NATIONALITIES: Record<
  string,
  { nameEn: string; nameDe: string; nameCs: string }
> = {
  XXA: {
    nameEn: 'Stateless person',
    nameDe: 'Staatenlos',
    nameCs: 'Osoba bez státní příslušnosti',
  },
  XXB: {
    nameEn: 'Refugee (1951 Convention)',
    nameDe: 'Flüchtling (Konvention von 1951)',
    nameCs: 'Uprchlík (Úmluva z roku 1951)',
  },
  XXC: {
    nameEn: 'Refugee (other)',
    nameDe: 'Flüchtling (sonstige)',
    nameCs: 'Uprchlík (ostatní)',
  },
  XXX: {
    nameEn: 'Unspecified nationality',
    nameDe: 'Ungeklärte Staatsangehörigkeit',
    nameCs: 'Neurčená státní příslušnost',
  },
  GBD: {
    nameEn: 'British Overseas Territories Citizen',
    nameDe: 'Bürger der Britischen Überseegebiete',
    nameCs: 'Občan britských zámořských území',
  },
  GBN: {
    nameEn: 'British National (Overseas)',
    nameDe: 'Britischer Staatsangehöriger (Übersee)',
    nameCs: 'Britský státní příslušník (zámoří)',
  },
  GBO: {
    nameEn: 'British Overseas Citizen',
    nameDe: 'Britischer Übersee-Bürger',
    nameCs: 'Britský zámořský občan',
  },
  GBP: {
    nameEn: 'British Protected Person',
    nameDe: 'Britischer Schutzbefohlener',
    nameCs: 'Britská chráněná osoba',
  },
  GBS: {
    nameEn: 'British Subject',
    nameDe: 'Britischer Untertan',
    nameCs: 'Britský poddaný',
  },
};
