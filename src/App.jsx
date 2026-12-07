import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'

const TYPES = ['Lapin', 'Aulacode', 'Poule', 'Chèvre', 'Autre']
const EVENEMENTS = ['Vaccination', 'Sevrage', 'Saillie', 'Mise bas', 'Autre']

function formatDate(iso) {
  return new Date(iso).toLocaleString('fr-FR', {
    dateStyle: 'short',
    timeStyle: 'short',
  })
}

function formatJour(jour) {
  return new Date(jour + 'T12:00:00').toLocaleDateString('fr-FR')
}

function Fiche({ id, onRetour }) {
  const [poids, setPoids] = useState('')
  const [evType, setEvType] = useState('Vaccination')
  const [evDate, setEvDate] = useState('')

  const objet = useLiveQuery(() => db.objects.get(id), [id])
  const pesees = useLiveQuery(
    () =>
      db.entries
        .where('objectId')
        .equals(id)
        .filter((e) => e.kind === 'poids')
        .reverse()
        .sortBy('recordedAt'),
    [id]
  )
  const evenements = useLiveQuery(
    () => db.events.where('objectId').equals(id).sortBy('datePrevue'),
    [id]
  )

  async function ajouterPoids(e) {
    e.preventDefault()
    const valeur = parseFloat(poids.replace(',', '.'))
    if (isNaN(valeur)) return
    await db.entries.add({
      objectId: id,
      kind: 'poids',
      valeurNum: valeur,
      recordedAt: new Date().toISOString(),
    })
    setPoids('')
  }

  async function supprimerPesee(entryId) {
    await db.entries.delete(entryId)
  }

  async function ajouterEvenement(e) {
    e.preventDefault()
    if (!evDate) return
    await db.events.add({
      objectId: id,
      kind: evType,
      datePrevue: evDate,
      statut: 'à faire',
    })
    if (evType === 'Saillie' && objet.type === 'Lapin') {
      const d = new Date(evDate + 'T12:00:00')
      d.setDate(d.getDate() + 31)
      await db.events.add({
        objectId: id,
        kind: 'Mise bas prévue',
        datePrevue: d.toISOString().slice(0, 10),
        statut: 'à faire',
      })
    }
    setEvDate('')
  }

  async function terminerEvenement(evId) {
    await db.events.update(evId, {
      statut: 'fait',
      dateRealisee: new Date().toISOString(),
    })
  }

  async function supprimerEvenement(evId) {
    await db.events.delete(evId)
  }

  const donnees = (pesees || [])
    .slice()
    .reverse()
    .map((p) => ({
      date: new Date(p.recordedAt).toLocaleDateString('fr-FR', {
        day: '2-digit',
        month: '2-digit',
      }),
      poids: p.valeurNum,
    }))

  if (!objet) return null

  return (
    <div>
      <button className="btn-secondaire" onClick={onRetour}>
        ← Retour
      </button>
      <h1 style={{ marginTop: 12 }}>{objet.nom}</h1>
      <p>
        {objet.type}
        {objet.categorie && ` – ${objet.categorie}`}
      </p>

      <h2>Poids</h2>
      <form onSubmit={ajouterPoids}>
        <input
          placeholder="Poids en kg (ex. 2,5)"
          value={poids}
          onChange={(e) => setPoids(e.target.value)}
        />
        <button type="submit">Enregistrer</button>
      </form>

      {donnees.length > 1 && (
        <div style={{ width: '100%', height: 250 }}>
          <ResponsiveContainer>
            <LineChart data={donnees}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" />
              <YAxis domain={['auto', 'auto']} unit=" kg" />
              <Tooltip />
              <Line type="monotone" dataKey="poids" stroke="#15803d" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      <ul>
        {pesees?.map((p) => (
          <li key={p.id} className="ligne">
            <span>
              {formatDate(p.recordedAt)} : <strong>{p.valeurNum} kg</strong>
            </span>
            <button
              className="btn-danger"
              onClick={() => supprimerPesee(p.id)}
            >
              Supprimer
            </button>
          </li>
        ))}
      </ul>
      {pesees?.length === 0 && <p>Aucune pesée pour le moment.</p>}

      <h2>Événements</h2>
      <form onSubmit={ajouterEvenement}>
        <select value={evType} onChange={(e) => setEvType(e.target.value)}>
          {EVENEMENTS.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <input
          type="date"
          value={evDate}
          onChange={(e) => setEvDate(e.target.value)}
        />
        <button type="submit">Ajouter</button>
      </form>

      <ul>
        {evenements?.map((ev) => (
          <li key={ev.id} className="ligne">
            <span>
              {formatJour(ev.datePrevue)} : <strong>{ev.kind}</strong> (
              {ev.statut})
            </span>
            <span>
              {ev.statut === 'à faire' && (
                <button onClick={() => terminerEvenement(ev.id)}>Fait</button>
              )}
              <button
                className="btn-danger"
                onClick={() => supprimerEvenement(ev.id)}
              >
                Supprimer
              </button>
            </span>
          </li>
        ))}
      </ul>
      {evenements?.length === 0 && <p>Aucun événement.</p>}
    </div>
  )
}

export default function App() {
  const [nom, setNom] = useState('')
  const [type, setType] = useState('Lapin')
  const [categorie, setCategorie] = useState('')
  const [selection, setSelection] = useState(null)

  const objets = useLiveQuery(() => db.objects.toArray(), [])

  const aujourdhui = new Date().toLocaleDateString('en-CA')

  const aFaire = useLiveQuery(async () => {
    const limite = new Date(Date.now() + 7 * 86400000).toLocaleDateString(
      'en-CA'
    )
    const evs = await db.events
      .where('statut')
      .equals('à faire')
      .filter((e) => e.datePrevue <= limite)
      .toArray()
    const objs = await db.objects.toArray()
    return evs
      .map((e) => ({
        ...e,
        nom: objs.find((o) => o.id === e.objectId)?.nom || '?',
      }))
      .sort((a, b) => a.datePrevue.localeCompare(b.datePrevue))
  }, [])

  const alertes = useLiveQuery(async () => {
    const objs = await db.objects.toArray()
    const res = []
    for (const o of objs) {
      const p = await db.entries
        .where('objectId')
        .equals(o.id)
        .filter((e) => e.kind === 'poids')
        .sortBy('recordedAt')
      if (p.length >= 2) {
        const dernier = p[p.length - 1]
        const precedent = p[p.length - 2]
        const baisse =
          ((precedent.valeurNum - dernier.valeurNum) / precedent.valeurNum) *
          100
        if (baisse > 10) {
          res.push({
            id: o.id,
            nom: o.nom,
            type: o.type,
            categorie: o.categorie,
            avant: precedent.valeurNum,
            apres: dernier.valeurNum,
            dateAvant: precedent.recordedAt,
            dateApres: dernier.recordedAt,
            baisseKg: +(precedent.valeurNum - dernier.valeurNum).toFixed(2),
            baissePct: Math.round(baisse),
          })
        }
      }
    }
    return res
  }, [])

  async function ajouter(e) {
    e.preventDefault()
    if (!nom.trim()) return
    await db.objects.add({
      nom: nom.trim(),
      type,
      categorie: categorie.trim(),
      creeLe: new Date().toISOString(),
    })
    setNom('')
    setCategorie('')
  }

  async function supprimer(id) {
    await db.entries.where('objectId').equals(id).delete()
    await db.events.where('objectId').equals(id).delete()
    await db.objects.delete(id)
  }

  return (
    <div style={{ maxWidth: 500, margin: '0 auto', padding: 16 }}>
      {selection ? (
        <Fiche id={selection} onRetour={() => setSelection(null)} />
      ) : (
        <>
          <h1>Mes animaux</h1>

          <h2>À faire</h2>
          {alertes?.map((a) => (
            <p key={a.id} style={{ color: '#b91c1c' }}>
              ⚠️ <strong>{a.nom}</strong> ({a.type}
              {a.categorie && ` – ${a.categorie}`}) : perte de poids,{' '}
              {a.avant} kg → {a.apres} kg (−{a.baisseKg} kg, −{a.baissePct} %)
              entre le {new Date(a.dateAvant).toLocaleDateString('fr-FR')} et
              le {new Date(a.dateApres).toLocaleDateString('fr-FR')}
            </p>
          ))}
          {aFaire?.length === 0 && alertes?.length === 0 && (
            <p>Rien à faire pour le moment.</p>
          )}
          <ul>
            {aFaire?.map((ev) => (
              <li
                key={ev.id}
                className="ligne"
                style={{
                  color: ev.datePrevue < aujourdhui ? '#b91c1c' : 'inherit',
                }}
              >
                <span>
                  {formatJour(ev.datePrevue)} : <strong>{ev.kind}</strong> –{' '}
                  {ev.nom}
                  {ev.datePrevue < aujourdhui && ' (en retard)'}
                </span>
                <button
                  onClick={() =>
                    db.events.update(ev.id, {
                      statut: 'fait',
                      dateRealisee: new Date().toISOString(),
                    })
                  }
                >
                  Fait
                </button>
              </li>
            ))}
          </ul>

          <h2>Ajouter un animal</h2>
          <form onSubmit={ajouter}>
            <input
              placeholder="Nom ou numéro"
              value={nom}
              onChange={(e) => setNom(e.target.value)}
            />
            <select value={type} onChange={(e) => setType(e.target.value)}>
              {TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            <input
              placeholder="Catégorie (ex. Reproducteur)"
              value={categorie}
              onChange={(e) => setCategorie(e.target.value)}
            />
            <button type="submit">Ajouter</button>
          </form>

          <h2>Liste</h2>
          <ul>
            {objets?.map((o) => (
              <li key={o.id} className="ligne">
                <button className="btn-animal" onClick={() => setSelection(o.id)}>
                  {o.nom} – {o.type}
                  {o.categorie && ` – ${o.categorie}`}
                </button>
                <button className="btn-danger" onClick={() => supprimer(o.id)}>
                  Supprimer
                </button>
              </li>
            ))}
          </ul>
          {objets?.length === 0 && <p>Aucun animal enregistré.</p>}
        </>
      )}
    </div>
  )
}