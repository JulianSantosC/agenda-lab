import { SignInCard } from "../sign-in/sign-in-card";
import { currentPolicy } from "./current-policy";
import { PolicyView } from "./policy-view";

export async function PolicyScreen({ destination }: { destination?: string }) {
  try {
    const policy = await currentPolicy();
    if (policy) return <PolicyView policy={policy} destination={destination} />;
    return <SignInCard title="Tratamiento de datos personales"><p>Aún no se ha publicado una política vigente.</p></SignInCard>;
  } catch {
    return <SignInCard title="No pudimos consultar la política"><p>Actualice la página para volver a intentar.</p></SignInCard>;
  }
}
