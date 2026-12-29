import { MarcoChats } from "@/components/chats/marco-chats";

export const dynamic = "force-dynamic";
export const metadata = { title: "Inbox" };

export default function ChatsLayout({ children }: { children: React.ReactNode }) {
  return <MarcoChats perfil="juridico">{children}</MarcoChats>;
}
