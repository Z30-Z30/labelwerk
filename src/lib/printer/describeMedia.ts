import type { LoadedMedia } from './labels'

/** "62 mm endlos" / "29 x 90 mm gestanzt" — the roll as the printer reports it */
export function describeMedia(media: LoadedMedia, t: (key: string) => string): string {
  return media.type === 'die-cut'
    ? `${media.widthMm} x ${media.lengthMm} mm ${t('printDialog.dieCut')}`
    : `${media.widthMm} mm ${t('printDialog.continuous')}`
}

/** True when the printer is connected but reports no usable roll */
export function isNoMedia(media: LoadedMedia): boolean {
  return media.type === 'unknown' || media.widthMm === 0
}
