// Barra de avance con el porcentaje visible; label la describe para lectores de pantalla
export default function Progress({ value, label }) {
  return (
    <div className="progress">
      <div className="progress-track" role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
        <div className="progress-fill" style={{ width: `${value}%` }} />
      </div>
      <span className="progress-value num">{value}%</span>
    </div>
  )
}
