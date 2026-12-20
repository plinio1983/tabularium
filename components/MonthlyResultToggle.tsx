export default function MonthlyResultToggle({net, onChange}: {net: boolean; onChange: (net: boolean) => void}) {
  return <div className="trend-mode-toggle report-sliding-toggle quarter-report-result-toggle" role="group" aria-label="Risultato mensile">
    <button type="button" className={`trend-mode-button${!net ? ' is-active' : ''}`} aria-pressed={!net} onClick={() => onChange(false)}>Lordo</button>
    <button type="button" className={`trend-mode-button${net ? ' is-active' : ''}`} aria-pressed={net} onClick={() => onChange(true)}>Netto</button>
  </div>;
}
