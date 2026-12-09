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
import { REGLES } from './especes'
import FormulaireAnimal from './FormulaireAnimal'
import {
  formatDate,
  formatJour,
  ajouterJours,
  statsPortee,
  relation,
  libelle,
} from './utils'

const EVENEMENTS = [
  'Vaccination',
  'Sevrage',
  'Saillie',
  'Mise bas',
  'Palpation',
  'Autre',
]

export default function Fiche({ id, onRetour, onOpenPortee, miseBasInit }) {
  const [edition, setEdition] = useState(false)
  const [poids, setPoids] = useState('')
  const [evType, setEvType] = useState('Vaccination')
  const [evDate, setEvDate] = useState('')
  const [partenaireId, setPartenaireId] = useState('')
  const [miseBasEv, setMiseBasEv] = useState(miseBasInit || null)
  const [nbNes, setNbNes] = useState('')
  const [nomPortee, setNomPortee] = useState('')
  const [pereChoisi, setPereChoisi] = useState(null)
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
  const tous = useLiveQuery(() => db.objects.toArray(), [])
  const toutesPortees = useLiveQuery(() => db.portees.toArray(), [])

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
    const aujourdhui = new Date().toLocaleDateString('en-CA')

    if (evType !== 'Saillie') {
      await db.events.add({
        objectId: id,
        kind: evType,
        datePrevue: evDate,
        statut: 'à faire',
      })
      setEvDate('')
      return
    }

    if (lienParente) return

    await db.events.add({
      objectId: id,
      kind: 'Saillie',
      datePrevue: evDate,
      statut: evDate <= aujourdhui ? 'fait' : 'à faire',
      partenaireId: partenaire ? partenaire.id : null,
    })

    let femelle = null
    if (objet.sexe === 'Femelle') femelle = objet
    else if (partenaire && partenaire.sexe === 'Femelle') femelle = partenaire
    else if (!objet.sexe || objet.sexe === 'Inconnu') femelle = objet

    const r = REGLES[objet.type]
    if (femelle && r) {
      const auto = []
      if (r.gestation) auto.push({ kind: 'Mise bas prévue', jours: r.gestation })
      if (r.palpation) auto.push({ kind: 'Palpation', jours: r.palpation })
      if (r.cycle) {
        auto.push({ kind: 'Contrôle retour en chaleur', jours: r.cycle })
      }
      await db.events.bulkAdd(
        auto.map((a) => ({
          objectId: femelle.id,
          kind: a.kind,
          datePrevue: ajouterJours(evDate, a.jours),
          statut: 'à faire',
        }))
      )
    }
    setEvDate('')
    setPartenaireId('')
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
    const valeurPere = pereChoisi ?? (dernierPere ? String(dernierPere) : '')
    const nom = nomPortee.trim()
    await db.portees.add({
      mereId: id,
      pereId: Number(valeurPere) || null,
      nom,
      dateNaissance: dateNaiss,
      nes: n,
      morts: [],
      creeLe: new Date().toISOString(),
    })
    if (miseBasEv && miseBasEv.id) {
      await terminerEvenement(miseBasEv.id)
    }
    const r = REGLES[objet.type]
    const auto = []
    if (r?.sevrage) auto.push({ kind: `Sevrage prévu – ${nom}`, jours: r.sevrage })
    if (r?.remise) auto.push({ kind: 'Saillie conseillée', jours: r.remise })
    if (auto.length > 0) {
      await db.events.bulkAdd(
        auto.map((a) => ({
          objectId: id,
          kind: a.kind,
          datePrevue: ajouterJours(dateNaiss, a.jours),
          statut: 'à faire',
        }))
      )
    }
    setMiseBasEv(null)
    setNbNes('')
    setNomPortee('')
    setPereChoisi(null)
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

  if (edition) {
    return (
      <FormulaireAnimal
        animal={objet}
        onFini={() => setEdition(false)}
        onAnnuler={() => setEdition(false)}
      />
    )
  }

  const liste = tous || []
  const regles = REGLES[objet.type]
  const candidats = liste.filter(
    (o) =>
      o.id !== id &&
      o.type === objet.type &&
      o.sexe &&
      o.sexe !== 'Inconnu' &&
      o.sexe !== objet.sexe
  )
  const partenaire = candidats.find((o) => String(o.id) === partenaireId)
  const lienParente =
    evType === 'Saillie' && partenaire
      ? relation(objet, partenaire, liste)
      : null
  const peres = liste.filter(
    (o) => o.type === objet.type && o.sexe === 'Mâle' && o.id !== id
  )
  const dernierPere = [...(evenements || [])]
    .filter((ev) => ev.kind === 'Saillie' && ev.partenaireId)
    .sort((a, b) => b.datePrevue.localeCompare(a.datePrevue))[0]?.partenaireId
  const nomDe = (i) => libelle(liste.find((o) => o.id === i))

  const mere = liste.find((o) => o.id === objet.mereId)
  const pere = liste.find((o) => o.id === objet.pereId)
  const porteeOrigine = (toutesPortees || []).find(
    (p) => p.id === objet.porteeId
  )
  const lignesParents = [
    objet.lignee && `Lignée : ${objet.lignee}`,
    mere && `Mère : ${libelle(mere)}`,
    pere && `Père : ${libelle(pere)}`,
    porteeOrigine && `Portée : ${porteeOrigine.nom}`,
  ].filter(Boolean)

  const details = [
    objet.type,
    objet.sexe && objet.sexe !== 'Inconnu' && objet.sexe,
    objet.race,
    objet.couleur,
    objet.boucle && `Boucle/tatouage : ${objet.boucle}`,
    objet.categorie,
    objet.naissance && `né(e) le ${formatJour(objet.naissance)}`,
    objet.provenance && `Provenance : ${objet.provenance}`,
  ].filter(Boolean)

  const dernierePortee = [...(portees || [])].sort((a, b) =>
    b.dateNaissance.localeCompare(a.dateNaissance)
  )[0]
  let suggestion = null
  if (regles?.remise && dernierePortee) {
    suggestion = {
      date: ajouterJours(dernierePortee.dateNaissance, regles.remise),
      raison: `${regles.remise} jours après la dernière mise bas`,
    }
  } else if (regles?.ageMin && objet.naissance) {
    suggestion = {
      date: ajouterJours(objet.naissance, regles.ageMin),
      raison: `à partir de ${regles.ageMin} jours d'âge`,
    }
  }

    const lienQr = `${window.location.origin}/#animal-${id}`

  const dernierePesee = pesees?.[0]
  const texteQr = [
    `Matricule : ${objet.matricule || '-'}`,
    objet.nom && `Nom : ${objet.nom}`,
    `Espèce : ${objet.type}`,
    objet.sexe && objet.sexe !== 'Inconnu' && `Sexe : ${objet.sexe}`,
    objet.race && `Race : ${objet.race}`,
    objet.couleur && `Couleur : ${objet.couleur}`,
    objet.boucle && `Boucle/tatouage : ${objet.boucle}`,
    objet.naissance && `Naissance : ${formatJour(objet.naissance)}`,
    objet.lignee && `Lignée : ${objet.lignee}`,
    mere && `Mère : ${libelle(mere)}`,
    pere && `Père : ${libelle(pere)}`,
    dernierePesee &&
      `Dernier poids : ${dernierePesee.valeurNum} kg (${new Date(
        dernierePesee.recordedAt
      ).toLocaleDateString('fr-FR')})`,
  ]
    .filter(Boolean)
    .join('\n')

  return (
    <div>
      <button className="btn-secondaire" onClick={onRetour}>
        ← Retour
      </button>
      <button className="btn-secondaire" onClick={() => setEdition(true)}>
        ✏️ Modifier
      </button>
      <h1 style={{ marginTop: 12 }}>{libelle(objet)}</h1>
      <p>{details.join(' – ')}</p>
      {lignesParents.length > 0 && (
        <p>
          <small>{lignesParents.join(' – ')}</small>
        </p>
      )}
      {objet.notes && (
        <p>
          <small>{objet.notes}</small>
        </p>
      )}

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
          <select
            value={pereChoisi ?? (dernierPere ? String(dernierPere) : '')}
            onChange={(e) => setPereChoisi(e.target.value)}
          >
            <option value="">Père (non renseigné)</option>
            {peres.map((o) => (
              <option key={o.id} value={o.id}>
                {libelle(o)}
              </option>
            ))}
          </select>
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
        {evType === 'Saillie' && (
          <select
            value={partenaireId}
            onChange={(e) => setPartenaireId(e.target.value)}
          >
            <option value="">Partenaire (non renseigné)</option>
            {candidats.map((o) => (
              <option key={o.id} value={o.id}>
                {libelle(o)} ({o.sexe})
              </option>
            ))}
          </select>
        )}
        <input
          type="date"
          value={evDate}
          onChange={(e) => setEvDate(e.target.value)}
        />
        <button type="submit" disabled={!!lienParente}>
          Ajouter
        </button>
      </form>

      {evType === 'Saillie' && objet.type === 'Lapin' && (
        <p>
          <small>
            La lapine n'a pas de chaleurs à date fixe : avant la saillie,
            vérifie sa réceptivité (vulve rouge ou rose, calme face au mâle).
          </small>
        </p>
      )}
      {evType === 'Saillie' && suggestion && objet.sexe !== 'Mâle' && (
        <p>
          💡 Date proposée pour la prochaine saillie :{' '}
          <strong>{formatJour(suggestion.date)}</strong> ({suggestion.raison}){' '}
          <button
            type="button"
            className="btn-secondaire"
            onClick={() => setEvDate(suggestion.date)}
          >
            Utiliser
          </button>
        </p>
      )}
      {lienParente && (
        <p style={{ color: '#b91c1c' }}>
          ⛔ Accouplement déconseillé : {libelle(partenaire)} est {lienParente}{' '}
          de {libelle(objet)}.
        </p>
      )}

      <ul>
        {evenements?.map((ev) => (
          <li key={ev.id} className="ligne">
            <span>
              {formatJour(ev.datePrevue)} : <strong>{ev.kind}</strong>
              {ev.partenaireId && ` avec ${nomDe(ev.partenaireId)}`} (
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

            <h2>QR codes</h2>
      <div className="zone-qr">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 16,
            justifyContent: 'center',
          }}
        >
            
          <div style={{ textAlign: 'center' }}></div>
            <QRCodeSVG value={lienQr} size={140} />
            <p>
              <small>
                <strong>QR 1 – Lien</strong>
                <br />
                Pour qui a accès à l'appli
              </small>
            </p>
          </div>
          <div style={{ textAlign: 'center' }}>
            <QRCodeSVG value={texteQr} size={140} />
            <p>
              <small>
                <strong>QR 2 – Informations</strong>
                <br />
                Lisible par tous
              </small>
            </p>
          </div>
        </div>
        <p style={{ textAlign: 'center' }}>
          <strong>{libelle(objet)}</strong> – {objet.type}
        </p>
      </div>
  );
}