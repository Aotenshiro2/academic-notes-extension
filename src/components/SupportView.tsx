// Support IA — v0 (décision Brice 28/08) : sur chaque app AOK, un bouton
// « contacter le support ». Le robot répond d'abord (backend journal,
// périmètre borné aux produits) ; « Parler à un humain » marque le fil
// escaladé en base et ouvre un email pré-rempli avec la transcription.
// Les fils sont conservés en base : matière du futur suivi par membre
// dans le cockpit.
import { toast } from '@/lib/toast'
import React, { useState, useRef, useEffect, useCallback } from 'react'
import { ArrowLeft, Send, Loader2, User } from 'lucide-react'
import { NOM_ASSISTANT, AVATAR_ASSISTANT } from '@/lib/assistant'
import { sendSupportMessage, escalateSupport, fetchSupportThread } from '@/lib/sync'
import { t } from '@/lib/i18n'
import { EntreeBesoin, FormulaireBesoin } from '@/components/BesoinForm'
import type { CleSignal } from '@/lib/besoins-decouverte'

// Besoins des membres, lot 2 (06/11/2026) : sous l'en-tête, la bande « Il me
// manque quelque chose » bascule la vue sur un petit formulaire (BesoinForm)
// et la ramène au chat. Dans la vue plutôt qu'en onglet : même geste que sur
// le site, la Masterclass et Pilotage, et le libellé tient sur une ligne à
// 360 px. Le menu de la roue ouvre la même vue directement sur le formulaire
// (`vueInitiale`).

interface ChatMessage {
  // 'human' = une vraie personne de l'équipe a répondu depuis le cockpit.
  role: 'user' | 'assistant' | 'human' | string
  content: string
}

// L'assistant cite des adresses (aoknowledge.com, journal…) : on les rend
// cliquables. URL complètes et domaines nus, ouverts dans un nouvel onglet.
const LINK_RE = /(https?:\/\/[^\s)>»]+|(?:[a-z0-9-]+\.)+(?:com|fr|net|org|io|app)(?:\/[^\s)>»]*)?)/gi

function Linkified({ text }: { text: string }) {
  const parts = text.split(LINK_RE)
  return (
    <>
      {parts.map((part, i) => {
        if (!part) return null
        LINK_RE.lastIndex = 0
        const isLink = LINK_RE.test(part) && part.length === part.match(LINK_RE)?.[0]?.length
        if (!isLink) return <React.Fragment key={i}>{part}</React.Fragment>
        const url = part.startsWith('http') ? part : `https://${part}`
        return (
          <button
            key={i}
            onClick={e => { e.stopPropagation(); chrome.tabs.create({ url }) }}
            className="underline underline-offset-2 text-blue-600 dark:text-blue-400 hover:opacity-80 break-all"
            title={t('support.ouvrirLien', { url })}
          >
            {part}
          </button>
        )
      })}
    </>
  )
}

interface SupportViewProps {
  onBack: () => void
  /** 'besoin' : ouvert depuis le menu de la roue, directement sur le formulaire. */
  vueInitiale?: 'chat' | 'besoin'
  /** Sans session, le formulaire des besoins propose d'ouvrir le compte. */
  onOpenAccount?: () => void
  /** Suite du 06/11 (piste C) : la clé de friction d'une ligne C, qui part avec la demande. */
  signal?: CleSignal | null
  onSignalEnvoye?: () => void
}

function SupportView({ onBack, vueInitiale = 'chat', onOpenAccount, signal = null, onSignalEnvoye }: SupportViewProps) {
  const [vue, setVue] = useState<'chat' | 'besoin'>(vueInitiale)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const threadIdRef = useRef<string | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)

  // Rouvrir la conversation existante : c'est par elle qu'arrivent les
  // réponses humaines posées depuis le cockpit. Sans ce chargement, chaque
  // ouverture repartait de zéro et la réponse n'atteignait jamais le membre.
  useEffect(() => {
    let annule = false
    void fetchSupportThread().then(({ threadId, messages: histo }) => {
      if (annule || !threadId) return
      threadIdRef.current = threadId
      if (histo.length > 0) {
        setMessages(histo.map(m => ({ role: m.role, content: String(m.content ?? '') })))
      }
    })
    return () => { annule = true }
  }, [])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, sending])

  const send = useCallback(async () => {
    const text = input.trim()
    if (!text || sending) return
    setInput('')
    setMessages(prev => [...prev, { role: 'user', content: text }])
    setSending(true)
    const res = await sendSupportMessage(text, threadIdRef.current)
    setSending(false)
    if (res.reply) {
      threadIdRef.current = res.threadId ?? threadIdRef.current
      setMessages(prev => [...prev, { role: 'assistant', content: res.reply! }])
    } else {
      toast.error(res.error ?? t('support.indisponible'))
    }
  }, [input, sending])

  const talkToHuman = useCallback(async () => {
    const { email, notified } = await escalateSupport(threadIdRef.current)
    // L'équipe est prévenue par email serveur : rien d'autre à faire, la
    // réponse arrivera ICI, dans ce fil. Le mailto ne sert plus que de
    // secours quand le backend n'a pas pu envoyer (clé absente, panne).
    if (notified) {
      toast.success(t('support.equipePrevenue'))
      return
    }
    // Le brouillon d'email est écrit dans la langue de l'élève : c'est lui qui
    // le complète. L'objet, lui, reste fixe : il sert à l'équipe pour trier.
    const role = (r: string) =>
      r === 'user' ? t('support.roleMoi') : r === 'human' ? t('support.roleEquipe') : t('support.roleAssistant')
    const transcript = messages
      .map(m => `${role(m.role)} : ${m.content}`)
      .join('\n\n')
      .slice(0, 1400)
    const entree = `${t('support.mailBonjour')}\n\n${t('support.mailDecris')}`
    const body = transcript
      ? `${entree}\n\n${t('support.mailEchange')}\n${transcript}`
      : entree
    const url = `mailto:${email}?subject=${encodeURIComponent('Support — Le Carnet du Trader')}&body=${encodeURIComponent(body)}`
    chrome.tabs.create({ url })
  }, [messages])

  return (
    <div className="flex flex-col h-full min-h-[420px] p-4 gap-3">
      {/* En-tête */}
      <div className="flex items-center gap-2">
        <button
          onClick={onBack}
          className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded-md transition-colors"
          aria-label={t('commun.retour')}
        >
          <ArrowLeft size={16} />
        </button>
        {/* B7 (07/12) : la photo du bot ciel ouvre l'en-tête, comme sur le Journal, le site et la Masterclass. */}
        <img src={AVATAR_ASSISTANT} alt="" width={28} height={28} className="w-7 h-7 rounded-full flex-shrink-0 object-cover" />
        <h2 className="flex-1 text-sm font-semibold text-foreground">{NOM_ASSISTANT}</h2>
      </div>

      {/* Il me manque quelque chose : visible connecté ou non. */}
      <EntreeBesoin actif={vue === 'besoin'} onClick={() => setVue(v => (v === 'besoin' ? 'chat' : 'besoin'))} />

      {vue === 'besoin' ? (
        <div className="flex-1 overflow-y-auto pr-1">
          <FormulaireBesoin onOpenAccount={onOpenAccount} signal={signal} onEnvoye={onSignalEnvoye} />
        </div>
      ) : (<>
      {/* Fil */}
      <div className="flex-1 overflow-y-auto space-y-2 pr-1">
        {messages.length === 0 && (
          <div className="text-sm text-muted-foreground leading-relaxed p-3 bg-muted/40 rounded-lg">
            {t('support.accueil')}
          </div>
        )}
        {messages.map((m, i) => (
          <div
            key={i}
            className={`max-w-[85%] px-3 py-2 rounded-xl text-sm leading-relaxed whitespace-pre-wrap ${
              m.role === 'user'
                ? 'ml-auto bg-primary text-primary-foreground rounded-br-sm'
                : m.role === 'human'
                  ? 'mr-auto bg-blue-500/10 border border-blue-500/25 text-foreground rounded-bl-sm'
                  : 'mr-auto bg-muted/60 text-foreground/90 rounded-bl-sm'
            }`}
          >
            {/* Une vraie personne : on le dit, ça change tout pour le membre. */}
            {m.role === 'human' && (
              <span className="flex items-center gap-1 text-[10px] font-medium text-blue-600 dark:text-blue-400 mb-0.5">
                <User size={10} />
                {t('support.equipeAOK')}
              </span>
            )}
            {m.role === 'user' ? m.content : <Linkified text={m.content} />}
          </div>
        ))}
        {sending && (
          <div className="mr-auto flex items-center gap-2 px-3 py-2 text-muted-foreground">
            <Loader2 size={14} className="animate-spin" />
            <span className="text-xs">{t('support.ecrit')}</span>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* « Parler à un humain » — bandeau léger juste au-dessus de la saisie
          (placement demandé par Brice 28/08 : visible sans crier) */}
      <button
        onClick={talkToHuman}
        className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-lg border border-border/60 bg-muted/30 shadow-sm text-[11px] text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
        title={t('support.humainAide')}
      >
        <User size={12} />
        {t('support.humain')}
      </button>

      {/* Saisie */}
      <div className="flex items-end gap-2">
        <textarea
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              void send()
            }
          }}
          placeholder={t('support.placeholder')}
          rows={1}
          className="flex-1 resize-none text-sm bg-background border border-border rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary max-h-24"
        />
        <button
          onClick={() => void send()}
          disabled={sending || !input.trim()}
          className="w-9 h-9 rounded-full flex items-center justify-center bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-40 transition-colors flex-shrink-0"
          aria-label={t('commun.envoyer')}
        >
          <Send size={15} />
        </button>
      </div>
      </>)}
    </div>
  )
}

export default SupportView
