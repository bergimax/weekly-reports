import { SyncButton } from "./sync-button";

export default function ClassroomSyncPage() {
  return (
    <main>
      <h1>Sincronizzazione Google Classroom</h1>
      <p>Importa corsi e studenti dai corsi Google Classroom del professore autenticato.</p>
      <SyncButton />
    </main>
  );
}
