import Link from "next/link";
export default function LibraryBrand({ linked = true }: { linked?: boolean }) {
  const content = <>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M12 6.5C9 4.5 5.5 4 2.5 5v14c3-1 6.5-.5 9.5 1.5 3-2 6.5-2.5 9.5-1.5V5c-3-1-6.5-.5-9.5 1.5Z" /><path d="M12 6.5v14" />
    </svg>University Library
  </>;
  return linked ? <Link href="/" className="checkout-brand">{content}</Link> : <div className="checkout-brand">{content}</div>;
}
