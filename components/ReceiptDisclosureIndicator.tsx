/** A fixed-size icon avoids font-dependent baseline differences between views. */
export default function ReceiptDisclosureIndicator({expanded, className = ''}: {expanded: boolean; className?: string}) {
  return <svg className={`receipt-disclosure-icon ${className}`.trim()} width="10" height="10" viewBox="0 0 12 12"
    fill="currentColor" aria-hidden="true" focusable="false">
    <path d={expanded ? 'M2 8 6 4 10 8Z' : 'M2 4 6 8 10 4Z'}/>
  </svg>;
}
