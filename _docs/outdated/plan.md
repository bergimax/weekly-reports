# Specifica Progetto: Tool di Feedback Settimanale

## 1. Panoramica Generale
*   **Scopo:** Gestione di cicli settimanali di feedback per progetti studenteschi.
*   **Utenti Principali:** Da Professore a Studenti.
*   **Piattaforma:** Web App integrata strettamente con **Google Classroom**.

## 2. Flusso e Formato del Feedback
*   **Formato Valutazione:** Punteggio numerico + Commento a testo libero.
*   **Approccio Ibrido:** Il professore assegna un feedback generale per il progetto di gruppo e feedback specifici per i singoli membri del team.
*   **Gestione Scadenze:** Flessibile. Nessun blocco di sistema o alert stringente per consegne ritardate. Il professore valuta i tempi in autonomia.
*   **Interattività:** Gli studenti possono rispondere ai commenti del professore creando un thread (stile chat) per chiedere chiarimenti prima della consegna successiva.

## 3. Gestione dei File (Consegna)
*   **Punto di partenza:** Consegna del materiale all'interno del tool settimanale.
*   **Formato File:** Documenti PDF o Word.
*   **Visualizzazione:** Lettura integrata nello strumento tramite visualizzatore (split-screen) senza necessità di scaricare i file localmente.

## 4. Privacy e Visibilità
*   **Livello di Privacy:** Privato.
*   *Regola:* Ogni studente vede il feedback collettivo del proprio gruppo, ma solo ed esclusivamente il *proprio* feedback e voto individuale. I voti e i commenti degli altri membri del gruppo rimangono strettamente nascosti.

## 5. Struttura dell'Interfaccia Utente (UI)

### Vista Professore
*   **Dashboard Principale:** Elenco dei gruppi con indicatori visivi (es. semaforo verde/giallo/rosso) per identificare rapidamente lo stato di salute dei vari progetti.
*   **Inbox (Pannello Risposte):** Sezione dedicata per raggruppare e gestire in un unico posto tutti i thread di risposta/domanda aperti dagli studenti.
*   **Schermata di Valutazione (Split-screen):**
    *   *Sinistra:* Visualizzatore del file consegnato (PDF/Word).
    *   *Destra:* Pannello di valutazione a testo libero e selettore punteggio. Diviso in tab: "Valutazione di Gruppo" e "Valutazioni Individuali" (con menu a tendina per scorrere i singoli studenti).

### Vista Studente
*   **Dashboard Personale:**
    *   Grafico a linee (trend) che mostra l'andamento dei punteggi nel tempo.
    *   Box in evidenza con la "Proiezione del Voto Finale" basata sulle medie accumulate.
*   **Area di Consegna:** Interfaccia essenziale e chiara per l'upload rapido dei file PDF/Word.
*   **Dettaglio Feedback e Chat:** Spazio per consultare la valutazione di gruppo e quella privata, con annesso campo di testo inferiore per rispondere al professore e portare avanti la discussione.

## 6. Integrazione Tecnologica (Google Classroom)
*   **Autenticazione:** Google Sign-In diretto.
*   **Importazione Dati:** Lettura rapida dei dati da Classroom per importare facilmente gli elenchi degli studenti e i gruppi di lavoro preesistenti.
*   **Notifiche:** Nessun sistema di email esterno. Il tool sfrutterà le API per far apparire le notifiche di nuove consegne, voti e messaggi direttamente tramite il sistema di notifiche nativo di Google Classroom.
