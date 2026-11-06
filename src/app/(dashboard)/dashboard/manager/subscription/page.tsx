import { redirect } from "next/navigation";

// L'abonnement est géré par l'administrateur de l'entreprise : aucune page côté gestionnaire.
export default function Page() {
  redirect("/dashboard/manager");
}
