import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import SelectEspece from './SelectEspece'
import { formatJour, libelle, relation, statsPortee } from './utils'

let derniereSelection = null

function couleurSexe(sexe) {
  if (sexe === 'Femelle') return { bord: '#f9a8d4', fond: '#fdf2f8' }
  if (sexe === 'Mâle') return { bord: '#93c5fd', fond: '#eff6ff' }
  return { bord: '#d1d5db', fond: '#f9fafb' }
}

function Noeud({ o, role, onChoisir, centre }) {
  const base = {
    flex: 1,
    margin: 0,
    padding: 6,
    fontSize: 12,
    borderRadius: 8,
    overflowWrap: 'anywhere',
  }
  if (!o) {
    return (
      <div
        style={{
          ...base,
          border: '1px dashed #d1d5db',
          color: '#9ca3af',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
        }}
      >
        {role} inconnu(e)
      </div>
    )
  }
  const c = couleurSexe(o.sexe)
  return (
    <button
      type="button"
      onClick={centre ? undefined : () => onChoisir(o.id)}
      style={{
        ...base,
        background: c.fond,
        border: centre ? '2px solid #15803d' : `1px solid ${c.bord}`,
        color: '#1f2937',
        textAlign: 'left',
        fontWeight: 400,
        cursor: centre ? 'default' : 'pointer',
      }}
    >
      <strong style={{ display: 'block' }}>{o.matricule || o.nom}</strong>
      {o.matricule && o.nom && (
        <span style={{ display: 'block' }}>{o.nom}</span>
      )}
      {o.naissance && (
        <small style={{ color: '#6b7280' }}>
          né(e) {formatJour(o.naissance)}
        </small>
      )}
    </button>
  )
}

function idsAncetres(id, map, profondeur) {
  const res = new Set()
  const o = map.get(id)
  if (!o || profondeur === 0) return res
  ;[o.mereId, o.pereId].filter(Boolean).forEach((p) => {
    res.add(p)
    idsAncetres(p, map, profondeur - 1).forEach((x) => res.add(x))
  })
  return res
}

function Descendants({ id, liste, niveau, onChoisir }) {
  if (niveau > 3) return null
  const enfants = liste.filter((o) => o.mereId === id || o.pereId === id)
  if (enfants.length === 0) return null
  return (
    <ul style={{ margin: '4px 0 4px 14px', paddingLeft: 0 }}>
      {enfants.map((e) => (
        <li key={e.id} style={{ borderBottom: 'none', padding: '3px 0' }}>
          <button className="btn-animal" onClick={() => onChoisir(e.id)}>
            {libelle(e)}
            {e.sexe && e.sexe !== 'Inconnu' && ` – ${e.sexe}`}
            {e.naissance && ` – né(e) le ${formatJour(e.naissance)}`}
          </button>
          <Descendants
            id={e.id}
            liste={liste}
            niveau={niveau + 1}
            onChoisir={onChoisir}
          />
        </li>
      ))}
    </ul>
  )
}

export default function Genealogie({ onRetour, onOuvrirFiche }) {
  const [selId, setSelId] = useState(derniereSelection)
  const [filtre, setFiltre] = useState('')
  const [recherche, setRecherche] = useState('')

  const objets = useLiveQuery(() => db.objects.toArray(), [])
  const portees = useLiveQuery(() => db.portees.toArray(), [])
  const evenements = useLiveQuery(
    async () =>
      selId ? await db.events.where('objectId').equals(selId).toArray() : [],
    [selId]
  )

  if (!objets) return null

  const liste = objets
  const map = new Map(liste.map((o) => [o.id, o]))
  const animal = selId ? map.get(selId) : null

  function choisir(id) {
    derniereSelection = id
    setSelId(id)
    window.scrollTo(0, 0)
  }

  function versListe() {
    derniereSelection = null
    setSelId(null)
  }

  if (!animal) {
    const resultats = liste.filter(
      (o) =>
        (!filtre || o.type === filtre) &&
        libelle(o).toLowerCase().includes(recherche.toLowerCase())
    )
    return (
      <div>
        <button className="btn-secondaire" onClick={onRetour}>
          ← Retour
        </button>
        <h1 style={{ marginTop: 12 }}>Généalogie</h1>
        <p>Choisis un animal pour voir son arbre généalogique.</p>
        <SelectEspece value={filtre} onChange={setFiltre} tous />
        <input
          placeholder="Rechercher (matricule ou nom)"
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
        />
        <ul>
          {resultats.map((o) => (
            <li key={o.id}>
              <button className="btn-animal" onClick={() => choisir(o.id)}>
                {libelle(o)} – {o.type}
                {o.sexe && o.sexe !== 'Inconnu' && ` – ${o.sexe}`}
              </button>
            </li>
          ))}
        </ul>
        {resultats.length === 0 && <p>Aucun animal.</p>}
      </div>
    )
  }

  const toutesPortees = portees || []
  const mere = map.get(animal.mereId)
  const pere = map.get(animal.pereId)
  const gmMere = mere ? map.get(mere.mereId) : undefined
  const gpMere = mere ? map.get(mere.pereId) : undefined
  const gmPere = pere ? map.get(pere.mereId) : undefined
  const gpPere = pere ? map.get(pere.pereId) : undefined

  let communs = []
  if (mere && pere) {
    const cote1 = new Set([mere.id, ...idsAncetres(mere.id, map, 5)])
    const cote2 = new Set([pere.id, ...idsAncetres(pere.id, map, 5)])
    communs = [...cote1].filter((x) => cote2.has(x))
  }

  const fratrie = liste
    .filter((o) => o.id !== animal.id)
    .map((o) => ({ o, lien: relation(animal, o, liste) }))
    .filter((x) => x.lien && (x.lien.startsWith('frère') || x.lien.startsWith('demi')))

  const porteeOrigine = toutesPortees.find((p) => p.id === animal.porteeId)

  const histo = []
  if (animal.naissance) {
    histo.push({
      date: animal.naissance,
      texte: `Naissance${porteeOrigine ? ` (portée ${porteeOrigine.nom})` : ''}`,
    })
  }
  ;(evenements || []).forEach((ev) => {
    if (ev.kind.startsWith('Mise bas') && ev.statut === 'fait') return
    histo.push({
      date: ev.datePrevue,
      texte: `${ev.kind}${
        ev.partenaireId ? ` avec ${libelle(map.get(ev.partenaireId))}` : ''
      }`,
      aFaire: ev.statut === 'à faire',
    })
  })
  toutesPortees
    .filter((p) => p.mereId === animal.id || p.pereId === animal.id)
    .forEach((p) => {
      const s = statsPortee(p)
      histo.push({
        date: p.dateNaissance,
        texte:
          p.mereId === animal.id
            ? `Mise bas : ${p.nom} – ${p.nes} nés, ${s.vivants} vivants`
            : `Père de la portée ${p.nom} (${p.nes} nés)`,
      })
    })
  histo.sort((a, b) => a.date.localeCompare(b.date))

  const cellule = (colonne, ligne) => ({
    gridColumn: colonne,
    gridRow: ligne,
    display: 'flex',
  })

  const details = [
    animal.type,
    animal.sexe && animal.sexe !== 'Inconnu' && animal.sexe,
    animal.race,
    animal.naissance && `né(e) le ${formatJour(animal.naissance)}`,
  ].filter(Boolean)

  return (
    <div>
      <button className="btn-secondaire" onClick={versListe}>
        ← Liste
      </button>
      <button
        className="btn-secondaire"
        onClick={() => onOuvrirFiche(animal.id)}
      >
        Ouvrir la fiche
      </button>
      <h1 style={{ marginTop: 12 }}>{libelle(animal)}</h1>
      <p>{details.join(' – ')}</p>

      <h2>Arbre généalogique</h2>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr 1fr',
          gridTemplateRows: 'repeat(4, minmax(56px, auto))',
          gap: 6,
        }}
      >
        <div style={cellule(1, '1 / span 4')}>
          <Noeud o={animal} role="Animal" centre />
        </div>
        <div style={cellule(2, '1 / span 2')}>
          <Noeud o={mere} role="Mère" onChoisir={choisir} />
        </div>
        <div style={cellule(2, '3 / span 2')}>
          <Noeud o={pere} role="Père" onChoisir={choisir} />
        </div>
        <div style={cellule(3, 1)}>
          <Noeud o={gmMere} role="Grand-mère" onChoisir={choisir} />
        </div>
        <div style={cellule(3, 2)}>
          <Noeud o={gpMere} role="Grand-père" onChoisir={choisir} />
        </div>
        <div style={cellule(3, 3)}>
          <Noeud o={gmPere} role="Grand-mère" onChoisir={choisir} />
        </div>
        <div style={cellule(3, 4)}>
          <Noeud o={gpPere} role="Grand-père" onChoisir={choisir} />
        </div>
      </div>
      <p>
        <small style={{ color: '#6b7280' }}>
          Rose : femelle – Bleu : mâle. Touche une case pour ouvrir
          l'arbre de cet animal.
        </small>
      </p>

      {communs.length > 0 && (
        <p style={{ color: '#b91c1c' }}>
          ⚠️ Ses parents ont des ancêtres communs :{' '}
          {communs.map((i) => libelle(map.get(i))).join(', ')}. Cet animal est
          issu de consanguinité.
        </p>
      )}

      <h2>Frères et sœurs</h2>
      <ul>
        {fratrie.map(({ o, lien }) => (
          <li key={o.id}>
            <button className="btn-animal" onClick={() => choisir(o.id)}>
              {libelle(o)}
              {o.sexe && o.sexe !== 'Inconnu' && ` – ${o.sexe}`} ({lien})
            </button>
          </li>
        ))}
      </ul>
      {fratrie.length === 0 && <p>Aucun frère ni sœur enregistré.</p>}

      <h2>Descendants</h2>
      <Descendants
        id={animal.id}
        liste={liste}
        niveau={1}
        onChoisir={choisir}
      />
      {!liste.some((o) => o.mereId === animal.id || o.pereId === animal.id) && (
        <p>Aucun descendant enregistré.</p>
      )}

      <h2>Historique daté</h2>
      <ul>
        {histo.map((h, i) => (
          <li key={i}>
            <strong>{formatJour(h.date)}</strong> : {h.texte}
            {h.aFaire && (
              <small style={{ color: '#6b7280' }}> (à faire)</small>
            )}
          </li>
        ))}
      </ul>
      {histo.length === 0 && <p>Aucun événement enregistré.</p>}
    </div>
  )
}