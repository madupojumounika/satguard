import * as satellite from 'satellite.js';

export type OmmSourceFormat = 'OMM_JSON' | 'OMM_CSV' | 'TLE';

export interface OmmElementRecord {
  objectName: string;
  objectId: string;
  noradId: number;
  epochIso: string;
  meanMotion: number;
  eccentricity: number;
  inclination: number;
  raOfAscNode: number;
  argOfPericenter: number;
  meanAnomaly: number;
  bstar: number;
  meanMotionDot: number;
  meanMotionDdot: number;
  objectTypeRaw: string | null;
  classificationType: string | null;
  ephemerisType: number | null;
  elementSetNo: number | null;
  revAtEpoch: number | null;
  sourceGroup: string | null;
  rawFormat: OmmSourceFormat;
  tleLine1?: string;
  tleLine2?: string;
}

export interface OmmParseResult {
  format: OmmSourceFormat;
  totalRawCount: number;
  records: OmmElementRecord[];
  rejectedCount: number;
  rejectionReasons: string[];
  emptyMessage?: string;
  parseError?: string;
}

function parseFiniteNumber(val: unknown): number | null {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return null;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function parseEpochToIso(rawEpoch: unknown): string | null {
  if (typeof rawEpoch !== 'string' || !rawEpoch.trim()) return null;
  const trimmed = rawEpoch.trim();
  const normalized = trimmed.endsWith('Z') || /[+-]\d{2}:\d{2}$/.test(trimmed)
    ? trimmed
    : `${trimmed}Z`;
  const parsed = Date.parse(normalized);
  if (Number.isNaN(parsed)) return null;
  return new Date(parsed).toISOString();
}

function isEmptyProviderBody(rawText: string): boolean {
  const trimmed = rawText.trim();
  if (!trimmed) return true;
  if (/^no gp data found/i.test(trimmed)) return true;
  if (/^invalid query/i.test(trimmed)) return true;
  return false;
}

export function validateRawOmmRow(
  raw: Record<string, unknown>,
  rawFormat: OmmSourceFormat,
  sourceGroup: string | null = null
): { record?: OmmElementRecord; reason?: string } {
  const objectName =
    typeof raw.OBJECT_NAME === 'string' && raw.OBJECT_NAME.trim()
      ? raw.OBJECT_NAME.trim()
      : null;
  const objectId =
    typeof raw.OBJECT_ID === 'string' && raw.OBJECT_ID.trim()
      ? raw.OBJECT_ID.trim()
      : 'UNKNOWN';

  const noradRaw = parseFiniteNumber(raw.NORAD_CAT_ID);
  const noradId = noradRaw !== null && Number.isInteger(noradRaw) && noradRaw > 0 ? noradRaw : null;

  const epochIso = parseEpochToIso(raw.EPOCH);
  const meanMotion = parseFiniteNumber(raw.MEAN_MOTION);
  const eccentricity = parseFiniteNumber(raw.ECCENTRICITY);
  const inclination = parseFiniteNumber(raw.INCLINATION);
  const raOfAscNode = parseFiniteNumber(raw.RA_OF_ASC_NODE);
  const argOfPericenter = parseFiniteNumber(raw.ARG_OF_PERICENTER);
  const meanAnomaly = parseFiniteNumber(raw.MEAN_ANOMALY);

  if (!objectName) return { reason: 'Missing OBJECT_NAME' };
  if (noradId === null) return { reason: `Invalid NORAD_CAT_ID for ${objectName}` };
  if (!epochIso) return { reason: `Invalid EPOCH for ${objectName} (${noradId})` };
  if (meanMotion === null || meanMotion <= 0 || meanMotion >= 25) {
    return { reason: `Invalid MEAN_MOTION for ${objectName} (${noradId})` };
  }
  if (eccentricity === null || eccentricity < 0 || eccentricity >= 1) {
    return { reason: `Invalid ECCENTRICITY for ${objectName} (${noradId})` };
  }
  if (inclination === null || inclination < 0 || inclination > 180) {
    return { reason: `Invalid INCLINATION for ${objectName} (${noradId})` };
  }
  if (raOfAscNode === null || argOfPericenter === null || meanAnomaly === null) {
    return { reason: `Missing angular elements for ${objectName} (${noradId})` };
  }

  const bstar = parseFiniteNumber(raw.BSTAR) ?? 0;
  const meanMotionDot = parseFiniteNumber(raw.MEAN_MOTION_DOT) ?? 0;
  const meanMotionDdot = parseFiniteNumber(raw.MEAN_MOTION_DDOT) ?? 0;
  const ephemerisType = parseFiniteNumber(raw.EPHEMERIS_TYPE);
  const elementSetNo = parseFiniteNumber(raw.ELEMENT_SET_NO);
  const revAtEpoch = parseFiniteNumber(raw.REV_AT_EPOCH);

  return {
    record: {
      objectName,
      objectId,
      noradId,
      epochIso,
      meanMotion,
      eccentricity,
      inclination,
      raOfAscNode: ((raOfAscNode % 360) + 360) % 360,
      argOfPericenter: ((argOfPericenter % 360) + 360) % 360,
      meanAnomaly: ((meanAnomaly % 360) + 360) % 360,
      bstar,
      meanMotionDot,
      meanMotionDdot,
      objectTypeRaw:
        typeof raw.OBJECT_TYPE === 'string' && raw.OBJECT_TYPE.trim()
          ? raw.OBJECT_TYPE.trim().toUpperCase()
          : null,
      classificationType:
        typeof raw.CLASSIFICATION_TYPE === 'string' && raw.CLASSIFICATION_TYPE.trim()
          ? raw.CLASSIFICATION_TYPE.trim().toUpperCase()
          : null,
      ephemerisType,
      elementSetNo,
      revAtEpoch,
      sourceGroup,
      rawFormat,
    },
  };
}

export function parseOmmJson(
  rawText: string,
  sourceGroup: string | null = null
): OmmParseResult {
  if (isEmptyProviderBody(rawText)) {
    return {
      format: 'OMM_JSON',
      totalRawCount: 0,
      records: [],
      rejectedCount: 0,
      rejectionReasons: [],
      emptyMessage: rawText.trim() || 'Empty JSON response from provider.',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    return {
      format: 'OMM_JSON',
      totalRawCount: 0,
      records: [],
      rejectedCount: 0,
      rejectionReasons: [],
      parseError: err instanceof Error ? err.message : 'Invalid JSON payload.',
    };
  }

  const rows = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object'
      ? [parsed]
      : null;

  if (!rows) {
    return {
      format: 'OMM_JSON',
      totalRawCount: 0,
      records: [],
      rejectedCount: 0,
      rejectionReasons: [],
      parseError: 'Expected OMM JSON array or object.',
    };
  }

  if (rows.length === 0) {
    return {
      format: 'OMM_JSON',
      totalRawCount: 0,
      records: [],
      rejectedCount: 0,
      rejectionReasons: [],
      emptyMessage: 'Provider returned an empty OMM JSON array.',
    };
  }

  const records: OmmElementRecord[] = [];
  const rejectionReasons: string[] = [];
  let rejectedCount = 0;

  for (const item of rows) {
    if (!item || typeof item !== 'object') {
      rejectedCount += 1;
      if (rejectionReasons.length < 5) rejectionReasons.push('Non-object JSON entry');
      continue;
    }
    const { record, reason } = validateRawOmmRow(
      item as Record<string, unknown>,
      'OMM_JSON',
      sourceGroup
    );
    if (record) {
      records.push(record);
    } else {
      rejectedCount += 1;
      if (reason && rejectionReasons.length < 5) rejectionReasons.push(reason);
    }
  }

  return {
    format: 'OMM_JSON',
    totalRawCount: rows.length,
    records,
    rejectedCount,
    rejectionReasons,
  };
}

function splitCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }

  fields.push(current.trim());
  return fields;
}

export function parseOmmCsv(
  rawText: string,
  sourceGroup: string | null = null
): OmmParseResult {
  if (isEmptyProviderBody(rawText)) {
    return {
      format: 'OMM_CSV',
      totalRawCount: 0,
      records: [],
      rejectedCount: 0,
      rejectionReasons: [],
      emptyMessage: rawText.trim() || 'Empty CSV response from provider.',
    };
  }

  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return {
      format: 'OMM_CSV',
      totalRawCount: 0,
      records: [],
      rejectedCount: 0,
      rejectionReasons: [],
      emptyMessage: 'Empty CSV body.',
    };
  }

  const headers = splitCsvLine(lines[0]).map((h) => h.toUpperCase());
  const requiredHeaders = ['OBJECT_NAME', 'EPOCH', 'MEAN_MOTION', 'ECCENTRICITY', 'INCLINATION', 'NORAD_CAT_ID'];
  const missingHeaders = requiredHeaders.filter((h) => !headers.includes(h));

  if (missingHeaders.length > 0) {
    return {
      format: 'OMM_CSV',
      totalRawCount: Math.max(0, lines.length - 1),
      records: [],
      rejectedCount: 0,
      rejectionReasons: [],
      parseError: `Missing required OMM CSV columns: ${missingHeaders.join(', ')}`,
    };
  }

  if (lines.length === 1) {
    return {
      format: 'OMM_CSV',
      totalRawCount: 0,
      records: [],
      rejectedCount: 0,
      rejectionReasons: [],
      emptyMessage: 'OMM CSV contained headers with zero data rows.',
    };
  }

  const records: OmmElementRecord[] = [];
  const rejectionReasons: string[] = [];
  let rejectedCount = 0;

  for (let i = 1; i < lines.length; i += 1) {
    const cells = splitCsvLine(lines[i]);
    if (cells.length !== headers.length) {
      rejectedCount += 1;
      if (rejectionReasons.length < 5) {
        rejectionReasons.push(`CSV row ${i + 1} column mismatch (${cells.length} != ${headers.length})`);
      }
      continue;
    }

    const rowObj: Record<string, unknown> = {};
    for (let c = 0; c < headers.length; c += 1) {
      rowObj[headers[c]] = cells[c];
    }

    const { record, reason } = validateRawOmmRow(rowObj, 'OMM_CSV', sourceGroup);
    if (record) {
      records.push(record);
    } else {
      rejectedCount += 1;
      if (reason && rejectionReasons.length < 5) rejectionReasons.push(reason);
    }
  }

  return {
    format: 'OMM_CSV',
    totalRawCount: lines.length - 1,
    records,
    rejectedCount,
    rejectionReasons,
  };
}

function decodeAlpha5Norad(rawToken: string): number | null {
  const token = rawToken.trim();
  if (/^\d+$/.test(token)) {
    const n = Number(token);
    return Number.isInteger(n) && n > 0 ? n : null;
  }
  if (/^[A-HJ-NP-Z]\d{4}$/i.test(token)) {
    const alphabet = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    const prefixIdx = alphabet.indexOf(token[0].toUpperCase());
    if (prefixIdx >= 10) {
      return prefixIdx * 10000 + Number(token.slice(1));
    }
  }
  return null;
}

function parseTleIntlDesignator(line1: string): string {
  const raw = line1.slice(9, 17).trim();
  if (raw.length < 5) return raw || 'UNKNOWN';
  const yy = Number(raw.slice(0, 2));
  if (Number.isNaN(yy)) return raw;
  const fullYear = yy >= 57 ? 1900 + yy : 2000 + yy;
  return `${fullYear}-${raw.slice(2)}`;
}

function parseTleEpochIso(line1: string): string | null {
  const yy = Number(line1.slice(18, 20));
  const dayOfYear = Number(line1.slice(20, 32));
  if (!Number.isFinite(yy) || !Number.isFinite(dayOfYear) || dayOfYear <= 0) return null;
  const fullYear = yy >= 57 ? 1900 + yy : 2000 + yy;
  const epochMs = Date.UTC(fullYear, 0, 1) + (dayOfYear - 1) * 86400 * 1000;
  return new Date(epochMs).toISOString();
}

export function parseLegacyTle(
  rawText: string,
  sourceGroup: string | null = null
): OmmParseResult {
  if (isEmptyProviderBody(rawText)) {
    return {
      format: 'TLE',
      totalRawCount: 0,
      records: [],
      rejectedCount: 0,
      rejectionReasons: [],
      emptyMessage: rawText.trim() || 'Empty TLE response from provider.',
    };
  }

  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);

  const records: OmmElementRecord[] = [];
  const rejectionReasons: string[] = [];
  let totalRawCount = 0;
  let rejectedCount = 0;

  let i = 0;
  while (i < lines.length) {
    let name = `OBJECT-${records.length + 1}`;
    let line1 = lines[i].trim();
    let line2 = lines[i + 1]?.trim() ?? '';

    if (!line1.startsWith('1 ') && line2.startsWith('1 ') && lines[i + 2]?.trim().startsWith('2 ')) {
      name = line1;
      line1 = line2;
      line2 = lines[i + 2].trim();
      i += 3;
    } else if (line1.startsWith('1 ') && line2.startsWith('2 ')) {
      i += 2;
    } else {
      i += 1;
      continue;
    }

    totalRawCount += 1;
    if (line1.length < 68 || line2.length < 68) {
      rejectedCount += 1;
      if (rejectionReasons.length < 5) rejectionReasons.push(`Malformed TLE line length for ${name}`);
      continue;
    }

    const noradId = decodeAlpha5Norad(line1.slice(2, 7));
    const epochIso = parseTleEpochIso(line1);
    const inclination = Number(line2.slice(8, 16).trim());
    const raOfAscNode = Number(line2.slice(17, 25).trim());
    const eccentricity = Number(`0.${line2.slice(26, 33).trim()}`);
    const argOfPericenter = Number(line2.slice(34, 42).trim());
    const meanAnomaly = Number(line2.slice(43, 51).trim());
    const meanMotion = Number(line2.slice(52, 63).trim());
    const ndot = Number(line1.slice(33, 43).trim());
    const bstarStr = `${line1[53] === '-' ? '-' : ''}0.${line1.slice(54, 59).trim()}e${line1.slice(59, 61).trim()}`;
    const bstar = Number(bstarStr);

    if (
      noradId === null ||
      !epochIso ||
      !Number.isFinite(inclination) ||
      !Number.isFinite(raOfAscNode) ||
      !Number.isFinite(eccentricity) ||
      !Number.isFinite(argOfPericenter) ||
      !Number.isFinite(meanAnomaly) ||
      !Number.isFinite(meanMotion) ||
      meanMotion <= 0
    ) {
      rejectedCount += 1;
      if (rejectionReasons.length < 5) rejectionReasons.push(`Invalid TLE elements for ${name}`);
      continue;
    }

    records.push({
      objectName: name,
      objectId: parseTleIntlDesignator(line1),
      noradId,
      epochIso,
      meanMotion,
      eccentricity,
      inclination,
      raOfAscNode: ((raOfAscNode % 360) + 360) % 360,
      argOfPericenter: ((argOfPericenter % 360) + 360) % 360,
      meanAnomaly: ((meanAnomaly % 360) + 360) % 360,
      bstar: Number.isFinite(bstar) ? bstar : 0,
      meanMotionDot: Number.isFinite(ndot) ? ndot : 0,
      meanMotionDdot: 0,
      objectTypeRaw: null,
      classificationType: line1[7] || 'U',
      ephemerisType: Number(line1[62]) || 0,
      elementSetNo: Number(line1.slice(64, 68).trim()) || null,
      revAtEpoch: Number(line2.slice(63, 68).trim()) || null,
      sourceGroup,
      rawFormat: 'TLE',
      tleLine1: line1,
      tleLine2: line2,
    });
  }

  if (totalRawCount === 0 && !lines.some((l) => l.startsWith('1 '))) {
    return {
      format: 'TLE',
      totalRawCount: 0,
      records: [],
      rejectedCount: 0,
      rejectionReasons: [],
      parseError: 'Input does not contain valid 1/2 TLE lines.',
    };
  }

  return {
    format: 'TLE',
    totalRawCount,
    records,
    rejectedCount,
    rejectionReasons,
  };
}

function formatTleExponent(value: number): string {
  if (!Number.isFinite(value) || value === 0) return ' 00000-0';
  const sign = value < 0 ? '-' : ' ';
  const abs = Math.abs(value);
  const exp = Math.floor(Math.log10(abs)) + 1;
  const scaled = Math.round(abs * Math.pow(10, 5 - exp));
  const mantissa = String(Math.min(99999, Math.max(0, scaled))).padStart(5, '0');
  const clampedExp = Math.max(-9, Math.min(9, exp));
  const expSign = clampedExp < 0 ? '-' : '+';
  return `${sign}${mantissa}${expSign}${Math.abs(clampedExp)}`;
}

function computeTleChecksum(lineWithoutChecksum: string): number {
  let sum = 0;
  for (let i = 0; i < lineWithoutChecksum.length; i += 1) {
    const ch = lineWithoutChecksum[i];
    if (ch >= '0' && ch <= '9') sum += Number(ch);
    else if (ch === '-') sum += 1;
  }
  return sum % 10;
}

function buildCanonicalTleLines(record: OmmElementRecord): { line1: string; line2: string } {
  if (record.tleLine1 && record.tleLine2) {
    return { line1: record.tleLine1, line2: record.tleLine2 };
  }

  const satNumToken =
    record.noradId <= 99999
      ? String(record.noradId).padStart(5, '0')
      : String(record.noradId % 100000).padStart(5, '0');

  const epochDate = new Date(record.epochIso);
  const year = epochDate.getUTCFullYear();
  const yy = String(year % 100).padStart(2, '0');
  const startOfYear = Date.UTC(year, 0, 1);
  const dayOfYear = (epochDate.getTime() - startOfYear) / 86400000 + 1;
  const dayStr = dayOfYear.toFixed(8).padStart(12, '0');

  const clampedNdot = Math.max(-0.99999999, Math.min(0.99999999, record.meanMotionDot));
  const ndotAbs = Math.abs(clampedNdot).toFixed(8).slice(1);
  const ndotStr = `${clampedNdot < 0 ? '-' : ' '}${ndotAbs}`;
  const nddotStr = formatTleExponent(record.meanMotionDdot);
  const bstarStr = formatTleExponent(record.bstar);

  const intlToken = record.objectId.replace(/[^A-Za-z0-9]/g, '').slice(-8).padEnd(8, ' ');
  const rawLine1 = `1 ${satNumToken}${record.classificationType?.[0] ?? 'U'} ${intlToken} ${yy}${dayStr} ${ndotStr} ${nddotStr} ${bstarStr} 0  999`;
  const line1 = `${rawLine1.slice(0, 68).padEnd(68, ' ')}${computeTleChecksum(rawLine1.slice(0, 68).padEnd(68, ' '))}`;

  const incStr = record.inclination.toFixed(4).padStart(8, ' ');
  const raanStr = record.raOfAscNode.toFixed(4).padStart(8, ' ');
  const eccStr = Math.round(record.eccentricity * 1e7)
    .toString()
    .padStart(7, '0')
    .slice(0, 7);
  const argpStr = record.argOfPericenter.toFixed(4).padStart(8, ' ');
  const maStr = record.meanAnomaly.toFixed(4).padStart(8, ' ');
  const mmStr = record.meanMotion.toFixed(8).padStart(11, ' ');
  const revStr = String((record.revAtEpoch ?? 1) % 100000).padStart(5, '0');

  const rawLine2 = `2 ${satNumToken} ${incStr} ${raanStr} ${eccStr} ${argpStr} ${maStr} ${mmStr}${revStr}`;
  const line2 = `${rawLine2.slice(0, 68).padEnd(68, ' ')}${computeTleChecksum(rawLine2.slice(0, 68).padEnd(68, ' '))}`;

  return { line1, line2 };
}

export function ommRecordToSatRec(record: OmmElementRecord): {
  satrec: satellite.SatRec;
  line1: string;
  line2: string;
} | null {
  const { line1, line2 } = buildCanonicalTleLines(record);
  const satrec = satellite.twoline2satrec(line1, line2);
  satrec.satnum = String(record.noradId);
  if (satrec.error !== 0 || !Number.isFinite(satrec.no) || satrec.no <= 0) {
    return null;
  }
  return { satrec, line1, line2 };
}
