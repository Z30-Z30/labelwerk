/** The Labelwerk mark: a label with a barcode. Same drawing as the app icon and the favicon. */
export function Logo({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 512 512" width={size} height={size} className={className} aria-hidden="true">
      <rect width="512" height="512" rx="112" fill="#2563eb" />
      <rect x="56" y="132" width="400" height="248" rx="18" fill="#ffffff" />
      <rect x="95" y="182" width="22" height="148" fill="#111827" />
      <rect x="130" y="182" width="14" height="148" fill="#111827" />
      <rect x="156" y="182" width="34" height="148" fill="#111827" />
      <rect x="200" y="182" width="12" height="148" fill="#111827" />
      <rect x="224" y="182" width="26" height="148" fill="#111827" />
      <rect x="260" y="182" width="12" height="148" fill="#111827" />
      <rect x="284" y="182" width="34" height="148" fill="#111827" />
      <rect x="332" y="182" width="12" height="148" fill="#111827" />
      <rect x="356" y="182" width="20" height="148" fill="#111827" />
      <rect x="390" y="182" width="26" height="148" fill="#111827" />
    </svg>
  )
}
