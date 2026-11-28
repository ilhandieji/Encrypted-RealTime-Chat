import { RelayLogo } from "@/components/relay/app-shell/relay-logo"

// <body> is overflow-hidden, so this wrapper scrolls on small screens.
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex h-full flex-col items-center overflow-y-auto px-4 py-10 sm:justify-center">
      <RelayLogo className="mb-6 size-14 rounded-2xl" />
      <div className="w-full max-w-sm">{children}</div>
    </main>
  )
}
