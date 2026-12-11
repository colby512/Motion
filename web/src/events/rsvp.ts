export const RSVP_CHOICES = [
  { value: 'going', label: 'Going' },
  { value: 'not_going', label: "Can't make it" },
] as const;

export type RsvpStatus = (typeof RSVP_CHOICES)[number]['value'];
export type EventDetails = { title: string; place_name: string; starts_at: string };

export function formatEventDate(startsAt: string) {
  return new Date(startsAt).toLocaleString(undefined, {
    dateStyle: 'medium', timeStyle: 'short',
  });
}
