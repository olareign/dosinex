import { PlansForm } from "@/components/admin/PlansForm";
import { requireAdmin } from "@/lib/admin-session";
import { platformSettings } from "@/lib/store";

export default async function PlansPage() {
  await requireAdmin("plans.manage");
  const [{ settings, version }, counts] = await Promise.all([
    platformSettings().read(),
    platformSettings().counts(new Date()),
  ]);
  return (
    <>
      <div className="ad-head">
        <h1>Plans &amp; features</h1>
        <p>What things cost, what each plan allows, and which features are on. Changes apply as soon as you save.</p>
      </div>
      {/* The key puts the form back on the saved values after each save. */}
      <PlansForm key={version} saved={settings} version={version} counts={counts} />
    </>
  );
}
