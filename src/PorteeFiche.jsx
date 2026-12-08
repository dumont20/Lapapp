import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { QRCodeSVG } from 'qrcode.react'
import { db } from './db'
import { formatJour, statsPortee, libelle } from './utils'

export default function PorteeFiche({ id, onRetour }) {
  const [nombre, setNombre] = useState('')
  const [date, setDate] = useState(new Date().toLocaleDateString('en-CA'))
  const [erreur, setErreur] = useState('')

  const donnees = useLiveQuery(
    async () => {
      const p = await db.portees.get(id)
      if (!p) return false
      const mere = await db.objects.get(p.mereId)
      const pere = p.pereId ? await db.objects.get(p.pereId) : null
      return { p, mere, pere }
    },
    [id],
    null
  )

  if (donnees === null) return null

  if (donnees === false) {
    return (
      <div>
        <button className="btn-secondaire" onClick={onRetour}>
          ← Retour
        </button>
        <p>Portée introuvable.</p>
      </div>
    )
  }

  const { p, mere, pere } = donnees
  const { morts, vivants, taux } = statsPortee(p)

  async function ajouterDeces(e) {
    e.preventDefault()
    const n = parseInt(nombre, 10)
    if (isNaN(n) || n < 1) {
      setErreur('Entre un nombre valide.')
      return
    }
    if (n > vivants) {
      setErreur(`Il ne reste que ${vivants} vivant(s).`)
      return
    }
    await db.portees.update(id, {
      morts: [...(p.morts || []), { date, nombre: n }],
    })
    setNombre('')
    setErreur('')
  }

  async function supprimerDeces(index) {
    await db.portees.update(id, {
      morts: (p.morts || []).filter((_, i) => i !== index),
    })
  }

  async function supprimerPortee() {
    if (!window.confirm('Supprimer cette portée ?')) return
    await db.portees.delete(id)
    onRetour()
  }

  const texteQr = [
    `Portée : ${p.nom}`,
    `Mère : ${libelle(mere)}${mere?.type ? ` (${mere.type})` : ''}`,
    ...(pere ? [`Père : ${libelle(pere)}`] : []),
    `Naissance : ${formatJour(p.dateNaissance)}`,
    `Nés : ${p.nes}`,
    `Décès : ${morts}`,
    `Vivants : ${vivants}`,
    `Mortalité : ${taux} %`,
  ].join('\n')

  const carte = {
    background: '#f0fdf4',
    border: '1px solid #bbf7d0',
    borderRadius: 10,
    padding: 10,
    textAlign: 'center',
  }

  return (
    <div>
      <button className="btn-secondaire" onClick={onRetour}>
        ← Retour
      </button>
      <h1 style={{ marginTop: 12 }}>{p.nom}</h1>
      <p>
        Portée de <strong>{libelle(mere)}</strong>
        {mere?.type && ` (${mere.type})`}
        {pere && (
          <>
            {' '}
            – père : <strong>{libelle(pere)}</strong>
          </>
        )}{' '}
        – née le {formatJour(p.dateNaissance)}
      </p>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, 1fr)',
          gap: 8,
          margin: '12px 0',
        }}
      >
        <div style={carte}>
          Nés
          <br />
          <strong style={{ fontSize: 22 }}>{p.nes}</strong>
        </div>
        <div style={carte}>
          Vivants
          <br />
          <strong style={{ fontSize: 22 }}>{vivants}</strong>
        </div>
        <div style={carte}>
          Décédés
          <br />
          <strong style={{ fontSize: 22 }}>{morts}</strong>
        </div>
        <div
          style={{
            ...carte,
            background: taux >= 20 ? '#fef2f2' : '#f0fdf4',
            borderColor: taux >= 20 ? '#fecaca' : '#bbf7d0',
          }}
        >
          Mortalité
          <br />
          <strong
            style={{ fontSize: 22, color: taux >= 20 ? '#b91c1c' : 'inherit' }}
          >
            {taux} %
          </strong>
        </div>
      </div>

      <h2>Décès</h2>
      <form onSubmit={ajouterDeces}>
        <input
          type="number"
          min="1"
          inputMode="numeric"
          placeholder="Nombre de décès"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
        />
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        <button type="submit">Enregistrer</button>
      </form>
      {erreur && <p style={{ color: '#b91c1c' }}>{erreur}</p>}
      <ul>
        {(p.morts || []).map((m, i) => (
          <li key={i} className="ligne">
            <span>
              {formatJour(m.date)} : <strong>{m.nombre}</strong> décédé(s)
            </span>
            <button className="btn-danger" onClick={() => supprimerDeces(i)}>
              Supprimer
            </button>
          </li>
        ))}
      </ul>
      {(p.morts || []).length === 0 && <p>Aucun décès enregistré.</p>}

      <h2>QR code de la portée</h2>
      <div className="zone-qr">
        <QRCodeSVG value={texteQr} size={170} />
        <p>
          <strong>{p.nom}</strong>
        </p>
      </div>
      <button className="btn-secondaire" onClick={() => window.print()}>
        Imprimer l'étiquette
      </button>
      <p>
        <small>
          Le QR contient le texte des informations actuelles. Réimprime-le
          après de nouveaux décès.
        </small>
      </p>

      <h2>Gestion</h2>
      <button className="btn-danger" onClick={supprimerPortee}>
        Supprimer la portée
      </button>
    </div>
  )
}