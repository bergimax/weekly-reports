type SearchParams = Promise<{ error?: string }>;

export default async function AuthErrorPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const { error } = await searchParams;

  const message =
    error === "AccessDenied"
      ? "Nessun account risulta registrato per questo indirizzo Google. Contatta un amministratore per essere aggiunto."
      : "Si è verificato un errore durante l'accesso. Riprova.";

  return (
    <main>
      <h1>Accesso non riuscito</h1>
      <p>{message}</p>
    </main>
  );
}
