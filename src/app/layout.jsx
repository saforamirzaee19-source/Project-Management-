import "./globals.css";
import { auth } from "../auth.js";
import Providers from "./providers.jsx";

export const metadata = {
  title: "Forma",
  description: "A calmer way to manage projects and tasks.",
};

export default async function RootLayout({ children }) {
  const session = await auth();

  return (
    <html lang="en">
      <body className="min-w-[320px] font-[Arial,Helvetica,sans-serif]">
        <Providers session={session}>{children}</Providers>
      </body>
    </html>
  );
}
