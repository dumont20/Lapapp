import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import SelectEspece from './SelectEspece'
import { libelle } from './utils'

export default function PeseeGroupee({ onRetour }) {
  const [filtre, setFiltre] = useState('')
  const [valeurs, setValeurs] = useState({})
  const [message, setMessage] = useState('')

  const objets = useLiveQuery(() => db.objects.toArray(), [])
  const derniers = useLiveQuery(async () => {
    const toutes = await db.entries
      .where('kind')
      .equals('poids')
      .sortBy('recordedAt')
    const map = {}
    toutes.forEach((e) => {
      map[e.objectId] = e.valeurNum
    })
    return map
  }, [])

  const liste = (objets || []).filter((o) => !filtre || o.type === filtre)

  async function enregistrer() {
    const maintenant = new Date().toISOString()
    const lignes = Object.entries(valeurs)
      .map(([id, v]) => ({
        id: Number(id),
        v: parseFloat(String(v).replace(',', '.')),
      }))
      .filter((l) => !isNaN(l.v) && liste.some((o) => o.id === l.id))
    if (lignes.length === 0) {
      setMessage('Aucun poids saisi.')
      return
    }
    await db.entries.bulkAdd(
      lignes.map((l) => ({
        objectId: l.id,
        kind: 'poids',
        valeurNum: l.v,
        recordedAt: maintenant,
      }))
    )
    setValeurs({})
    setMessage(`${lignes.length} pesée(s) enregistrée(s).`)
  }

  return (
    <div>
      <button className="btn-secondaire" onClick={onRetour}>
        ← Retour
      </button>
      <h1 style={{ marginTop: 12 }}>Pesée groupée</h1>
      <SelectEspece value={filtre} onChange={setFiltre} tous />
      {message && <p style={{ color: '#166534' }}>✅ {message}</p>}
      <ul>
        {liste.map((o) => (
          <li key={o.id} className="ligne">
            <span>
              <strong>{libelle(o)}</strong> – {o.type}
              {o.sexe && o.sexe !== 'Inconnu' && ` – ${o.sexe}`}
              {derniers?.[o.id] !== undefined && (
                <small style={{ display: 'block', color: '#6b7280' }}>
                  Dernier poids : {derniers[o.id]} kg
                </small>
              )}
            </span>
            <input
              style={{ width: 90 }}
              inputMode="decimal"
              placeholder="kg"
              value={valeurs[o.id] || ''}
              onChange={(e) =>
                setValeurs({ ...valeurs, [o.id]: e.target.value })
              }
            />
          </li>
        ))}
      </ul>
      {liste.length === 0 && <p>Aucun animal.</p>}
      <button onClick={enregistrer}>Enregistrer tout</button>
    </div>
  )
}