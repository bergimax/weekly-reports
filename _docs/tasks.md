# Backlog: Tool di Feedback Settimanale

Elenco dei task per la realizzazione dell'MVP. Ogni task è pensato per essere
completato in una singola sessione di lavoro e per essere comprensibile e
assegnabile senza dover leggere gli altri task. Riferimenti: `_docs/plan.md`
(specifica funzionale) e `_docs/architecture.md` (stack tecnico e schema dati).

## 1. Setup progetto vuoto con test passante
Goal: Avere uno scheletro Next.js funzionante con una pipeline di test verde.
Description: Inizializzare un progetto Next.js 16 (App Router) con TypeScript e Tailwind CSS, configurare un test runner (es. Vitest) e scrivere un singolo test banale che passa (es. su un componente placeholder o una funzione di utilità). Deve essere possibile eseguire `npm install` e i test con un solo comando, senza alcuna feature applicativa ancora implementata.

## 2. Schema dati Prisma e migrazioni iniziali
Goal: Avere il modello dati versionato e applicabile a un database Postgres.
Description: Tradurre lo schema Prisma bozza in `_docs/architecture.md` (User, Course, Group, GroupMember, FeedbackCycle, Submission, Feedback, Message) in un file `schema.prisma` completo, con enum e relazioni corrette. Generare ed eseguire la prima migrazione contro un'istanza Postgres locale (es. via Docker), verificando che il client Prisma si generi senza errori.

## 3. Login con Google e sessione con ruolo
Goal: Permettere il login via Google e ottenere una sessione con ruolo (professore/studente).
Description: Integrare Auth.js v5 con provider Google (Google Identity Services) per l'autenticazione. Dopo il login, la sessione deve esporre l'utente autenticato e il suo ruolo (`TEACHER`/`STUDENT`), letto dal record `User` nel database (assumendo che il record esista già — la creazione/sincronizzazione utenti è oggetto di un task separato).

## 4. Middleware di autorizzazione centralizzato
Goal: Avere funzioni riutilizzabili per proteggere le Route Handler in base al ruolo e all'appartenenza a un gruppo.
Description: Implementare `requireRole(role)` e `requireGroupMembership(groupId)` come helper da invocare a inizio di ogni Route Handler sensibile, che verificano la sessione corrente e restituiscono un errore 401/403 se il controllo fallisce. Includere test unitari che simulano sessioni con ruoli diversi e verificano l'accesso consentito/negato.

## 5. Import corsi, gruppi e studenti da Google Classroom
Goal: Popolare `Course`, `Group` e `GroupMember` a partire dai dati reali di Google Classroom.
Description: Implementare un job attivabile da UI ("Sincronizza") che chiama le API Classroom (`courses.list`, `courses.students.list`) e scrive/aggiorna i record locali corrispondenti. Gestire il caso di sincronizzazioni ripetute senza creare duplicati (upsert per `classroomCourseId`).

## 6. Upload file su Google Cloud Storage con signed URL
Goal: Permettere agli studenti di caricare un file PDF/Word direttamente su Cloud Storage.
Description: Creare una Route Handler che genera una signed URL di upload per un bucket GCS dedicato all'ambiente corrente, e un endpoint che registra il record `Submission` (fileUrl, fileType, submittedAt) una volta completato l'upload lato client. Validare che siano accettati solo file PDF e DOCX.

## 7. Servizio di conversione DOCX → PDF
Goal: Avere un servizio che converte i file Word caricati in PDF per una visualizzazione uniforme.
Description: Realizzare (o integrare) un servizio containerizzato basato su LibreOffice/Gotenberg che riceve un file DOCX da Cloud Storage e restituisce il PDF convertito, salvato a sua volta nel bucket. Documentare i limiti noti (tempi di conversione, formati non supportati) e i requisiti di deploy del container.

## 8. Visualizzatore PDF split-screen
Goal: Mostrare il contenuto di una consegna (PDF) all'interno dell'app senza download.
Description: Integrare `react-pdf` per renderizzare un PDF passato via URL firmata in un pannello a sinistra dello schermo. Il componente deve gestire stati di caricamento ed errore (es. URL scaduta) ed essere riutilizzabile sia nella vista professore che, in futuro, in altre schermate.

## 9. Dashboard professore con stato dei gruppi
Goal: Dare al professore una vista d'insieme dello stato di tutti i gruppi seguiti.
Description: Implementare la dashboard principale del professore con l'elenco dei gruppi dei propri corsi, ciascuno con un indicatore visivo (semaforo verde/giallo/rosso) derivato dal campo `status` dell'ultimo `FeedbackCycle` (PENDING/SUBMITTED/REVIEWED). Cliccando su un gruppo si naviga verso il dettaglio (oggetto di altri task).

## 10. Schermata di valutazione — feedback di gruppo
Goal: Permettere al professore di assegnare un punteggio e un commento al progetto di un gruppo.
Description: Costruire la schermata split-screen (viewer file a sinistra, form a destra) con il tab "Valutazione di Gruppo": selettore punteggio numerico e campo commento testuale, che salva un record `Feedback` con `targetUserId = null`. Il viewer file può usare il componente del task 8 come dipendenza, ma la UI del form va sviluppata qui.

## 11. Schermata di valutazione — feedback individuali
Goal: Permettere al professore di assegnare feedback separati ai singoli membri del gruppo.
Description: Aggiungere il tab "Valutazioni Individuali" alla schermata di valutazione, con un menu a tendina per selezionare uno studente del gruppo e un form punteggio/commento analogo a quello di gruppo, che salva un record `Feedback` con `targetUserId` valorizzato allo studente selezionato.

## 12. Dashboard studente con trend e proiezione voto
Goal: Mostrare allo studente l'andamento dei propri voti e una proiezione del voto finale.
Description: Implementare la dashboard personale dello studente con un grafico a linee (Recharts) che mostra i punteggi ricevuti nel tempo (feedback di gruppo + individuali visibili a lui) e un box con la proiezione del voto finale calcolata come media (semplice, da definire in dettaglio) dei punteggi accumulati.

## 13. Area di consegna per lo studente
Goal: Dare allo studente un'interfaccia semplice per caricare il file settimanale.
Description: Realizzare l'interfaccia di upload (drag&drop o selezione file) che usa l'endpoint del task 6 per caricare un PDF/Word associato al `FeedbackCycle` corrente del proprio gruppo, mostrando stato di avanzamento e conferma di consegna avvenuta.

## 14. Vista feedback e chat dello studente
Goal: Permettere allo studente di leggere il proprio feedback e rispondere in un thread.
Description: Implementare la schermata che mostra allo studente il feedback di gruppo e il proprio feedback individuale (rispettando le regole di privacy — vedi task 16), con un campo di testo per inviare messaggi nel thread (`Message`) legato al `Feedback`. Il polling per aggiornare la chat può usare SWR/React Query con refetch ogni 15-30s.

## 15. Inbox del professore per i thread aperti
Goal: Dare al professore un unico punto da cui gestire tutte le domande/risposte degli studenti.
Description: Costruire il pannello "Inbox" che elenca tutti i thread (`Message`) con attività recente su feedback dati dal professore, raggruppati per gruppo/studente, con link diretto alla conversazione corrispondente per rispondere.

## 16. Regole di accesso al feedback lato server
Goal: Garantire che ogni query sui `Feedback` rispetti le regole di privacy definite nella specifica.
Description: Implementare un layer di accesso ai dati (query helper o Prisma middleware) che, dato l'utente in sessione, filtra i `Feedback` restituiti: uno studente vede solo il feedback di gruppo dei propri gruppi e i propri feedback individuali, mai quelli di altri membri. Scrivere test che verificano esplicitamente il caso di tentato accesso a un feedback individuale altrui.

## 17. Notifiche via Google Classroom
Goal: Notificare nuove consegne, voti e messaggi tramite il sistema nativo di Classroom, senza email.
Description: Integrare le Classroom Push Notifications (Cloud Pub/Sub) per inviare un evento quando avviene una nuova consegna, un nuovo voto o un nuovo messaggio nel thread, così che compaia nel feed nativo di Google Classroom dell'utente coinvolto.

## 18. Configurazione ambienti e deploy su Vercel
Goal: Avere l'app deployabile su Vercel con ambienti separati per dev/staging/prod.
Description: Configurare il progetto su Vercel con Preview Deployments automatici sulle PR e Production su merge in `main`, definendo le variabili d'ambiente necessarie (`DATABASE_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GCS_BUCKET`, `GCS_SERVICE_ACCOUNT_KEY`, `NEXTAUTH_SECRET`) per ciascun ambiente, senza ancora collegare un database di produzione reale.
