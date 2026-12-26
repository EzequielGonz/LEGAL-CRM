import { MarcoChats } from "@/components/chats/marco-chats";

export const dynamic = "force-dynamic";
export const metadata = { title: "Chats" };

export default function ChatsLayout({ children }: { children: React.ReactNode }) {
  return <MarcoChats perfil="agencia_0km">{children}</MarcoChats>;
}
