# Profili di accesso del workspace

Il proprietario e gli amministratori del workspace gestiscono i profili da **Impostazioni → Utenti e permessi**. La console globale resta riservata agli amministratori di sistema.

## Invitare una persona

1. Apri **Profili → Nuovo profilo**, scegli un nome e seleziona almeno un permesso. Modificando un profilo aggiorni i permessi di tutti gli utenti associati.
2. Torna a **Utenti e permessi**, apri **Utenti → Invita utente** e seleziona email, profilo e società autorizzate. In assenza di profili puoi creare il primo durante l’invito.
3. L’invito rimane disponibile per 7 giorni. Puoi revocarlo da **Inviti in attesa** e inviarne uno nuovo. Il destinatario può accettare o rifiutare da **Workspace** dopo l’accesso con l’indirizzo verificato. L’invito da solo non assegna alcun accesso.
4. Chi possiede già un account mantiene le proprie credenziali. Chi è nuovo si registra con lo stesso indirizzo, crea il workspace personale e verifica l’email. L’invito compare anche se la notifica email non è partita. La verifica di una nuova registrazione richiede la posta configurata.
5. Con **Accetta** si apre il workspace condiviso con il profilo e le società autorizzate. La sezione **Area di lavoro** elenca le funzioni assegnate. Il selettore società appare quando sono disponibili almeno due società attive.

## Cambiare workspace

Apri **Workspace** dal menu utente o dalla barra dell’area di lavoro. **Cambia** attiva il workspace scelto nella sessione corrente e seleziona una delle società consentite. Se hai inviti in attesa o più workspace, la pagina si apre anche dopo il normale accesso. Se non sei proprietario di un workspace, **Crea workspace** ti permette di aprirne uno personale, con dati separati.

Per un contabile o lettore già presente nel workspace seleziona **Modifica** accanto al membro. Gli amministratori, il proprietario e il proprio account sono protetti.

Per sospendere un utente con profilo, seleziona **Modifica** e poi **Sospendi accesso**. Per riattivarlo seleziona le società e salva. La sospensione riguarda il workspace. Le informazioni già aperte nel browser possono restare visibili fino a un aggiornamento della pagina.

## Esempi

| Profilo | Permessi da selezionare |
|---|---|
| Consultazione magazzino | Tracking prodotti → Visualizzazione prodotti. Include il download di documenti e fatture. |
| Gestione magazzino senza eliminazione dei lotti | Tracking prodotti → Inserimento e Modifica. La modifica permette anche di rimuovere allegati. |
| Cassiere | Registratore di cassa → Inserimento scontrini. Attiva Modifica in Scontrini propri per consentire correzioni senza autorizzare la modifica degli scontrini altrui. |
| Supervisore | Una o più liste in sola lettura. Le spese comprendono anche gli stipendi. |

Il numero accanto a ogni sezione indica quanti permessi sono attivi sul totale disponibile. Modifica e rimozione abilitano anche la visualizzazione. Disattivando la visualizzazione si disattivano le operazioni che la richiedono. Per il registratore, l’inserimento resta indipendente dallo storico. Ogni gruppo ha i propri permessi di visualizzazione, modifica e rimozione. Il gruppo **Scontrini di altri utenti** include quelli del proprietario, degli amministratori e gli eventuali scontrini storici senza autore certo. Un operatore può consultare lo storico di tutti e correggere solo i propri scontrini.

L’autore è chi registra o importa lo scontrino e resta invariato nelle modifiche successive. La migrazione `20261228110000_receipt_creator` recupera gli autori storici dal registro di creazione. I profili precedenti mantengono le autorizzazioni su entrambi i gruppi.

Le liste limitate mostrano 30 risultati per pagina. Incassi e scontrini hanno permessi distinti. Clienti e fornitori mostrano i nominativi del workspace. Le impostazioni sono condivise da tutte le società. Per categorie, canali, banche e metodi puoi assegnare visualizzazione, inserimento, modifica e rimozione. Per gli enti fiscali puoi assegnare archiviazione e ripristino. In Pagamento e accredito, **Configurazione cassa** controlla i metodi abilitati, il pagamento rapido e gli instradamenti.

I profili precedenti conservano le operazioni già abilitate. Al primo salvataggio i permessi di gestione vengono memorizzati come singole operazioni.

## Distribuzione e manutenzione

Applicare le migrazioni `20261228090000_workspace_access_profiles`, `20261228110000_receipt_creator` e `20261228120000_workspace_invitations` con il flusso di deploy del progetto e rigenerare il client Prisma. Non sono richiesti reset o nuovi seed. Le appartenenze prive di profilo mantengono le autorizzazioni precedenti.

L’assegnazione salva il ruolo di base VIEWER e usa il profilo come fonte esclusiva dei permessi applicativi. I controlli di pagina e API in `lib/auth.ts` leggono il profilo del membro corrente. Per le nuove funzioni definire il permesso in `lib/access-profile.ts`, aggiungerlo all’editor e abilitare esplicitamente le operazioni lato server. Verificare anche la società e il workspace nelle query. Le modifiche ai profili e alle assegnazioni vengono registrate nel log del workspace.
