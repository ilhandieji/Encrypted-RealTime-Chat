import { Suspense } from "react"
import { Conversation, ConversationSkeleton } from "../_components/conversation"

// `params` is a Promise in Next.js 16. With Cache Components enabled, reading it is
// dynamic, so it happens inside <Suspense> (the static shell renders without it).
export default function ChatPage({ params }: PageProps<"/chats/[chatId]">) {
  return (
    <Suspense fallback={<ConversationSkeleton />}>
      <ChatPageContent params={params} />
    </Suspense>
  )
}

async function ChatPageContent({ params }: Pick<PageProps<"/chats/[chatId]">, "params">) {
  const { chatId } = await params
  return <Conversation chatId={chatId} />
}
