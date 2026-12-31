import { AnswerForm } from "@/components/admin/recall/AnswerForm";
import { FieldsForm } from "@/components/admin/recall/FieldsForm";
import { SpeedForm } from "@/components/admin/recall/SpeedForm";
import { Head, RecallAway } from "@/components/admin/recall/parts";
import { requireAdmin } from "@/lib/admin-session";
import { fromRecall, recallAdmin } from "@/lib/recall-admin";

export default async function RecallAnswersPage() {
  const admin = await requireAdmin("recall.manage");
  const answer = await fromRecall(recallAdmin(admin).settings());
  return (
    <>
      <Head
        title="AI for live answers"
        note="A new choice applies from the next question. Saving asks for your authenticator code."
      />
      {"problem" in answer ? (
        <RecallAway problem={answer.problem} retry="/admin/recall/answers" />
      ) : (
        <>
          <AnswerForm key={answer.data.version} saved={answer.data.settings} version={answer.data.version} />
          <SpeedForm key={`speeds-${answer.data.version}`} saved={answer.data.settings} version={answer.data.version} />
          <FieldsForm
            key={`fields-${answer.data.version}`}
            saved={answer.data.settings}
            version={answer.data.version}
          />
        </>
      )}
    </>
  );
}
