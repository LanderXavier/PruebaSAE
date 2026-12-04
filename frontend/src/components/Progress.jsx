import { HEALTH_LABELS } from '../api'

// Barra de avance con el porcentaje visible. health pinta la barra según el ritmo (ver scheduleHealth);
// el estado también se anuncia en texto para no depender solo del color.
export default function Progress({ value, label, health = 'neutral' }) {
  const status = HEALTH_LABELS[health]
  return (
    <div className={`progress health-${health}`}>
      <div
        className="progress-track"
        role="progressbar"
        aria-label={label}
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuetext={status ? `${value}%, ${status.toLowerCase()}` : `${value}%`}
      >
        <div className="progress-fill" style={{ width: `${value}%` }} />
      </div>
      <span className="progress-value num">{value}%</span>
    </div>
  )
}

export function HealthLabel({ health }) {
  if (health !== 'risk' && health !== 'late') return null
  return <span className={`health-label health-label-${health}`}>{HEALTH_LABELS[health]}</span>
}
