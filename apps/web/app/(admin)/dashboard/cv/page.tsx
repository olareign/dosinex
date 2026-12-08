import { CvSections } from "@/components/cms/CvSections";
import { CvLayoutsForm } from "@/components/cms/CvLayoutsForm";
import { cvSections } from "@/content/cv-sections";
import { publicCvTemplate } from "@/content/cv-templates";
import { getCmsContext } from "@/lib/cms-data";

export const metadata = { title: "CV" };

export default async function CvPage() {
  const { draft } = await getCmsContext();
  const sections = cvSections({
    profile: draft.profile,
    experiences: draft.experiences.length,
    projects: {
      total: draft.projects.length,
      bare: draft.projects.filter((p) => p.images.length === 0 && !p.websiteUrl).length,
    },
    education: draft.education.length,
    certifications: draft.certifications.length,
  });
  return (
    <main className="cms-content">
      <div className="cvs-head">
        <h1 className="cms-title">Your CV</h1>
        <a className="sp-btn" href="/api/cv/preview" target="_blank" rel="noopener">
          Preview
        </a>
      </div>
      <CvSections data={sections} />
      <CvLayoutsForm initial={publicCvTemplate(draft.settings)} draftVersion={draft.updatedAt} />
    </main>
  );
}
