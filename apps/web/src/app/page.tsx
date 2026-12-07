import { SignIn } from "./sign-in/sign-in";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  const { error } = await searchParams;
  return <SignIn key={typeof error === "string" ? error : undefined} error={error} />;
}
