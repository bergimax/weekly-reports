# Weekly Reports — Tool di Feedback Settimanale

Web app per gestire cicli settimanali di feedback tra professori e studenti,
integrata con Google Classroom. Il professore valuta le consegne di gruppo
(PDF/Word) con un punteggio e un commento, sia a livello di gruppo che
individuale; lo studente vede il proprio andamento nel tempo, carica i
file e discute il feedback ricevuto in un thread di messaggi.

Stack: Next.js 16 (App Router) + TypeScript + Tailwind, Prisma + PostgreSQL,
Auth.js (login Google), Google Cloud Storage (upload file), Gotenberg su
Cloud Run (conversione DOCX → PDF), Google Classroom API (import corsi/
studenti), Vercel (hosting).

Questo README spiega passo passo come far girare il progetto in locale.
Non è richiesta alcuna conoscenza pregressa del progetto: segui i passaggi
nell'ordine indicato.

## Indice

1. [Prerequisiti](#1-prerequisiti)
2. [Primo setup del progetto](#2-primo-setup-del-progetto)
3. [Database PostgreSQL locale](#3-database-postgresql-locale)
4. [Credenziali Google (login + Classroom)](#4-credenziali-google-login--classroom)
5. [Google Cloud Storage (upload file)](#5-google-cloud-storage-upload-file)
6. [Servizio di conversione DOCX → PDF](#6-servizio-di-conversione-docx--pdf)
7. [Avvio dell'app](#7-avvio-dellapp)
8. [Test, build e lint](#8-test-build-e-lint)
9. [Struttura del progetto](#9-struttura-del-progetto)
10. [Deploy su Vercel](#10-deploy-su-vercel)
11. [Come è organizzato il lavoro](#11-come-è-organizzato-il-lavoro)
12. [Problemi comuni](#12-problemi-comuni)

---

## 1. Prerequisiti

Installa questi strumenti prima di iniziare:

- **Node.js 22 o superiore** — verifica con `node -v`. Se non ce l'hai,
  scaricalo da [nodejs.org](https://nodejs.org/).
- **npm** — installato insieme a Node.js. Verifica con `npm -v`.
- **Git** — verifica con `git -v`.
- **Un database PostgreSQL** — in locale il modo più semplice è
  [Docker](https://www.docker.com/) (vedi [sezione 3](#3-database-postgresql-locale)).
  In alternativa va bene anche un'istanza Postgres installata direttamente
  sul tuo computer, o un servizio cloud (es. [Neon](https://neon.tech), che
  offre un piano gratuito).

Nessun altro strumento è obbligatorio per far partire l'app in locale con
dati finti. Le sezioni 4-6 (Google OAuth, Google Cloud Storage, servizio di
conversione) servono solo per usare le funzionalità reali collegate a
Google/GCP — puoi saltarle in un primo momento e l'app parte comunque,
semplicemente login e upload non funzioneranno.

## 2. Primo setup del progetto

```sh
git clone https://github.com/bergimax/weekly-reports.git
cd weekly-reports
```

**Importante — l'ordine qui sotto non è intercambiabile.** Il progetto usa
Prisma, che durante `npm install` genera automaticamente il client
(`postinstall: prisma generate`). Questo passaggio richiede che la
variabile `DATABASE_URL` sia già *presente* nell'ambiente (non deve essere
raggiungibile, basta che esista come stringa) — altrimenti `npm install`
fallisce con un errore. Per questo il file `.env` va creato **prima** di
installare le dipendenze, non dopo:

```sh
cp .env.example .env
npm install
```

Se hai già lanciato `npm install` prima di creare `.env` e ha dato errore,
non preoccuparti: crea `.env` come sopra e rilancia `npm install`.

## 3. Database PostgreSQL locale

Il modo più semplice è usare Docker per avere un Postgres locale senza
installare nulla sul sistema:

```sh
docker run --name weekly-reports-db \
  -e POSTGRES_USER=user \
  -e POSTGRES_PASSWORD=password \
  -e POSTGRES_DB=weekly_reports \
  -p 5432:5432 \
  -d postgres:18
```

Questo comando scarica ed avvia un container Postgres 18 in background,
esposto sulla porta `5432`. Per fermarlo in futuro: `docker stop
weekly-reports-db`; per riavviarlo: `docker start weekly-reports-db`.

Apri `.env` e verifica che `DATABASE_URL` corrisponda alle credenziali usate
sopra (i valori di default in `.env.example` sono già compatibili):

```
DATABASE_URL="postgresql://user:password@localhost:5432/weekly_reports?schema=public"
```

Applica lo schema del database (crea le tabelle):

```sh
npx prisma migrate dev
```

Se preferisci non usare Docker, va bene qualsiasi Postgres raggiungibile
(installazione locale o servizio cloud come Neon): basta aggiornare
`DATABASE_URL` in `.env` con la connection string corretta e lanciare lo
stesso comando `npx prisma migrate dev`.

## 4. Credenziali Google (login + Classroom)

**Questa sezione è facoltativa per lo sviluppo iniziale.** Senza queste
credenziali l'app parte, ma il login con Google e la sincronizzazione con
Classroom non funzionano.

Per abilitarli:

1. Vai su [Google Cloud Console](https://console.cloud.google.com/) e crea
   (o seleziona) un progetto.
2. Vai su **API e servizi → Credenziali → Crea credenziali → ID client
   OAuth**. Tipo applicazione: "Applicazione web".
3. In **URI di reindirizzamento autorizzati** aggiungi:
   `http://localhost:3000/api/auth/callback/google`
4. Copia **Client ID** e **Client Secret** generati e incollali in `.env`:
   ```
   GOOGLE_CLIENT_ID="il-tuo-client-id"
   GOOGLE_CLIENT_SECRET="il-tuo-client-secret"
   ```
5. Nella stessa Console, vai su **API e servizi → Libreria** e abilita
   **Google Classroom API**.
6. Genera un secret per Auth.js (usato per firmare le sessioni):
   ```sh
   openssl rand -base64 32
   ```
   Incolla il risultato in `.env` come `NEXTAUTH_SECRET`. `NEXTAUTH_URL`
   può restare `http://localhost:3000` per lo sviluppo locale.

L'app richiede gli scope: `openid email profile
https://www.googleapis.com/auth/classroom.courses.readonly
https://www.googleapis.com/auth/classroom.rosters.readonly`.

Per poter effettivamente fare login serve inoltre un record `User` nel
database con il tuo `googleId`/email e `role: TEACHER` (il login non crea
da solo il primo utente amministratore) — puoi crearlo a mano tramite
`npx prisma studio` (si apre un'interfaccia grafica sul database) o con uno
script `seed`.

## 5. Google Cloud Storage (upload file)

**Anche questa sezione è facoltativa.** Senza queste credenziali, tutto il
resto dell'app funziona ma l'upload dei file da parte degli studenti no.

1. Nello stesso progetto Google Cloud, vai su **Cloud Storage → Bucket →
   Crea** e crea un bucket privato (nome a tua scelta).
2. Vai su **IAM e amministrazione → Service Account → Crea service
   account**, assegnagli il ruolo "Storage Object Admin" limitato al
   bucket appena creato.
3. Genera una chiave JSON per il service account (**Chiavi → Aggiungi
   chiave → Crea nuova chiave → JSON**) e scaricala.
4. In `.env`, imposta:
   ```
   GCS_BUCKET="nome-del-tuo-bucket"
   GCS_SERVICE_ACCOUNT_KEY='{ ...contenuto del file JSON scaricato... }'
   ```
   (incolla l'intero contenuto del file JSON su una riga, tra apici
   singoli). In alternativa, se preferisci non incollare la chiave in
   `.env`, puoi lasciare `GCS_SERVICE_ACCOUNT_KEY` vuoto e impostare invece
   la variabile d'ambiente standard di Google
   `GOOGLE_APPLICATION_CREDENTIALS` con il percorso del file JSON.

## 6. Servizio di conversione DOCX → PDF

**Facoltativo.** Serve solo per visualizzare correttamente le consegne
caricate in formato Word (i PDF caricati direttamente funzionano sempre
senza questo servizio).

Il servizio è [Gotenberg](https://gotenberg.dev), un container Docker
pronto all'uso, pensato per girare su Google Cloud Run. Per farlo partire:

```sh
gcloud run deploy pdf-converter \
  --image gotenberg/gotenberg:8 \
  --region europe-west1 \
  --memory 2Gi \
  --cpu 2 \
  --timeout 120s \
  --concurrency 4 \
  --no-allow-unauthenticated \
  --set-env-vars GOTENBERG_API_TIMEOUT=90s
```

Richiede il [`gcloud` CLI](https://cloud.google.com/sdk/docs/install)
installato e autenticato (`gcloud auth login`) sullo stesso progetto Google
Cloud usato per il bucket. Dopo il deploy, imposta in `.env`:

```
PDF_CONVERTER_URL="https://pdf-converter-xxxxx.run.app"   # URL restituito dal deploy
PDF_CONVERTER_SECRET="una-stringa-segreta-a-tua-scelta"
```

Dettagli, limiti noti e scelte di configurazione:
`_docs/services/pdf-conversion.md`.

## 7. Avvio dell'app

Con `.env` configurato (almeno con `DATABASE_URL`) e le migrazioni
applicate:

```sh
npm run dev
```

L'app è disponibile su [http://localhost:3000](http://localhost:3000).

## 8. Test, build e lint

```sh
npm test                                      # tutta la suite di test
npx vitest run tests/nome-del-file.test.ts    # un singolo file di test
npm run build                                 # build di produzione
npm run lint                                  # linting
```

## 9. Struttura del progetto

```
src/            codice dell'applicazione (Next.js App Router)
prisma/         schema del database e migrazioni
tests/          test (Vitest)
_docs/          documentazione di processo e dei servizi esterni
  services/      note tecniche su deploy e conversione PDF
  outdated/      documenti di pianificazione iniziale, superati dal codice
team/           descrizione dei ruoli usati nel processo di sviluppo
```

## 10. Deploy su Vercel

Il progetto è pronto per il deploy (build verificata, nessuna
configurazione aggiuntiva necessaria oltre alle variabili d'ambiente), ma
va collegato manualmente a un account Vercel:

1. Su [vercel.com](https://vercel.com), **Add New Project** → importa
   `bergimax/weekly-reports` da GitHub.
2. Una volta collegato, Vercel crea automaticamente un Preview Deployment
   per ogni pull request e un deploy in Production a ogni merge sul branch
   `master`.
3. In **Project Settings → Environment Variables**, configura per ciascun
   ambiente (Development, Preview, Production) tutte le variabili elencate
   in `.env.example`: `DATABASE_URL`, `GOOGLE_CLIENT_ID`,
   `GOOGLE_CLIENT_SECRET`, `GCS_BUCKET`, `GCS_SERVICE_ACCOUNT_KEY`,
   `PDF_CONVERTER_URL`, `PDF_CONVERTER_SECRET`, `NEXTAUTH_URL` (l'URL reale
   del deployment per quell'ambiente) e `NEXTAUTH_SECRET` — genera un
   secret **diverso per ogni ambiente** con `openssl rand -base64 32`, non
   riusare lo stesso valore.

Dettagli e note su questo passaggio: `_docs/services/deployment.md`.

## 11. Come è organizzato il lavoro

Il lavoro è tracciato tramite issue GitHub, una alla volta, con un
processo a ruoli (PM → Engineer → QA) descritto in `_docs/process.md` e
`team/`. Non è necessario conoscere questo processo per far girare
l'app — è rilevante solo se contribuisci a nuove funzionalità.

## 12. Problemi comuni

**`npm install` fallisce subito, prima ancora di scaricare i pacchetti.**
Manca `.env`, oppure `DATABASE_URL` non è impostata al suo interno. Vedi
[sezione 2](#2-primo-setup-del-progetto): crea `.env` da `.env.example`
*prima* di lanciare `npm install`.

**L'app parte ma il pulsante di login con Google non funziona / dà
errore.** Le variabili `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` non sono
configurate, oppure l'URI di reindirizzamento non è stato aggiunto nella
Google Cloud Console. Vedi [sezione 4](#4-credenziali-google-login--classroom).

**Riesco a fare login ma vengo rifiutato / nessun ruolo assegnato.** Manca
il record `User` corrispondente nel database. Vedi l'ultimo paragrafo della
[sezione 4](#4-credenziali-google-login--classroom).

**L'upload dei file non funziona.** Mancano le variabili `GCS_BUCKET` /
`GCS_SERVICE_ACCOUNT_KEY`. Vedi [sezione 5](#5-google-cloud-storage-upload-file).

**I file Word caricati non si visualizzano (i PDF sì).** Manca il servizio
di conversione (`PDF_CONVERTER_URL` / `PDF_CONVERTER_SECRET`). Vedi
[sezione 6](#6-servizio-di-conversione-docx--pdf).

**Ho cambiato `prisma/schema.prisma` e l'app si lamenta di colonne
mancanti.** Serve una nuova migrazione: `npx prisma migrate dev --name
descrizione-della-modifica`.
