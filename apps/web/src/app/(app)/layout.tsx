import { AppShell } from "@/components/relay/app-shell/app-shell"

// Server Component: wraps every signed-in route in the client shell.
// The shell always renders {children}; each page shows its own loading skeleton.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>
}
