import { useState } from 'react'
import SelectEspece from './SelectEspece'
import { REGLES } from './especes'

const CHAMPS = [
  ['gestation', 'Gestation : jours entre la saillie et la mise bas'],
  ['palpation', 'Palpation : jours après la saillie'],
  ['sevrage', 'Sevrage : jours après la mise bas'],
  ['remise', 'Prochaine saillie conseillée : jours après la mise bas'],
  ['ageMin', 'Âge minimum de la première saillie (jours)'],
  ['cycle', 'Retour en chaleur à contrôler : jours après la saillie'],
]

const champ = { display: 'block', margin: '8px 0' }

function ChampNombre({ valeur, min, max, vide, onValide }) {
  const [texte, setTexte] = useState(valeur ? String(valeur) : '')

  function valider() {
    if (texte.trim() === '' && vide) {
      onValide(0)
      return
    }
    const n = parseInt(texte, 10)
    if (isNaN(n) || n < min || n > max) {
      setTexte(valeur ? String(valeur) : '')
      return
    }
    onValide(n)
  }

  return (
    <input
      type="number"
      inputMode="numeric"
      style={{ width: 90 }}
      value={texte}
      onChange={(e) => setTexte(e.target.value)}
      onBlur={valider}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          valider()
        }
      }}
    />
  )
}

export default function Parametres({ reglages, onChange, onRetour }) {
  const [type, setType] = useState('Lapin')
  const [prefixe, setPrefixe] = useState(reglages.prefixe)
  const [message, setMessage] = useState('')
  const [erreur, setErreur] = useState('')

  function maj(champs) {
    onChange({ ...reglages, ...champs })
  }

  function enregistrerPrefixe(e) {
    e.preventDefault()
    const p = prefixe.trim().toUpperCase()
    if (!/^[A-Z0-9]{2,5}$/.test(p)) {
      setErreur('Utilise 2 à 5 lettres ou chiffres, sans espace.')
      setMessage('')
      return
    }
    maj({ prefixe: p })
    setPrefixe(p)
    setErreur('')
    setMessage('Préfixe enregistré.')
  }

  function changerRegle(nomChamp, n) {
    const actuel = reglages.regles?.[type] || {}
    maj({
      regles: {
        ...(reglages.regles || {}),
        [type]: { ...actuel, [nomChamp]: n },
      },
    })
  }

  function retablir() {
    const r = { ...(reglages.regles || {}) }
    delete r[type]
    maj({ regles: r })
  }

  return (
    <div>
      <button className="btn-secondaire" onClick={onRetour}>
        ← Retour
      </button>
      <h1 style={{ marginTop: 12 }}>Paramètres</h1>

      <h2>Mon élevage</h2>
      <label style={champ}>
        Nom de l'élevage
        <br />
        <input
          placeholder="Ex. Élevage GRA"
          value={reglages.nomElevage}
          onChange={(e) => maj({ nomElevage: e.target.value })}
        />
      </label>

      <form onSubmit={enregistrerPrefixe}>
        <label style={champ}>
          Préfixe des matricules
          <br />
          <input
            style={{ width: 100 }}
            maxLength={5}
            value={prefixe}
            onChange={(e) => setPrefixe(e.target.value)}
          />{' '}
          <button type="submit">Enregistrer</button>
          <small style={{ display: 'block', color: '#6b7280' }}>
            Exemple : {prefixe.toUpperCase() || '…'}-LAP-001. Ne change que
            les nouveaux animaux.
          </small>
        </label>
      </form>
      {erreur && <p style={{ color: '#b91c1c' }}>{erreur}</p>}
      {message && <p style={{ color: '#166534' }}>✅ {message}</p>}

      <h2>Alertes et rappels</h2>
      <label
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 8,
          margin: '8px 0',
        }}
      >
        <span>Alerte de perte de poids à partir de (%)</span>
        <ChampNombre
          valeur={reglages.seuilPoids}
          min={1}
          max={90}
          onValide={(n) => maj({ seuilPoids: n })}
        />
      </label>
      <label
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 8,
          margin: '8px 0',
        }}
      >
        <span>Événements affichés dans « À faire » (jours à l'avance)</span>
        <ChampNombre
          valeur={reglages.joursRappel}
          min={1}
          max={365}
          onValide={(n) => maj({ joursRappel: n })}
        />
      </label>

      <h2>Règles par espèce</h2>
      <p>
        <small>
          Valeurs générales indicatives, à faire confirmer par un vétérinaire
          ou un technicien. Un champ vide désactive la règle.
        </small>
      </p>
      <SelectEspece value={type} onChange={setType} />
      {CHAMPS.map(([nomChamp, titre]) => (
        <label
          key={nomChamp}
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            margin: '8px 0',
          }}
        >
          <span>{titre}</span>
          <ChampNombre
            key={`${type}-${nomChamp}-${REGLES[type]?.[nomChamp] || 0}`}
            valeur={REGLES[type]?.[nomChamp] || 0}
            min={1}
            max={2000}
            vide
            onValide={(n) => changerRegle(nomChamp, n)}
          />
        </label>
      ))}
      <button className="btn-secondaire" onClick={retablir}>
        Rétablir les valeurs par défaut
      </button>
    </div>
  )
}