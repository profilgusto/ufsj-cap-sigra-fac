import { LinkInvalido } from "@/components/link-invalido";

export const metadata = { title: "Link inválido" };

// Token inválido/expirado: responde 404 (e não 200) com a mensagem de sempre.
export default function NotFound() {
  return <LinkInvalido />;
}
