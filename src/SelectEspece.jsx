import { GROUPES } from './especes'

export default function SelectEspece({ value, onChange, tous }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      {tous && <option value="">Toutes les espèces</option>}
      {Object.entries(GROUPES).map(([groupe, liste]) => (
        <optgroup key={groupe} label={groupe}>
          {liste.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </optgroup>
      ))}
    </select>
  )
}