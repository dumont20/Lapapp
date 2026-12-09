import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import Fiche from './Fiche'
import PorteeFiche from './PorteeFiche'
import PeseeGroupee from './PeseeGroupee'
import FormulaireAnimal from './FormulaireAnimal'
import Parametres from './Parametres'
import SectionNotifications from './SectionNotifications'
import Genealogie from './Genealogie'
import { verifierRappels } from './notifications'
import { formatJour, libelle, attribuerMatricules } from './utils'
import { lireReglages, ecrireReglages, appliquerReglages } from './reglages'
import './impression.css'

const MENU = [
  ['accueil', '🏠 Accueil'],
  ['nouveau', '＋ Nouvel animal'],
  ['pesee', '⚖️ Pesée groupée'],
  ['genealogie', '🌳 Généalogie'],
  ['parametres', '⚙️ Paramètres'],
]

export default function App() {
  const [vue, setVue] = useState('accueil')
  const [menuOuvert, setMenuOuvert] = useState(false)
  const [reglages, setReglages] = useState(lireReglages)
  const [miseBasInit, setMiseBasInit] = useState(null)
  const [porteeSel, setPorteeSel] = useState(() => {
    const m = window.location.hash.match(/^#portee-(\d+)$/)
    return m ? Number(m[1]) : null
  })
  const [selection, setSelection] = useState(() => {
    const m = window.location.hash.match(/^#animal-(\d+)$/)
    return m ? Number(m[1]) : null
  })

  useEffect(() => {
    attribuerMatricules()
  }, [])

  useEffect(() => {
    verifierRappels()
    const auRetour = () => {
      if (document.visibilityState === 'visible') verifierRappels()
    }
    document.addEventListener('visibilitychange', auRetour)
    const minuteur = setInterval(verifierRappels, 30 * 60 * 1000)
    return () => {
      document.removeEventListener('visibilitychange', auRetour)
      clearInterval(minuteur)
    }
  }, [])

  function changerReglages(r) {
    ecrireReglages(r)
    appliquerReglages(r)
    setReglages(r)
  }

  function aller(v) {
    setPorteeSel(null)
    setSelection(null)
    setMiseBasInit(null)
    window.history.replaceState(null, '', window.location.pathname)
    setVue(v)
    setMenuOuvert(false)
    window.scrollTo(0, 0)
  }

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
    window.history.replaceState(null, '', '#portee-' + id)
    window.scrollTo(0, 0)
  }

  function fermerPortee() {
    setPorteeSel(null)
    window.history.replaceState(
      null,
      '',
      selection ? '#animal-' + selection : window.location.pathname
    )
  }

  const objets = useLiveQuery(() => db.objects.toArray(), [])

  const aujourdhui = new Date().toLocaleDateString('en-CA')

  const aFaire = useLiveQuery(async () => {
    const limite = new Date(
      Date.now() + reglages.joursRappel * 86400000
    ).toLocaleDateString('en-CA')
    const evs = await db.events
      .where('statut')
      .equals('à faire')
      .filter((e) => e.datePrevue <= limite)
      .toArray()
    const objs = await db.objects.toArray()
    return evs
      .map((e) => ({
        ...e,
        nom: libelle(objs.find((o) => o.id === e.objectId)),
      }))
      .sort((a, b) => a.datePrevue.localeCompare(b.datePrevue))
  }, [reglages.joursRappel])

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
        if (baisse > reglages.seuilPoids) {
          res.push({
            id: o.id,
            nom: libelle(o),
            type: o.type,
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
  }, [reglages.seuilPoids])

  async function supprimer(o) {
    if (!window.confirm(`Supprimer ${libelle(o)} et tout son historique ?`)) {
      return
    }
    await db.entries.where('objectId').equals(o.id).delete()
    await db.events.where('objectId').equals(o.id).delete()
    await db.portees.where('mereId').equals(o.id).delete()
    await db.objects.delete(o.id)
  }

  return (
    <div style={{ maxWidth: 500, margin: '0 auto', padding: 16 }}>
      <div className="ligne" style={{ marginBottom: 8 }}>
        <strong style={{ color: '#14532d' }}>
          {reglages.nomElevage || 'Lapapp'}
        </strong>
        <button
          className="btn-secondaire"
          onClick={() => setMenuOuvert(!menuOuvert)}
        >
          {menuOuvert ? '✕ Fermer' : '☰ Menu'}
        </button>
      </div>
      {menuOuvert && (
        <ul style={{ margin: '0 0 12px' }}>
          {MENU.map(([v, titre]) => (
            <li key={v}>
              <button className="btn-animal" onClick={() => aller(v)}>
                {titre}
              </button>
            </li>
          ))}
        </ul>
      )}

      {porteeSel ? (
        <PorteeFiche id={porteeSel} onRetour={fermerPortee} />
      ) : selection ? (
        <Fiche
          id={selection}
          onRetour={retour}
          onOpenPortee={ouvrirPortee}
          miseBasInit={miseBasInit}
        />
      ) : vue === 'nouveau' ? (
        <FormulaireAnimal
          animal={null}
          onFini={(id) => {
            setVue('accueil')
            ouvrir(id)
          }}
          onAnnuler={() => setVue('accueil')}
        />
      ) : vue === 'pesee' ? (
        <PeseeGroupee onRetour={() => setVue('accueil')} />
      ) : vue === 'genealogie' ? (
        <Genealogie
          onRetour={() => setVue('accueil')}
          onOuvrirFiche={(id) => ouvrir(id)}
        />
      ) : vue === 'parametres' ? (
        <>
          <Parametres
            reglages={reglages}
            onChange={changerReglages}
            onRetour={() => setVue('accueil')}
          />
          <SectionNotifications
            reglages={reglages}
            onChange={changerReglages}
          />
        </>
      ) : (
        <>
          <h1>Mes animaux</h1>
          <button onClick={() => setVue('nouveau')}>＋ Nouvel animal</button>
          <button className="btn-secondaire" onClick={() => setVue('pesee')}>
            ⚖️ Pesée groupée
          </button>

          <h2>À faire</h2>
          {alertes?.map((a) => (
            <p key={a.id} style={{ color: '#b91c1c' }}>
              ⚠️ <strong>{a.nom}</strong> ({a.type}) : perte de poids,{' '}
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

          <h2>Liste</h2>
          <ul>
            {objets?.map((o) => (
              <li key={o.id} className="ligne">
                <button className="btn-animal" onClick={() => ouvrir(o.id)}>
                  {libelle(o)} – {o.type}
                  {o.sexe && o.sexe !== 'Inconnu' && ` – ${o.sexe}`}
                </button>
                <button className="btn-danger" onClick={() => supprimer(o)}>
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