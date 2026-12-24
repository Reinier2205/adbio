// True on a phone or tablet that can hand things to other apps.
export const hasShareSheet = Boolean(navigator.share) && matchMedia('(pointer: coarse)').matches;
