import { useState } from 'react'
import {
  etatNotifications,
  demanderAutorisation,
  envoyerTest,
  verifierRappels,
  reinitialiserRappels,
} from './notifications'

const TEXTES = {
  granted: 'autorisées sur cet appareil',
  denied: 'bloquées dans le navigateur',
  default: 'pas encore autorisées',
  indisponible: 'non disponibles sur ce navigateur',
}

export default function SectionNotifications({ reglages, onChange }) {
  const [etat, setEtat] = useState(etatNotifications())
  const [message, setMessage] = useState('')

  async function basculer(actif) {
    setMessage('')
    if (actif && etat !== 'granted') {
      const e = await demanderAutorisation()
      setEtat(e)
      if (e !== 'granted') {
        onChange({ ...reglages, notifications: false })
        setMessage(
          e === 'denied'
            ? "Notifications refusées. Autorise-les dans les réglages du site (icône à gauche de l'adresse)."
            : 'Les notifications ne sont pas disponibles ici.'
        )
        return
      }
    }
    onChange({ ...reglages, notifications: actif })
  }

  async function tester() {
    const ok = await envoyerTest()
    setMessage(
      ok
        ? 'Notification de test envoyée.'
        : "Impossible d'envoyer la notification. Vérifie l'autorisation."
    )
  }

  async function verifierMaintenant() {
    if (!reglages.notifications) {
      setMessage("Active d'abord les rappels.")
      return
    }
    const n = await verifierRappels()
    setMessage(
      n > 0 ? `${n} rappel(s) envoyé(s).` : 'Aucun nouveau rappel à envoyer.'
    )
  }

  function reinitialiser() {
    reinitialiserRappels()
    setMessage('Les rappels déjà envoyés seront de nouveau proposés.')
  }

  return (
    <div>
      <h2>Notifications</h2>
      <p>
        <small>Notifications {TEXTES[etat]}.</small>
      </p>
      <label
        style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '8px 0' }}
      >
        <input
          type="checkbox"
          style={{ margin: 0 }}
          checked={!!reglages.notifications}
          onChange={(e) => basculer(e.target.checked)}
        />
        Activer les rappels
      </label>
      <div>
        <button className="btn-secondaire" onClick={tester}>
          Envoyer une notification de test
        </button>
        <button className="btn-secondaire" onClick={verifierMaintenant}>
          Vérifier les rappels maintenant
        </button>
        <button className="btn-secondaire" onClick={reinitialiser}>
          Réafficher tous les rappels
        </button>
      </div>
      {message && <p style={{ color: '#166534' }}>{message}</p>}
      <p>
        <small>
          Les rappels partent quand l'appli est ouverte ou revient au premier
          plan : 7 jours avant, 1 jour avant, le jour même, puis en cas de
          retard, plus une alerte de perte de poids. Une fois fermée, l'appli
          ne peut pas notifier sans serveur.
        </small>
      </p>
    </div>
  )
}