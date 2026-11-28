import type { Metadata } from "next"
import { ChatsLayout } from "./_components/chats-layout"

export const metadata: Metadata = { title: "Chats" }

export default function Layout({ children }: LayoutProps<"/chats">) {
  return <ChatsLayout>{children}</ChatsLayout>
}
