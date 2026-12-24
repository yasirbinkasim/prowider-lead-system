import "./globals.css";
export const metadata = { title: "Prowider" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (<html lang="en"><body>
    <nav className="flex gap-4 bg-teal-950 px-4 py-3 text-white"><b>Prowider</b><a href="/request-service">Request a service</a><a href="/dashboard">Dashboard</a><a href="/test-tools">Test tools</a></nav>
    <main className="mx-auto max-w-6xl p-4">{children}</main>
  </body></html>);
}
