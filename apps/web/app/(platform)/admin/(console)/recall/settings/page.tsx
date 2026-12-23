import { RecallSettingsForm } from "@/components/admin/recall/SettingsForm";
import { Head, RecallAway } from "@/components/admin/recall/parts";
import { requireAdmin } from "@/lib/admin-session";
import { fromRecall, recallAdmin } from "@/lib/recall-admin";

export default async function RecallSettingsPage() {
  const admin = await requireAdmin("recall.manage");
  const answer = await fromRecall(recallAdmin(admin).settings());
  return (
    <>
      <Head title="Plans & features" note="For Recall only. Saving asks for your authenticator code." />
      {"problem" in answer ? (
        <RecallAway problem={answer.problem} retry="/admin/recall/settings" />
      ) : (
        <RecallSettingsForm key={answer.data.version} saved={answer.data.settings} version={answer.data.version} />
      )}
    </>
  );
}
