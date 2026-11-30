// Progress visuals for the dashboard (T31). The numbers are always written out
// next to the bars, so the bars never carry information on their own.

const pct = (part, total) => (total > 0 ? (part * 100) / total : 0)

// One ratio against its total: solved / total
export function Meter({ solved, total, label }) {
  const percent = total > 0 ? Math.floor((solved * 100) / total) : 0
  return (
    <div
      className="meter"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-valuetext={`${solved} of ${total} solved`}
    >
      <div className="meter-fill" style={{ width: `${pct(solved, total)}%` }} />
    </div>
  )
}

// One whole split into solved / in progress / not started
export function StatusBar({ solved, inProgress, total, label }) {
  const segments = [
    { key: 'solved', count: solved, text: 'solved' },
    { key: 'in-progress', count: inProgress, text: 'in progress' },
    { key: 'not-started', count: total - solved - inProgress, text: 'not started' },
  ].filter((segment) => segment.count > 0)

  return (
    <div
      className="status-bar"
      role="img"
      aria-label={`${label}: ${solved} solved, ${inProgress} in progress, ${total - solved - inProgress} not started`}
    >
      {segments.map((segment) => (
        <div
          key={segment.key}
          className={`status-bar-segment status-bar-${segment.key}`}
          style={{ flex: `${segment.count} 1 0` }}
          title={`${segment.count} ${segment.text}`}
        />
      ))}
    </div>
  )
}

export function StatusLegend() {
  return (
    <ul className="status-legend" aria-hidden="true">
      <li><span className="swatch swatch-solved" />Solved</li>
      <li><span className="swatch swatch-in-progress" />In progress</li>
      <li><span className="swatch swatch-not-started" />Not started</li>
    </ul>
  )
}
