import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = {
  title: "Product not found",
  alternates: {
    canonical: "/product",
  },
  robots: {
    index: false,
    follow: true,
  },
};

export default function LegacyProductIndexPage() {
  notFound();
}
