import { Suspense } from "react";
import { SignupRedirect } from "@/components/fleetman/auth/SignupRedirect";

export const metadata = {
  title: "Sign up | FleetMan",
};

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-muted-foreground">…</div>}>
      <SignupRedirect />
    </Suspense>
  );
}
