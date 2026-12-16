import type { Metadata } from "next";
import { PolicyDemo } from "@/components/PolicyDemo";
import { WarningModal } from "@/components/WarningModal";

export const metadata: Metadata = {
  title: "Demo | Simplicity Unchained",
  description: "Try Simplicity programs on Bitcoin Testnet4 and Liquid Testnet.",
};

export default function DemoPage() {
  return <div className="min-h-screen bg-white text-ink">
    <WarningModal />
    <PolicyDemo />
  </div>;
}
