import { MarcoChats } from "@/components/chats/marco-chats";

export const dynamic = "force-dynamic";
export const metadata = { title: "Chats" };

export default function ChatsLayout({ children }: { children: React.ReactNode }) {
  return <MarcoChats perfil="coberturas_medicas">{children}</MarcoChats>;
}
