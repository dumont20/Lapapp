import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { QRCodeSVG } from 'qrcode.react'
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'
import { db } from './db'
import { GROUPES, SEXES } from './especes'
import './impression.css'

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

function statsPortee(p) {
  const morts = (p.morts || []).reduce((somme, m) => somme + m.nombre, 0)
  const vivants = p.nes - morts
  const taux = p.nes ? Math.round((morts / p.nes) * 1000) / 10 : 0
  return { morts, vivants, taux }
}

function SelectEspece({ value, onChange, tous }) {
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

function PeseeGroupee({ onRetour }) {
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
              <strong>{o.nom}</strong> – {o.type}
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

function PorteeFiche({ id, onRetour }) {
  const [nombre, setNombre] = useState('')
  const [date, setDate] = useState(new Date().toLocaleDateString('en-CA'))
  const [erreur, setErreur] = useState('')

  const donnees = useLiveQuery(
    async () => {
      const p = await db.portees.get(id)
      if (!p) return false
      const mere = await db.objects.get(p.mereId)
      return { p, mere }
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

  const { p, mere } = donnees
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
    `Mère : ${mere?.nom || '?'}${mere?.type ? ` (${mere.type})` : ''}`,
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
        Portée de <strong>{mere?.nom || '?'}</strong>
        {mere?.type && ` (${mere.type})`} – née le{' '}
        {formatJour(p.dateNaissance)}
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

function Fiche({ id, onRetour, onOpenPortee, miseBasInit }) {
  const [poids, setPoids] = useState('')
  const [evType, setEvType] = useState('Vaccination')
  const [evDate, setEvDate] = useState('')
  const [miseBasEv, setMiseBasEv] = useState(miseBasInit || null)
  const [nbNes, setNbNes] = useState('')
  const [nomPortee, setNomPortee] = useState('')
  const [dateNaiss, setDateNaiss] = useState(
    new Date().toLocaleDateString('en-CA')
  )

  const objet = useLiveQuery(
    async () => (await db.objects.get(id)) ?? false,
    [id],
    null
  )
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
  const portees = useLiveQuery(
    () => db.portees.where('mereId').equals(id).toArray(),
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

  function cliquerFait(ev) {
    if (ev.kind.startsWith('Mise bas')) {
      setMiseBasEv(ev)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } else {
      terminerEvenement(ev.id)
    }
  }

  async function validerMiseBas(e) {
    e.preventDefault()
    const n = parseInt(nbNes, 10)
    if (isNaN(n) || n < 1) return
    await db.portees.add({
      mereId: id,
      nom: nomPortee.trim(),
      dateNaissance: dateNaiss,
      nes: n,
      morts: [],
      creeLe: new Date().toISOString(),
    })
    if (miseBasEv && miseBasEv.id) {
      await terminerEvenement(miseBasEv.id)
    }
    setMiseBasEv(null)
    setNbNes('')
    setNomPortee('')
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

  if (objet === null) return null

  if (objet === false) {
    return (
      <div>
        <button className="btn-secondaire" onClick={onRetour}>
          ← Retour
        </button>
        <p>Animal introuvable sur cet appareil.</p>
      </div>
    )
  }

  const lienQr = `${window.location.origin}/#animal-${id}`

  return (
    <div>
      <button className="btn-secondaire" onClick={onRetour}>
        ← Retour
      </button>
      <h1 style={{ marginTop: 12 }}>{objet.nom}</h1>
      <p>
        {objet.type}
        {objet.sexe && objet.sexe !== 'Inconnu' && ` – ${objet.sexe}`}
        {objet.categorie && ` – ${objet.categorie}`}
        {objet.naissance && ` – né(e) le ${formatJour(objet.naissance)}`}
      </p>

      {miseBasEv && (
        <form
          onSubmit={validerMiseBas}
          style={{
            background: '#f0fdf4',
            border: '1px solid #86efac',
            borderRadius: 10,
            padding: 12,
            margin: '12px 0',
          }}
        >
          <p>
            <strong>Mise bas : combien de petits sont nés ?</strong>
          </p>
          <input
            type="number"
            min="1"
            inputMode="numeric"
            required
            placeholder="Nombre de petits nés"
            value={nbNes}
            onChange={(e) => setNbNes(e.target.value)}
          />
          <input
            required
            placeholder="Nom de la portée"
            value={nomPortee}
            onChange={(e) => setNomPortee(e.target.value)}
          />
          <label style={{ display: 'block', margin: '4px 0' }}>
            Date de naissance{' '}
            <input
              type="date"
              required
              value={dateNaiss}
              onChange={(e) => setDateNaiss(e.target.value)}
            />
          </label>
          <button type="submit">Enregistrer la portée</button>
          <button
            type="button"
            className="btn-secondaire"
            onClick={() => setMiseBasEv(null)}
          >
            Annuler
          </button>
        </form>
      )}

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
                <button onClick={() => cliquerFait(ev)}>Fait</button>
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

      <h2>Portées</h2>
      <ul>
        {portees?.map((p) => {
          const s = statsPortee(p)
          return (
            <li key={p.id} className="ligne">
              <button className="btn-animal" onClick={() => onOpenPortee(p.id)}>
                {p.nom} – {formatJour(p.dateNaissance)} – {s.vivants}/{p.nes}{' '}
                vivants
              </button>
            </li>
          )
        })}
      </ul>
      {portees?.length === 0 && <p>Aucune portée enregistrée.</p>}
      <button
        className="btn-secondaire"
        onClick={() => {
          setMiseBasEv({})
          window.scrollTo({ top: 0, behavior: 'smooth' })
        }}
      >
        ＋ Nouvelle portée
      </button>

      <h2>QR code</h2>
      <div className="zone-qr">
        <QRCodeSVG value={lienQr} size={160} />
        <p>
          <strong>{objet.nom}</strong> – {objet.type}
        </p>
      </div>
      <button className="btn-secondaire" onClick={() => window.print()}>
        Imprimer l'étiquette
      </button>
    </div>
  )
}

export default function App() {
  const [nom, setNom] = useState('')
  const [type, setType] = useState('Lapin')
  const [sexe, setSexe] = useState('Inconnu')
  const [naissance, setNaissance] = useState('')
  const [categorie, setCategorie] = useState('')
  const [vue, setVue] = useState('accueil')
  const [porteeSel, setPorteeSel] = useState(null)
  const [miseBasInit, setMiseBasInit] = useState(null)
  const [selection, setSelection] = useState(() => {
    const m = window.location.hash.match(/^#animal-(\d+)$/)
    return m ? Number(m[1]) : null
  })

  function ouvrir(id) {
    setSelection(id)
    window.history.replaceState(null, '', '#animal-' + id)
  }

  function retour() {
    setSelection(null)
    setMiseBasInit(null)
    window.history.replaceState(null, '', window.location.pathname)
  }

  function ouvrirPortee(id) {
    setPorteeSel(id)
    window.scrollTo(0, 0)
  }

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
      sexe,
      naissance: naissance || null,
      categorie: categorie.trim(),
      creeLe: new Date().toISOString(),
    })
    setNom('')
    setCategorie('')
    setNaissance('')
    setSexe('Inconnu')
  }

  async function supprimer(id) {
    await db.entries.where('objectId').equals(id).delete()
    await db.events.where('objectId').equals(id).delete()
    await db.portees.where('mereId').equals(id).delete()
    await db.objects.delete(id)
  }

  return (
    <div style={{ maxWidth: 500, margin: '0 auto', padding: 16 }}>
      {porteeSel ? (
        <PorteeFiche id={porteeSel} onRetour={() => setPorteeSel(null)} />
      ) : selection ? (
        <Fiche
          id={selection}
          onRetour={retour}
          onOpenPortee={ouvrirPortee}
          miseBasInit={miseBasInit}
        />
      ) : vue === 'pesee' ? (
        <PeseeGroupee onRetour={() => setVue('accueil')} />
      ) : (
        <>
          <h1>Mes animaux</h1>
          <button className="btn-secondaire" onClick={() => setVue('pesee')}>
            ⚖️ Pesée groupée
          </button>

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
                  onClick={() => {
                    if (ev.kind.startsWith('Mise bas')) {
                      setMiseBasInit(ev)
                      ouvrir(ev.objectId)
                    } else {
                      db.events.update(ev.id, {
                        statut: 'fait',
                        dateRealisee: new Date().toISOString(),
                      })
                    }
                  }}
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
            <SelectEspece value={type} onChange={setType} />
            <select value={sexe} onChange={(e) => setSexe(e.target.value)}>
              {SEXES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <input
              placeholder="Catégorie (ex. Reproducteur)"
              value={categorie}
              onChange={(e) => setCategorie(e.target.value)}
            />
            <label style={{ display: 'block', margin: '4px 0' }}>
              Date de naissance (facultatif){' '}
              <input
                type="date"
                value={naissance}
                onChange={(e) => setNaissance(e.target.value)}
              />
            </label>
            <button type="submit">Ajouter</button>
          </form>

          <h2>Liste</h2>
          <ul>
            {objets?.map((o) => (
              <li key={o.id} className="ligne">
                <button className="btn-animal" onClick={() => ouvrir(o.id)}>
                  {o.nom} – {o.type}
                  {o.sexe && o.sexe !== 'Inconnu' && ` – ${o.sexe}`}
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