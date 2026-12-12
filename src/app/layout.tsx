import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { getShopSettings } from "@/lib/data/settings";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
});

/** Page titles use the shop name saved in Admin → Settings. */
export async function generateMetadata(): Promise<Metadata> {
  let name = "Laundry Shop";
  try {
    name = (await getShopSettings()).shop_name;
  } catch {
    // settings table not installed yet — keep the generic name
  }
  return {
    title: { default: `${name} — Laundry Order and Tracking`, template: `%s · ${name}` },
    description:
      "Submit laundry orders, follow every processing stage, and manage a laundry shop's services, payments and customers.",
  };
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${jakarta.variable} h-full`}>
      <body className="min-h-full font-sans">{children}</body>
    </html>
  );
}
