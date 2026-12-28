import {
  isCrossEventProgram,
  isTotwProgram,
  programEventLabel,
  sortProgramFacets,
} from '@/lib/catalog/programs';
import type { FacetValue, PlayerListQuery } from '@/lib/domain/query';

export const PLAYER_SORT_OPTIONS: Array<{
  value: PlayerListQuery['sort'];
  label: string;
}> = [
  { value: 'rating_desc', label: 'Highest rating' },
  { value: 'added_desc', label: 'Newest added' },
];

export function formatProgramFacetLabel(programId: string): string {
  return programEventLabel(programId);
}

export function toggleListValue(values: string[], value: string): string[] {
  return values.includes(value)
    ? values.filter((item) => item !== value)
    : [...values, value];
}

/** FCMHub-style tactical pitch rows (centered top-to-bottom: attack -> GK). */
export const POSITION_PITCH_ROWS: readonly (readonly string[])[] = [
  ['LW', 'ST', 'CF', 'RW'],
  ['LM', 'CAM', 'RM'],
  ['CM', 'CDM'],
  ['LWB', 'RWB'],
  ['LB', 'CB', 'RB'],
  ['GK'],
];

const KNOWN_POSITIONS = new Set(POSITION_PITCH_ROWS.flat());

export function positionPitchRows(extraValues: string[] = []): string[][] {
  const rows = POSITION_PITCH_ROWS.map((row) => [...row]);
  const extras = [
    ...new Set(extraValues.filter((value) => !KNOWN_POSITIONS.has(value))),
  ].sort((a, b) => a.localeCompare(b));
  if (extras.length > 0) {
    rows.push(extras);
  }
  return rows;
}

/**
 * Major seasonal promo events shown in the horizontal quick-filter navbar
 * above `/players`: keeps current newest-first order, excludes TOTW and
 * cross-event Icon/Hero/Classic pools.
 */
export function quickNavProgramFacets(
  options: readonly FacetValue[],
  limit = 15,
): FacetValue[] {
  return sortProgramFacets([...options])
    .filter(
      (option) =>
        !isCrossEventProgram(option.value) && !isTotwProgram(option.value),
    )
    .slice(0, limit);
}
