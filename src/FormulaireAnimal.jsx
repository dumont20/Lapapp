import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import { SEXES } from './especes'
import SelectEspece from './SelectEspece'
import { genererMatricule, calculerLignee, libelle } from './utils'

const champ = { display: 'block', margin: '8px 0' }

export default function FormulaireAnimal({ animal, onFini, onAnnuler }) {
  const edition = !!animal
  const [etape, setEtape] = useState(1)
  const [matricule, setMatricule] = useState(animal?.matricule || '')
  const [matriculeManuel, setMatriculeManuel] = useState(edition)
  const [nom, setNom] = useState(animal?.nom || '')
  const [type, setType] = useState(animal?.type || 'Lapin')
  const [sexe, setSexe] = useState(animal?.sexe || 'Inconnu')
  const [race, setRace] = useState(animal?.race || '')
  const [couleur, setCouleur] = useState(animal?.couleur || '')
  const [boucle, setBoucle] = useState(animal?.boucle || '')
  const [origine, setOrigine] = useState(
    animal?.porteeId ? 'elevage' : 'achete'
  )
  const [porteeId, setPorteeId] = useState(
    animal?.porteeId ? String(animal.porteeId) : ''
  )
  const [mereId, setMereId] = useState(
    animal?.mereId ? String(animal.mereId) : ''
  )
  const [pereId, setPereId] = useState(
    animal?.pereId ? String(animal.pereId) : ''
  )
  const [provenance, setProvenance] = useState(animal?.provenance || '')
  const [poids, setPoids] = useState('')
  const [notes, setNotes] = useState(animal?.notes || '')
  const [erreur, setErreur] = useState('')

  const objets = useLiveQuery(() => db.objects.toArray(), [])
  const portees = useLiveQuery(() => db.portees.toArray(), [])

  useEffect(() => {
    if (edition || matriculeManuel) return
    let actif = true
    genererMatricule(type).then((m) => {
      if (actif) setMatricule(m)
    })
    return () => {
      actif = false
    }
  }, [type, edition, matriculeManuel])

  const liste = objets || []
  const idEdite = animal?.id
  const meres = liste.filter(
    (o) => o.type === type && o.sexe === 'Femelle' && o.id !== idEdite
  )
  const peres = liste.filter(
    (o) => o.type === type && o.sexe === 'Mâle' && o.id !== idEdite
  )
  const porteesType = (portees || []).filter(
    (p) => liste.find((o) => o.id === p.mereId)?.type === type
  )
  const porteeChoisie = (portees || []).find((p) => String(p.id) === porteeId)

  function changerType(valeur) {
    setType(valeur)
    setMereId('')
    setPereId('')
    setPorteeId('')
  }

  const afficher = (n) => edition || etape === n

  async function enregistrer(e) {
    e.preventDefault()

    if (!edition && etape < 3) {
      if (etape === 1 && !matricule.trim()) {
        setErreur('Le matricule est obligatoire.')
        return
      }
      setErreur('')
      setEtape(etape + 1)
      return
    }

    const m = matricule.trim()
    if (!m) {
      setErreur('Le matricule est obligatoire.')
      return
    }
    if (liste.some((o) => o.matricule === m && o.id !== idEdite)) {
      setErreur('Ce matricule existe déjà.')
      return
    }

    let mere = Number(mereId) || null
    let pere = Number(pereId) || null
    let portee = null
    let naissance = animal?.naissance || null
    let lignee = animal?.lignee || null

    if (origine === 'elevage' && porteeChoisie) {
      mere = porteeChoisie.mereId
      pere = porteeChoisie.pereId ?? null
      portee = porteeChoisie.id
      naissance = porteeChoisie.dateNaissance
      if (!animal || animal.porteeId !== porteeChoisie.id) {
        lignee = await calculerLignee(porteeChoisie.id)
      }
    } else {
      lignee = null
      if (animal?.porteeId) naissance = null
    }

    const champs = {
      matricule: m,
      nom: nom.trim(),
      type,
      sexe,
      race: race.trim(),
      couleur: couleur.trim(),
      boucle: boucle.trim(),
      provenance: origine === 'achete' ? provenance.trim() : '',
      notes: notes.trim(),
      mereId: mere,
      pereId: pere,
      porteeId: portee,
      naissance,
      lignee,
    }

    let id
    if (edition) {
      await db.objects.update(animal.id, champs)
      id = animal.id
    } else {
      id = await db.objects.add({
        ...champs,
        creeLe: new Date().toISOString(),
      })
      const valeur = parseFloat(poids.replace(',', '.'))
      if (!isNaN(valeur)) {
        await db.entries.add({
          objectId: id,
          kind: 'poids',
          valeurNum: valeur,
          recordedAt: new Date().toISOString(),
        })
      }
    }
    onFini(id)
  }

  const titresEtapes = ['Identité', 'Origine', 'Détails']

  return (
    <div>
      <button className="btn-secondaire" onClick={onAnnuler}>
        ← Annuler
      </button>
      <h1 style={{ marginTop: 12 }}>
        {edition ? "Modifier l'animal" : 'Nouvel animal'}
      </h1>
      {!edition && (
        <p>
          <strong>
            Étape {etape} sur 3 – {titresEtapes[etape - 1]}
          </strong>
        </p>
      )}

      <form onSubmit={enregistrer}>
        {afficher(1) && (
          <>
            {edition && <h2>Identité</h2>}
            <label style={champ}>
              Matricule
              <br />
              <input
                value={matricule}
                onChange={(e) => {
                  setMatricule(e.target.value)
                  setMatriculeManuel(true)
                }}
              />
              <small style={{ display: 'block', color: '#6b7280' }}>
                Généré automatiquement, modifiable.
              </small>
            </label>
            <label style={champ}>
              Nom (facultatif)
              <br />
              <input
                placeholder="Ex. Bella"
                value={nom}
                onChange={(e) => setNom(e.target.value)}
              />
            </label>
            <label style={champ}>
              Espèce
              <br />
              <SelectEspece value={type} onChange={changerType} />
            </label>
            <label style={champ}>
              Sexe
              <br />
              <select value={sexe} onChange={(e) => setSexe(e.target.value)}>
                {SEXES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label style={champ}>
              Race
              <br />
              <input value={race} onChange={(e) => setRace(e.target.value)} />
            </label>
            <label style={champ}>
              Couleur / robe
              <br />
              <input
                value={couleur}
                onChange={(e) => setCouleur(e.target.value)}
              />
            </label>
            <label style={champ}>
              Boucle ou tatouage
              <br />
              <input
                value={boucle}
                onChange={(e) => setBoucle(e.target.value)}
              />
            </label>
          </>
        )}

        {afficher(2) && (
          <>
            {edition && <h2>Origine</h2>}
            <div style={{ margin: '8px 0' }}>
              <button
                type="button"
                className={origine === 'elevage' ? '' : 'btn-secondaire'}
                onClick={() => setOrigine('elevage')}
              >
                Né dans l'élevage
              </button>
              <button
                type="button"
                className={origine === 'achete' ? '' : 'btn-secondaire'}
                onClick={() => {
                  setOrigine('achete')
                  setPorteeId('')
                }}
              >
                Acheté ou reçu
              </button>
            </div>

            {origine === 'elevage' && (
              <label style={champ}>
                Portée d'origine
                <br />
                <select
                  value={porteeId}
                  onChange={(e) => setPorteeId(e.target.value)}
                >
                  <option value="">Choisir la portée</option>
                  {porteesType.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nom} (mère :{' '}
                      {libelle(liste.find((o) => o.id === p.mereId))})
                    </option>
                  ))}
                </select>
                {porteesType.length === 0 && (
                  <small style={{ display: 'block', color: '#6b7280' }}>
                    Aucune portée pour cette espèce. Enregistre d'abord une
                    mise bas dans la fiche de la mère.
                  </small>
                )}
              </label>
            )}

            {origine === 'achete' && (
              <label style={champ}>
                Provenance
                <br />
                <input
                  placeholder="Ex. nom du vendeur ou du lieu"
                  value={provenance}
                  onChange={(e) => setProvenance(e.target.value)}
                />
              </label>
            )}

            {porteeChoisie ? (
              <p>
                <small>
                  Mère :{' '}
                  {libelle(liste.find((o) => o.id === porteeChoisie.mereId))}
                  {porteeChoisie.pereId &&
                    ` – Père : ${libelle(
                      liste.find((o) => o.id === porteeChoisie.pereId)
                    )}`}
                </small>
              </p>
            ) : (
              <>
                <label style={champ}>
                  Mère (si connue)
                  <br />
                  <select
                    value={mereId}
                    onChange={(e) => setMereId(e.target.value)}
                  >
                    <option value="">Non renseignée</option>
                    {meres.map((o) => (
                      <option key={o.id} value={o.id}>
                        {libelle(o)}
                      </option>
                    ))}
                  </select>
                </label>
                <label style={champ}>
                  Père (si connu)
                  <br />
                  <select
                    value={pereId}
                    onChange={(e) => setPereId(e.target.value)}
                  >
                    <option value="">Non renseigné</option>
                    {peres.map((o) => (
                      <option key={o.id} value={o.id}>
                        {libelle(o)}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}
          </>
        )}

        {afficher(3) && (
          <>
            {edition && <h2>Détails</h2>}
            {!edition && (
              <label style={champ}>
                Poids actuel en kg (facultatif)
                <br />
                <input
                  inputMode="decimal"
                  placeholder="Ex. 2,5"
                  value={poids}
                  onChange={(e) => setPoids(e.target.value)}
                />
              </label>
            )}
            <label style={champ}>
              Notes
              <br />
              <textarea
                rows="3"
                style={{ width: '100%', boxSizing: 'border-box' }}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </label>
          </>
        )}

        {erreur && <p style={{ color: '#b91c1c' }}>{erreur}</p>}

        <div style={{ marginTop: 12 }}>
          {!edition && etape > 1 && (
            <button
              type="button"
              className="btn-secondaire"
              onClick={() => setEtape(etape - 1)}
            >
              ← Précédent
            </button>
          )}
          <button type="submit">
            {edition || etape === 3 ? 'Enregistrer' : 'Suivant →'}
          </button>
        </div>
      </form>
    </div>
  )
}