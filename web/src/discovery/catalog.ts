import { filterFields } from './filters.ts';

const listingFields = ['id', 'title', 'schedule', 'description', ...filterFields.map(({ key }) => key)] as const;
type Listing = Record<(typeof listingFields)[number], string>;

function isListing(value: unknown): value is Listing {
  return typeof value === 'object' && value !== null && listingFields.every(key => {
    const field = (value as Record<string, unknown>)[key];
    return typeof field === 'string' && field.trim() !== '';
  });
}

export function parseCatalog(source: string): Listing[] {
  const listings: unknown = JSON.parse(source);
  if (!Array.isArray(listings) || !listings.every(isListing)) {
    throw new Error('Invalid discovery catalog');
  }
  return listings;
}
