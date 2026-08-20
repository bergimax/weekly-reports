# Architettura Tecnica: Tool di Feedback Settimanale

> Documento di architettura basato su `_docs/plan.md`. Versioni software verificate via ricerca web al 17/08/2026.

## 1. Stack Tecnologico e Versioni di Riferimento

| Livello | Tecnologia | Versione (ago 2026) | Note |
|---|---|---|---|
| Runtime | Node.js | **24.x** (Active LTS) | Node 26 è "Current" fino a ott. 2026, quando entrerà in LTS; per produzione oggi si usa la linea 24. |
| Framework full-stack | Next.js | **16.3.x** | App Router, Turbopack di default, React 19.2 integrato, Cache Components. |
| UI library | React | **19.2.8** | Versione stabile più recente, bundlata da Next 16.3. |
| Linguaggio | TypeScript | **7.0.2** (compilatore nativo Go) ⚠️ | 10x più veloce in build/typecheck. Appena rilasciato (ago 2026): valutare maturità del supporto negli editor/plugin prima di adottarlo in produzione; fallback sicuro = ultima 5.x. |
| Styling | Tailwind CSS | **4.3.3** | Utility CSS-first, scrollbar styling nativo, nuove palette. |
| Componenti UI | shadcn/ui | **CLI v4** (su Base UI) | Componenti copiati nel repo, non una dipendenza a runtime; nuovi progetti usano Base UI al posto di Radix. |
| ORM | Prisma ORM | **7.4.2** | Versione raccomandata per produzione; Prisma 8 (rewrite full-TypeScript) è in anteprima, da non usare ancora. |
| Database | PostgreSQL | **18.6** | Ultima minor stabile; PostgreSQL 19 è in beta, non pronto per produzione. |
| Autenticazione | Auth.js (NextAuth) | **v5 (`next-auth@5`)** + Google provider | Richiesto per compatibilità con App Router di Next 16. |
| Grafici (trend voti) | Recharts | **3.10.1** | Per il grafico a linee nella dashboard studente. |
| Visualizzatore PDF | react-pdf (pdfjs-dist) | **10.4.1** (pdf.js 5.7.284) | Rendering PDF lato client via Canvas. |
| Hosting | Vercel | — | Deploy nativo per Next.js, integrazione CI/CD da Git. |
| Storage file | Google Cloud Storage | — | Bucket privato + signed URL per upload/lettura PDF/Word. |
| Integrazione didattica | Google Classroom API | **v1** | REST API stabile, nessun cambio di versione major. |
| Sign-in | Google Identity Services (GIS) | ultima versione web | Sostituisce le vecchie librerie "Google Sign-In" deprecate. |

**Raccomandazione pratica:** partire con TypeScript 5.9 (ultima release "classica") se il tooling (ESLint, plugin IDE) non ha ancora pieno supporto per il compilatore nativo 7.0; migrare a TS 7 non appena l'ecosistema (Next.js, shadcn, Prisma) confermi compatibilità piena.

## 2. Panoramica dell'Architettura

```mermaid
flowchart TB
    subgraph Client["Browser (Next.js App Router, React 19)"]
        UI[UI Professore / Studente]
    end

    subgraph Vercel["Vercel — Next.js 16 (SSR/RSC + API Routes)"]
        APP[App Server]
        API[Route Handlers /api/*]
        AUTHJS[Auth.js v5]
    end

    subgraph GCP["Google Cloud"]
        GCS[(Cloud Storage\nfile PDF/Word)]
    end

    subgraph Google["Google Workspace"]
        GIS[Google Identity Services]
        CLASSROOM[Google Classroom API v1]
    end

    subgraph DB["PostgreSQL 18 (es. Neon / Cloud SQL)"]
        PG[(Dati: utenti, gruppi,\nconsegne, feedback, thread)]
    end

    UI -->|HTTPS| APP
    APP --> API
    API --> AUTHJS
    AUTHJS --> GIS
    API -->|Prisma ORM 7| PG
    API -->|upload/signed URL| GCS
    API -->|sync studenti/gruppi,\nnotifiche| CLASSROOM
    UI -->|anteprima file| GCS
```

**Flusso principale:**
1. Login con Google (GIS + Auth.js) → sessione con ruolo (professore/studente) derivato dai dati Classroom.
2. Il professore importa corso/gruppi da Classroom (Classroom API) → popolamento tabelle locali.
3. Lo studente carica PDF/Word → upload diretto a Cloud Storage tramite signed URL → record in Postgres.
4. Il professore valuta in split-screen (viewer file a sinistra, form voto/commento a destra) → scrittura in Postgres.
5. Notifiche di nuove consegne/voti/messaggi inviate via Classroom API (nessuna email).

## 3. Modello Dati (schema Prisma — bozza)

```prisma
model User {
  id            String   @id @default(cuid())
  googleId      String   @unique
  email         String   @unique
  name          String
  role          Role
  memberships   GroupMember[]
  feedbacksGiven Feedback[] @relation("TeacherFeedback")
}

enum Role {
  TEACHER
  STUDENT
}

model Course {
  id                String  @id @default(cuid())
  classroomCourseId String  @unique
  name              String
  groups            Group[]
}

model Group {
  id         String        @id @default(cuid())
  course     Course        @relation(fields: [courseId], references: [id])
  courseId   String
  name       String
  members    GroupMember[]
  cycles     FeedbackCycle[]
}

model GroupMember {
  id      String @id @default(cuid())
  group   Group  @relation(fields: [groupId], references: [id])
  groupId String
  user    User   @relation(fields: [userId], references: [id])
  userId  String
}

// Un ciclo = una settimana di consegna/valutazione per un gruppo
model FeedbackCycle {
  id           String     @id @default(cuid())
  group        Group      @relation(fields: [groupId], references: [id])
  groupId      String
  weekLabel    String
  status       CycleStatus @default(PENDING) // semaforo verde/giallo/rosso
  submission   Submission?
  groupFeedback Feedback?  @relation("GroupFeedback")
  individualFeedbacks Feedback[] @relation("IndividualFeedback")
}

enum CycleStatus {
  PENDING   // rosso
  SUBMITTED // giallo
  REVIEWED  // verde
}

model Submission {
  id           String   @id @default(cuid())
  cycle        FeedbackCycle @relation(fields: [cycleId], references: [id])
  cycleId      String   @unique
  fileUrl      String   // path nel bucket GCS
  fileType     FileType
  submittedAt  DateTime @default(now())
}

enum FileType {
  PDF
  DOCX
}

model Feedback {
  id           String   @id @default(cuid())
  cycle        FeedbackCycle @relation("IndividualFeedback", fields: [cycleId], references: [id])
  cycleId      String
  teacher      User     @relation("TeacherFeedback", fields: [teacherId], references: [id])
  teacherId    String
  targetUser   User?    @relation(fields: [targetUserId], references: [id]) // null = feedback di gruppo
  targetUserId String?
  score        Int
  comment      String
  thread       Message[]
  createdAt    DateTime @default(now())
}

model Message {
  id         String   @id @default(cuid())
  feedback   Feedback @relation(fields: [feedbackId], references: [id])
  feedbackId String
  author     User     @relation(fields: [authorId], references: [id])
  authorId   String
  body       String
  createdAt  DateTime @default(now())
}
```

## 4. Regole di Accesso (Privacy — sezione 4 del piano)

Applicate a livello di query (Prisma `where`) in ogni Route Handler, non solo in UI:

- **Professore:** accesso completo a tutti i gruppi/studenti dei propri corsi.
- **Studente:** può leggere `Feedback` di gruppo (`targetUserId = null`) dei gruppi a cui appartiene, e `Feedback` individuali dove `targetUserId = <proprio id>`. Nessun accesso ai `Feedback` individuali di altri membri.
- Ogni Route Handler applica un middleware di autorizzazione centralizzato (`requireRole`, `requireGroupMembership`) prima di eseguire query sensibili — evitare di fidarsi solo di filtri client-side.

## 5. Visualizzazione File (split-screen)

- **PDF:** rendering diretto nel browser con `react-pdf` (pdf.js), nessuna dipendenza esterna.
- **Word (.docx):** due opzioni, in ordine di preferenza:
  1. **Conversione lato server** DOCX→PDF all'upload (es. servizio containerizzato basato su LibreOffice/Gotenberg), poi stesso viewer PDF per entrambi i formati — esperienza uniforme, nessuna dipendenza da servizi terzi in fase di visualizzazione.
  2. Fallback: embed di Google Drive/Office Viewer via iframe puntato a una signed URL pubblica temporanea — più rapido da implementare ma dipendente da servizio esterno e meno affidabile per URL firmate a scadenza breve.
- **Raccomandazione:** opzione 1 per l'MVP, per coerenza e per non dipendere da un viewer esterno che potrebbe non gestire bene URL firmate temporanee.

## 6. Integrazione Google Classroom

- **Auth:** Google Identity Services per il login; scope OAuth Classroom (`classroom.courses.readonly`, `classroom.rosters.readonly`, `classroom.push-notifications`) richiesti al primo accesso del professore.
- **Import dati:** job (manuale, trigger da UI "Sincronizza") che chiama `courses.list`, `courses.students.list`, `courses.courseWork.list` per popolare `Course`/`Group`/`GroupMember` locali. Nessuna sincronizzazione realtime continua nell'MVP — sync su richiesta o cron giornaliero leggero.
- **Notifiche:** uso delle Classroom Push Notifications (Cloud Pub/Sub) per far comparire eventi nel feed nativo di Classroom, come da requisito "nessuna email esterna".

## 7. Chat/Thread sui Feedback

Volume atteso basso (1 ciclo/settimana per gruppo), quindi per l'MVP non serve infrastruttura realtime dedicata:
- **MVP:** polling leggero (SWR/React Query, refetch ogni 15-30s quando il thread è aperto) sui `Message` via Route Handler.
- **Evoluzione futura (se serve realtime vero):** Server-Sent Events dal Route Handler, o servizio gestito (Pusher Channels / Ably) se il volume cresce.

## 8. Deployment e Ambienti

- **Hosting app:** Vercel (Preview Deployments automatici per PR, Production su merge in `main`).
- **Database:** Postgres gestito compatibile (es. Neon, Supabase, o Cloud SQL) — serverless/autoscaling per allinearsi al traffico intermittente (picchi settimanali in prossimità delle scadenze).
- **File storage:** bucket Google Cloud Storage dedicato per ambiente (`dev`, `staging`, `prod`), accesso via signed URL con scadenza breve.
- **Variabili d'ambiente:** `DATABASE_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GCS_BUCKET`, `GCS_SERVICE_ACCOUNT_KEY`, `NEXTAUTH_SECRET`.

## 9. Rischi e Punti Aperti

- **TypeScript 7.0** è appena uscito (ago 2026): verificare compatibilità con ESLint/plugin IDE prima di adottarlo; piano B = restare su TS 5.9 per l'MVP.
- **Auth.js v5** è ancora distribuito come tag `beta` su npm: monitorare il canale ufficiale per la GA prima del go-live in produzione.
- **Conversione DOCX→PDF** lato server introduce un servizio aggiuntivo (LibreOffice/Gotenberg) da gestire e scalare — da validare con un piccolo spike prima di impegnarsi sull'MVP.
- **Quote Google Classroom API:** verificare i limiti di quota per l'ambito dell'istituto/dominio prima del rollout su larga scala.

## Fonti consultate (ago 2026)

- Next.js: [endoflife.date/nextjs](https://endoflife.date/nextjs), [The Register](https://www.theregister.com/devops/2026/08/04/nextjs-163-aims-to-reduce-dreaded-fatal-error-messages/5283036)
- React: [react.dev/versions](https://react.dev/versions), [endoflife.date/react](https://endoflife.date/react)
- Node.js: [nodejs.org release schedule](https://nodejs.org/en/blog/announcements/evolving-the-nodejs-release-schedule)
- PostgreSQL: [postgresql.org news](https://www.postgresql.org/about/news/postgresql-184-1710-1614-1518-and-1423-released-3297/)
- Prisma: [prisma.io/changelog](https://www.prisma.io/changelog), [Prisma 7 announcement](https://www.prisma.io/blog/announcing-prisma-orm-7-0-0)
- TypeScript: [InfoQ TS 7.0](https://www.infoq.com/news/2026/08/typescript-7-released/)
- Tailwind CSS: [endoflife.date/tailwind-css](https://endoflife.date/tailwind-css)
- Auth.js/NextAuth: [authjs.dev/getting-started/providers/google](https://authjs.dev/getting-started/providers/google), [npmjs.com/package/next-auth](https://www.npmjs.com/package/next-auth)
- shadcn/ui: [ui.shadcn.com/docs/changelog](https://ui.shadcn.com/docs/changelog)
- Google Classroom API: [developers.google.com/workspace/classroom/reference/rest](https://developers.google.com/workspace/classroom/reference/rest)
- Google Identity Services: [developers.google.com/identity/gsi/web/guides/overview](https://developers.google.com/identity/gsi/web/guides/overview)
- react-pdf / pdf.js: [npmjs.com/package/react-pdf](https://www.npmjs.com/package/react-pdf)
- Recharts: [npmjs.com/package/recharts](https://www.npmjs.com/package/recharts)
- Vercel Blob vs GCS: [vercel.com/docs/vercel-blob](https://vercel.com/docs/vercel-blob)
