import { redirect } from "next/navigation";
import { SetupStep } from "@/components/admin/AccessForms";
import { QrCode } from "@/components/admin/QrCode";
import { auth, currentAdmin, stepToken } from "@/lib/admin-session";

export default async function AdminSetup() {
  const token = await stepToken();
  const setup = token ? await auth()?.setup(token) : null;
  if (!setup && !(await currentAdmin())) redirect("/admin/login");
  // One component either way: finishing signs the person in and renders this page again, and the backup codes it was
  // just given must still be on the screen.
  return (
    <SetupStep
      details={
        setup
          ? { qr: <QrCode value={setup.otpauth} label="QR code for your authenticator app" />, key: setup.key }
          : null
      }
    />
  );
}
