export const filterFields = [
  { key: 'interest', label: 'Interest', any: 'Any interest' },
  { key: 'time', label: 'Time', any: 'Any time' },
  { key: 'distance', label: 'Distance band', any: 'Any distance' },
  { key: 'skill', label: 'Skill level', any: 'Any skill level' },
] as const;

type FilterKey = (typeof filterFields)[number]['key'];
type Filters = Record<FilterKey, string>;

export const emptyFilters: Filters = { interest: '', time: '', distance: '', skill: '' };

export function filterListings<T extends Filters>(listings: readonly T[], filters: Filters): T[] {
  return listings.filter(listing => filterFields.every(({ key }) =>
    !filters[key] || listing[key] === filters[key],
  ));
}
